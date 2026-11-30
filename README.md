# RaktPing

RaktPing is a voice-first emergency blood and component lookup app for Bengaluru, built for Scaler x Wispr Round 2. It parses spoken requests in English, Kannada, Hindi, and Tamil (including Kanglish, Hinglish, and Tanglish), reads the blood group back phonetically before broadcasting, streams ABDM UHI v1 discovery responses, and issues a 20-minute pickup pass with a clinical counter checklist.

Demo video: https://youtu.be/C6AAhEeDvvI

Note: all blood bank inventory, phone numbers (`+91-80-4100-0101` to `+91-80-4100-0108`), and 20-minute holds are simulated via `MockUHIAdapter`. Nothing dials or reserves a real blood bank.

## Quick start

```bash
git clone https://github.com/Mru1201/raktping.git
cd raktping
docker compose up --build
```

No `.env` file or API keys are needed; the app runs at `http://localhost:3000`, and Piper ONNX TTS runs behind Nginx at `/api/tts/healthz` (`en`, `hi`, `kn`, `ta`).

For local development and unit tests without Docker:

```bash
npm install && npm test   # runs 81 Vitest tests across 6 suites
npm run build             # runs tsc -b and vite build
```

## Trying it out

- **With a mic (Chrome on `localhost`):** tap the mic button and speak (for example, `"Bhai jaldi do unit B positive SDP platelet chahiye Manipal ke paas"` or `"Zero minus two bags packed red cells urgent"`). Piper reads back the parsed group phonetically with half-duplex mic pause so TTS audio cannot re-trigger speech recognition.
- **Without a mic / non-Chrome:** click any of the 4 sample voice chips below the mic button (Kanglish, Hinglish, Tanglish, English) or type/dictate with Wispr Flow in the bottom input. All three inputs run through the same parser, TTS read-back, and broadcast pipeline.
- **Protocol check:** open `UHI v1 JSON` on the discovery screen to inspect the outbound `/search` request and async `/on_search` callbacks (`nic2008:86906`, `v0.7.1`, `BloodStock`).

## What works today vs. production roadmap

| Area | Works today (local Round 2 build) | Production roadmap |
| :--- | :--- | :--- |
| Voice intake | Browser Web Speech API, Wispr-ready dictation input, and 4 sample chips | Wispr Voice Interface API + Project Vaani `SraVaani-1.0` for noisy Indic speech |
| Voice read-back | Offline Piper ONNX TTS sidecar (`en_US-lessac-medium`, `hi_IN-rohan-medium`, `kn_IN-google-medium`, `ta_IN-google-medium`) + browser fallback | Streaming PSTN / WebRTC audio prompts |
| Parser & clinical safety | Deterministic EN/KN/HI/TA ABDM UHI v1 parser, missing-Rh refusal, RBC/WB/FFP/Platelet compatibility (including Bombay `Oh` anti-H exclusion) | Medical Officer cross-match sign-off hooks |
| Blood bank discovery (Layer 1) | `MockUHIAdapter` over 8 Bengaluru facilities (NABH/NQAS, MNAT/ELISA, NBTC caps, async 1.4s–13.4s `/on_search`) | Live ABDM UHI Gateway (Ed25519 signing + HTTPS `consumer_uri` webhook) |
| Counter hold (Layer 2) | Simulated 60s parallel broadcast, platelet `<48h` expiry ranking, 20-min pickup token + conditional SDP (`14`) checklist | Bolna AI 3-Way Warm Bridge for outbound counter verification |

## Code layout

```mermaid
flowchart LR
    In["Mic / Sample Chip / Dictation"] --> Parser["parser.ts (UHI v1 codes)"]
    Parser --> Readback["phonetic.ts + Piper ONNX TTS"]
    Readback --> L1["MockUHIAdapter (/on_search stream)"]
    L1 --> L2["broadcastEngine.ts + compatibility.ts"]
    L2 --> Pass["20-min Pickup Pass + Checklist"]
```

```text
raktping/
├── src/
│   ├── types/uhi.ts                 # ABDM UHI v1 types, numeric blood/component codes, and envelopes
│   ├── data/bengaluruBloodBanks.ts  # 8 simulated Bengaluru blood bank fixtures, GPS, and NBTC caps
│   ├── engine/
│   │   ├── parser.ts                # Deterministic multilingual parser and Rh / Hindi-"do" guards
│   │   ├── compatibility.ts         # RBC, Whole Blood, FFP plasma, platelet, and Bombay Oh rules
│   │   ├── phonetic.ts              # Indian-English phonetic and HI/KN/TA native-script read-back
│   │   └── broadcastEngine.ts       # 60s counter state machine, platelet expiry ranker, 20-min token
│   ├── adapters/
│   │   ├── DiscoveryAdapter.ts      # Pluggable ABDM UHI gateway interface
│   │   └── MockUHIAdapter.ts        # Async /on_search stream simulator (GPS radius & District 572)
│   ├── hooks/useVoiceDispatch.ts    # Piper/browser TTS client, half-duplex mic guard, audio level meter
│   └── components/                  # 5-step mobile dispatch UI
└── tts-service/
    ├── app.py                       # FastAPI /healthz, /voices, and /synthesize with 2-voice LRU cache
    └── download_voices.py           # Build-time Piper ONNX model fetcher and manifest writer
```

Protocol details, code tables, and clinical safety rules are documented in [docs/architecture.md](docs/architecture.md).

## Environment variables

`docker-compose.yml` reads zero environment variables; every key in `.env.example` is optional and unused in local mock mode.

| Variable | Required | When unset |
| :--- | :--- | :--- |
| `ABDM_UHI_GATEWAY_URL` | No | Uses in-process `MockUHIAdapter` over the 8 Bengaluru fixtures |
| `ABDM_EUA_ID` | No | Uses default local consumer ID in `buildUHISearchRequest()` |
| `ABDM_EUA_CONSUMER_URI` | No | Streams simulated `/on_search` callbacks locally in memory |
| `ABDM_ED25519_PRIVATE_KEY_PATH` | No | Skips HTTP signature headers in local simulation |
| `WISPR_API_KEY` | No | Uses browser Web Speech API, sample chips, and dictation input |
| `BOLNA_API_KEY` | No | Uses simulated 60s counter state machine and `tel:` links |
| `STT_SIDECAR_URL` | No | Uses browser `SpeechRecognition` (`en-IN`, `kn-IN`, `hi-IN`, `ta-IN`) |
