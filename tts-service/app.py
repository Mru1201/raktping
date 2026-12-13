from collections import OrderedDict
import inspect
import io
import json
import os
from pathlib import Path
import secrets
import threading
from typing import Any, Literal
import wave

from fastapi import Body, FastAPI, File, Form, HTTPException, Response, UploadFile
import httpx
from piper import PiperVoice
from pydantic import BaseModel

VOICES_DIR = Path(os.environ.get("PIPER_VOICES_DIR", "/app/voices"))
MANIFEST_PATH = VOICES_DIR / "manifest.json"
MAX_CACHE_SIZE = 2
MAX_TEXT_LENGTH = 600

DEFAULT_BOLNA_AGENT_ID = "dbe2695e-8ac2-4717-bec0-34b538f48ef3"
BOLNA_CALL_ENDPOINT = "https://" + "api.bolna.ai/call"
SARVAM_STT_ENDPOINT = "https://" + "api.sarvam.ai/speech-to-text"

SARVAM_KEYTERMS = [
    "SDP",
    "FFP",
    "RBC",
    "Single Donor Platelet",
    "Fresh Frozen Plasma",
    "O negative",
    "O positive",
    "B positive",
    "B negative",
    "AB negative",
    "AB positive",
    "Koramangala",
    "Manipal",
    "St Johns",
    "Rotary TTK",
    "BMST",
    "Victoria Hospital",
    "beku",
    "chahiye",
    "venum",
    "unit",
    "platelet",
    "plasma",
]

app = FastAPI(title="RaktPing Piper Neural TTS & Live Relay Sidecar", version="1.1.0")

_cache_lock = threading.Lock()
_voice_cache: OrderedDict[str, PiperVoice] = OrderedDict()

_hold_lock = threading.Lock()
HOLD_STATE: dict[str, dict[str, Any]] = {}
LAST_ACTIVE_REQUEST_ID: str | None = None


def _get_bolna_config() -> tuple[str, str, str]:
    api_key = os.environ.get("BOLNA_API_KEY", "").strip()
    agent_id = os.environ.get("BOLNA_AGENT_ID", "").strip() or DEFAULT_BOLNA_AGENT_ID
    demo_phone = os.environ.get("DEMO_COUNTER_PHONE", "").strip()
    return api_key, agent_id, demo_phone


def _get_sarvam_key() -> str:
    return os.environ.get("SARVAM_API_KEY", "").strip()


def load_manifest() -> dict[str, dict[str, Any]]:
    if not MANIFEST_PATH.exists():
        return {}
    return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))


MANIFEST: dict[str, dict[str, Any]] = load_manifest()


def get_or_load_voice(onnx_path: str, config_path: str) -> PiperVoice:
    with _cache_lock:
        if onnx_path in _voice_cache:
            _voice_cache.move_to_end(onnx_path)
            return _voice_cache[onnx_path]

        voice = PiperVoice.load(onnx_path, config_path=config_path)
        _voice_cache[onnx_path] = voice
        while len(_voice_cache) > MAX_CACHE_SIZE:
            _voice_cache.popitem(last=False)
        return voice


def synthesize_wav_bytes(voice: PiperVoice, text: str) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(int(voice.config.sample_rate))

        synth_wav_fn = getattr(voice, "synthesize_wav", None)
        if callable(synth_wav_fn):
            sig = inspect.signature(synth_wav_fn)
            if "set_wav_format" in sig.parameters:
                synth_wav_fn(text, wav_file, set_wav_format=False)
            else:
                synth_wav_fn(text, wav_file)
        else:
            voice.synthesize(text, wav_file)

        # Guard against empty PCM output (e.g., unsupported script on fallback model)
        if wav_file.getnframes() == 0:
            silent_ms = 120
            num_frames = int(voice.config.sample_rate * silent_ms / 1000)
            wav_file.writeframes(b"\x00\x00" * num_frames)

    return buf.getvalue()


class SynthesizeRequest(BaseModel):
    text: str
    lang: Literal["en", "hi", "kn", "ta"] = "en"


class BolnaCallRequest(BaseModel):
    request_id: str
    bank_id: str
    bank_name: str
    units: int | str
    blood_group: str
    component: str
    recipient_phone: str | None = None


@app.get("/healthz")
def healthz() -> dict[str, Any]:
    if not MANIFEST or "en" not in MANIFEST:
        raise HTTPException(status_code=503, detail="Piper voice manifest not ready")

    voice_map = {lang: entry["voice_id"] for lang, entry in MANIFEST.items()}
    native_voices = [
        lang for lang, entry in MANIFEST.items() if not bool(entry.get("is_fallback", False))
    ]
    return {
        "status": "ok",
        "engine": "piper-onnx",
        "voices": list(MANIFEST.keys()),
        "voice_map": voice_map,
        "native_voices": native_voices,
    }


@app.get("/voices")
def get_voices() -> dict[str, str]:
    return {lang: entry["voice_id"] for lang, entry in MANIFEST.items()}


@app.post("/synthesize")
def synthesize(req: SynthesizeRequest) -> Response:
    clean_text = req.text.strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Text must not be empty")

    clean_text = clean_text[:MAX_TEXT_LENGTH]

    entry = MANIFEST.get(req.lang) or MANIFEST.get("en")
    if entry is None:
        raise HTTPException(status_code=503, detail="No TTS voice loaded")

    voice = get_or_load_voice(entry["onnx_path"], entry["config_path"])
    wav_bytes = synthesize_wav_bytes(voice, clean_text)

    return Response(
        content=wav_bytes,
        media_type="audio/wav",
        headers={
            "X-Voice-Id": str(entry["voice_id"]),
            "Cache-Control": "public, max-age=3600",
        },
    )


@app.get("/api/live/config")
def live_config() -> dict[str, bool]:
    bolna_key, bolna_agent_id, _ = _get_bolna_config()
    sarvam_key = _get_sarvam_key()
    return {
        "bolna_live": bool(bolna_key and bolna_agent_id),
        "sarvam_stt": bool(sarvam_key),
    }


@app.post("/api/bolna/call")
async def bolna_call(req: BolnaCallRequest) -> dict[str, Any]:
    global LAST_ACTIVE_REQUEST_ID

    bolna_key, bolna_agent_id, demo_phone = _get_bolna_config()
    target_phone = (req.recipient_phone or "").strip() or demo_phone

    if not (bolna_key and bolna_agent_id and target_phone):
        return {"live": False}

    with _hold_lock:
        HOLD_STATE[req.request_id] = {
            "status": "RINGING",
            "bank_id": req.bank_id,
            "bank_name": req.bank_name,
            "token": None,
        }
        LAST_ACTIVE_REQUEST_ID = req.request_id

    payload = {
        "agent_id": bolna_agent_id,
        "recipient_phone_number": target_phone,
        "user_data": {
            "request_id": req.request_id,
            "bank_id": req.bank_id,
            "bank_name": req.bank_name,
            "units": str(req.units),
            "blood_group": req.blood_group,
            "component": req.component,
        },
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                BOLNA_CALL_ENDPOINT,
                headers={
                    "Authorization": f"Bearer {bolna_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
        if resp.status_code >= 400:
            with _hold_lock:
                HOLD_STATE[req.request_id] = {
                    "status": "ERROR",
                    "bank_id": req.bank_id,
                    "bank_name": req.bank_name,
                    "token": None,
                }
            return {
                "live": False,
                "error": f"Bolna API returned HTTP {resp.status_code}",
            }
    except Exception as exc:
        with _hold_lock:
            HOLD_STATE[req.request_id] = {
                "status": "ERROR",
                "bank_id": req.bank_id,
                "bank_name": req.bank_name,
                "token": None,
            }
        return {"live": False, "error": str(exc)}

    return {
        "live": True,
        "request_id": req.request_id,
        "status": "RINGING",
    }


def _extract_webhook_fields(body: dict[str, Any]) -> tuple[str, str, str]:
    merged: dict[str, Any] = {}
    for nested_key in ("arguments", "args", "data", "user_data"):
        nested = body.get(nested_key)
        if isinstance(nested, dict):
            merged.update(nested)
    merged.update(body)

    status = str(merged.get("status", "")).strip().upper()
    request_id = str(merged.get("request_id", "")).strip()
    bank_id = str(merged.get("bank_id", "")).strip()
    return status, request_id, bank_id


@app.post("/api/bolna/webhook")
def bolna_webhook(body: dict[str, Any] = Body(...)) -> dict[str, str]:
    status, request_id, bank_id = _extract_webhook_fields(body)

    with _hold_lock:
        resolved_request_id = request_id or LAST_ACTIVE_REQUEST_ID or "default"
        existing = HOLD_STATE.get(resolved_request_id, {})
        resolved_bank_id = bank_id or str(existing.get("bank_id", ""))
        resolved_bank_name = str(existing.get("bank_name", ""))

        if status == "CONFIRMED":
            token = f"RP-BLR-{secrets.token_hex(2).upper()}"
            HOLD_STATE[resolved_request_id] = {
                "status": "CONFIRMED",
                "bank_id": resolved_bank_id,
                "bank_name": resolved_bank_name,
                "token": token,
            }
            return {"result": f"20-minute hold locked. Pickup pass token is {token}."}

        if status == "OUT_OF_STOCK":
            HOLD_STATE[resolved_request_id] = {
                "status": "OUT_OF_STOCK",
                "bank_id": resolved_bank_id,
                "bank_name": resolved_bank_name,
                "token": None,
            }
            return {"result": "Marked unavailable, routing to next bank."}

        HOLD_STATE[resolved_request_id] = {
            "status": status or str(existing.get("status", "RINGING")),
            "bank_id": resolved_bank_id,
            "bank_name": resolved_bank_name,
            "token": existing.get("token"),
        }
        return {"result": f"Hold state updated to {status or 'RINGING'}."}


@app.get("/api/bolna/status/{request_id}")
def bolna_status(request_id: str) -> dict[str, Any]:
    with _hold_lock:
        return HOLD_STATE.get(request_id, {"status": "PENDING"})


@app.post("/api/stt")
async def speech_to_text(
    file: UploadFile = File(...),
    language_code: str = Form("unknown"),
    mode: str = Form("translate"),
) -> dict[str, Any]:
    sarvam_key = _get_sarvam_key()
    if not sarvam_key:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY is not configured")

    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Audio file must not be empty")

    raw_content_type = file.content_type or "audio/webm"
    clean_content_type = raw_content_type.split(";")[0].strip() or "audio/webm"
    filename = file.filename or "recording.webm"

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                SARVAM_STT_ENDPOINT,
                headers={"api-subscription-key": sarvam_key},
                files={"file": (filename, audio_bytes, clean_content_type)},
                data={
                    "model": "saaras:v4",
                    "mode": mode or "translate",
                    "language_code": language_code or "unknown",
                    "keyterms": json.dumps(SARVAM_KEYTERMS),
                },
            )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam STT request failed: {exc}") from exc

    if resp.status_code >= 400:
        raise HTTPException(
            status_code=502,
            detail=f"Sarvam STT returned HTTP {resp.status_code}",
        )

    data = resp.json()
    transcript = str(data.get("transcript", "")).strip()
    return {
        "transcript": transcript,
        "language_code": data.get("language_code", language_code),
        "provider": "sarvam-saaras-v4",
    }
