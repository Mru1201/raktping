from collections import OrderedDict
import inspect
import io
import json
import os
from pathlib import Path
import threading
from typing import Any, Literal
import wave

from fastapi import FastAPI, HTTPException, Response
from piper import PiperVoice
from pydantic import BaseModel

VOICES_DIR = Path(os.environ.get("PIPER_VOICES_DIR", "/app/voices"))
MANIFEST_PATH = VOICES_DIR / "manifest.json"
MAX_CACHE_SIZE = 2
MAX_TEXT_LENGTH = 600

app = FastAPI(title="RaktPing Piper Neural TTS Sidecar", version="1.0.0")

_cache_lock = threading.Lock()
_voice_cache: OrderedDict[str, PiperVoice] = OrderedDict()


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
