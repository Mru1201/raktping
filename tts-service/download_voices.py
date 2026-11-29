import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

VOICES_DIR = Path(os.environ.get("PIPER_VOICES_DIR", "/app/voices"))
VOICES_INDEX_URLS = [
    "https://huggingface.co/rhasspy/piper-voices/resolve/main/voices.json",
    "https://huggingface.co/rhasspy/piper-voices/raw/main/voices.json",
]
HF_BASE_URL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/"
USER_AGENT = "RaktPing-TTS-Builder/1.0"

DIRECT_PATH_FALLBACKS: dict[str, dict[str, str]] = {
    "en": {
        "voice_id": "en_US-lessac-medium",
        "onnx": "en/en_US/lessac/medium/en_US-lessac-medium.onnx",
        "config": "en/en_US/lessac/medium/en_US-lessac-medium.onnx.json",
    },
    "hi": {
        "voice_id": "hi_IN-rohan-medium",
        "onnx": "hi/hi_IN/rohan/medium/hi_IN-rohan-medium.onnx",
        "config": "hi/hi_IN/rohan/medium/hi_IN-rohan-medium.onnx.json",
    },
}

LANG_PREFERENCES: dict[str, list[str]] = {
    "en": ["en_US-lessac-medium"],
    "hi": ["hi_IN-rohan-medium", "hi_IN-pratham-medium", "hi_IN-priyamvada-medium"],
    "kn": ["kn_IN-google-medium"],
    "ta": ["ta_IN-google-medium"],
}

LANG_PREFIXES: dict[str, str] = {
    "en": "en_US-",
    "hi": "hi_IN-",
    "kn": "kn_IN-",
    "ta": "ta_IN-",
}


def fetch_url_bytes(url: str, timeout: int = 60) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def download_file(url: str, dest: Path, timeout: int = 180) -> None:
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp, open(tmp, "wb") as out:
        while True:
            chunk = resp.read(65536)
            if not chunk:
                break
            out.write(chunk)
    if not tmp.exists() or tmp.stat().st_size == 0:
        raise RuntimeError(f"Downloaded empty file from {url}")
    tmp.replace(dest)


def fetch_voices_index() -> dict[str, Any]:
    for url in VOICES_INDEX_URLS:
        try:
            raw = fetch_url_bytes(url, timeout=45).decode("utf-8")
            parsed = json.loads(raw)
            if isinstance(parsed, dict) and parsed:
                print(f"[download_voices] Loaded voices.json index ({len(parsed)} entries) from {url}")
                return parsed
        except Exception as exc:
            print(f"[download_voices] Warning: could not load {url}: {exc}", file=sys.stderr)
    return {}


def pick_voice_id(lang: str, voices_index: dict[str, Any]) -> str | None:
    for preferred in LANG_PREFERENCES.get(lang, []):
        if preferred in voices_index:
            return preferred

    prefix = LANG_PREFIXES[lang]
    candidates = sorted(key for key in voices_index if key.startswith(prefix))
    medium_candidates = [key for key in candidates if key.endswith("-medium")]
    if medium_candidates:
        return medium_candidates[0]
    if candidates:
        return candidates[0]
    return None


def find_rel_paths_in_index(voice_id: str, voices_index: dict[str, Any]) -> tuple[str, str] | None:
    entry = voices_index.get(voice_id)
    if not isinstance(entry, dict):
        return None
    files = entry.get("files")
    if not isinstance(files, dict):
        return None

    onnx_rel: str | None = None
    config_rel: str | None = None
    for rel_path in files:
        if rel_path.endswith(".onnx"):
            onnx_rel = rel_path
        elif rel_path.endswith(".onnx.json"):
            config_rel = rel_path

    if onnx_rel and config_rel:
        return onnx_rel, config_rel
    return None


def download_via_piper_cli(voice_id: str) -> tuple[Path, Path] | None:
    try:
        subprocess.run(
            [
                sys.executable,
                "-m",
                "piper.download_voices",
                "--download-dir",
                str(VOICES_DIR),
                voice_id,
            ],
            check=True,
            timeout=180,
        )
        onnx_path = VOICES_DIR / f"{voice_id}.onnx"
        config_path = VOICES_DIR / f"{voice_id}.onnx.json"
        if onnx_path.exists() and onnx_path.stat().st_size > 0 and config_path.exists():
            return onnx_path, config_path
    except Exception as exc:
        print(
            f"[download_voices] Warning: piper.download_voices fallback failed for {voice_id}: {exc}",
            file=sys.stderr,
        )
    return None


def ensure_voice_downloaded(
    lang: str,
    voices_index: dict[str, Any],
) -> tuple[str, Path, Path] | None:
    voice_id = pick_voice_id(lang, voices_index)
    rel_paths = find_rel_paths_in_index(voice_id, voices_index) if voice_id else None

    if not voice_id or not rel_paths:
        direct = DIRECT_PATH_FALLBACKS.get(lang)
        if direct:
            voice_id = direct["voice_id"]
            rel_paths = (direct["onnx"], direct["config"])

    if not voice_id:
        return None

    onnx_path = VOICES_DIR / f"{voice_id}.onnx"
    config_path = VOICES_DIR / f"{voice_id}.onnx.json"

    if (
        onnx_path.exists()
        and onnx_path.stat().st_size > 0
        and config_path.exists()
        and config_path.stat().st_size > 0
    ):
        return voice_id, onnx_path, config_path

    if rel_paths:
        onnx_rel, config_rel = rel_paths
        try:
            print(f"[download_voices] Downloading {lang} -> {voice_id} ...")
            download_file(f"{HF_BASE_URL}{onnx_rel}", onnx_path)
            download_file(f"{HF_BASE_URL}{config_rel}", config_path)
            return voice_id, onnx_path, config_path
        except Exception as exc:
            print(
                f"[download_voices] Warning: direct HuggingFace download failed for {voice_id}: {exc}",
                file=sys.stderr,
            )

    cli_result = download_via_piper_cli(voice_id)
    if cli_result is not None:
        return voice_id, cli_result[0], cli_result[1]

    return None


def main() -> int:
    VOICES_DIR.mkdir(parents=True, exist_ok=True)
    voices_index = fetch_voices_index()

    en_result = ensure_voice_downloaded("en", voices_index)
    if en_result is None:
        print("[download_voices] FATAL: Required English voice (en_US-lessac-medium) could not be downloaded.", file=sys.stderr)
        return 1

    en_voice_id, en_onnx, en_cfg = en_result
    manifest: dict[str, dict[str, Any]] = {
        "en": {
            "voice_id": en_voice_id,
            "onnx_path": str(en_onnx),
            "config_path": str(en_cfg),
            "is_fallback": False,
        }
    }

    for lang in ("hi", "kn", "ta"):
        res = ensure_voice_downloaded(lang, voices_index)
        if res is not None:
            voice_id, onnx_path, config_path = res
            manifest[lang] = {
                "voice_id": voice_id,
                "onnx_path": str(onnx_path),
                "config_path": str(config_path),
                "is_fallback": False,
            }
            print(f"[download_voices] Ready native {lang}: {voice_id}")
        else:
            manifest[lang] = {
                "voice_id": en_voice_id,
                "onnx_path": str(en_onnx),
                "config_path": str(en_cfg),
                "is_fallback": True,
            }
            print(
                f"[download_voices] Regional voice '{lang}' unavailable upstream; mapped safely to {en_voice_id} fallback.",
                file=sys.stderr,
            )

    manifest_path = VOICES_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"[download_voices] Wrote manifest to {manifest_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
