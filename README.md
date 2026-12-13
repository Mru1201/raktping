# RaktPing

RaktPing is a 60-second voice-first emergency blood and component dispatch PWA for Bengaluru, built for the Scaler x Wispr "India Runs on Voice" Finale (Solo Build · Team 8274). It captures spoken requests in English, Kannada, Hindi, and Tamil (including Kanglish, Hinglish, and Tanglish), reads the parsed blood group back phonetically before broadcasting, streams ABDM UHI v1 discovery responses, verifies counter stock, and issues a locked 20-minute QR pickup pass with a clinical counter checklist.

Demo video (Round 2): https://youtu.be/C6AAhEeDvvI

Note: ABDM UHI blood bank inventory and the 8 Bengaluru facility records are simulated via `MockUHIAdapter` using official UHI v1 numeric codes (`nic2008:86906`, `v0.7.1`, `BloodStock`). When configured in `.env`, **Sarvam `saaras:v4` STT** and **Bolna AI outbound `+91` counter verification** run live; when unset, all layers degrade cleanly to zero-key offline operation.

## Quick start (zero-key local mode)

```bash
git clone https://github.com/Mru1201/raktping.git
cd raktping
docker compose up --build
```

No `.env` file or API keys are required. The Stitch Breeze PWA runs at `http://localhost:3000`, and the offline Piper ONNX TTS sidecar runs behind Nginx at `/api/tts/healthz` (`en`, `hi`, `kn`, `ta`).

For local development and unit tests without Docker:

```bash
npm install
VITE_RELAY_URL="" npm test   # runs 81 Vitest tests across 6 suites
npm run build                # runs tsc -b and vite build
```

## Live Finale demo mode (Sarvam STT + Bolna AI)

1. Copy `.env.example` to `.env` and populate your keys:

   ```bash
   cp .env.example .env
   ```

   Set `SARVAM_API_KEY`, `BOLNA_API_KEY`, `BOLNA_AGENT_ID`, and `DEMO_COUNTER_PHONE`.

2. Build and start the stack:

   ```bash
   docker compose up --build -d
   curl -sf http://localhost:3000/api/live/config   # {"bolna_live":true,"sarvam_stt":true}
   curl -sf http://localhost:3000/api/tts/healthz   # "engine":"piper-onnx"
   ```

3. Expose `localhost:3000` over HTTPS (for example, `ngrok http 3000` or `cloudflared tunnel --url http://localhost:3000`) and point the Bolna agent's confirmation tool webhook to `https://<tunnel-host>/api/bolna/webhook`. Mid-call counter confirmation automatically flips the browser UI to the locked 20-minute QR pickup pass (`RP-BLR-XXXX`).

4. Local webhook verification / stage fallback:

   ```bash
   curl -X POST http://localhost:3000/api/bolna/webhook \
     -H "Content-Type: application/json" \
     -d '{"status":"CONFIRMED"}'
   ```

## Trying it out

- **With a mic (Chrome on `localhost`):** tap the mic button and speak (for example, `"Bhai jaldi do unit B positive SDP platelet chahiye Manipal ke paas"` or `"Zero minus two bags packed red cells urgent"`). With `SARVAM_API_KEY` set, audio posts to `/api/stt`; otherwise browser `SpeechRecognition` runs. Piper ONNX reads back the parsed group phonetically with half-duplex mic pause so TTS audio cannot re-trigger speech recognition.
- **Without a mic / non-Chrome:** click any of the 4 sample voice chips below the mic button (Kanglish, Hinglish, Tanglish, English) or type/dictate with Wispr Flow in the bottom input.
- **Protocol check:** open `UHI v1 JSON` on the discovery screen to inspect the outbound `/search` payload and async `/on_search` callbacks (`nic2008:86906`, `v0.7.1`, `BloodStock`).

## 3-layer graceful degradation & strict honesty (Round 2 → Finale)

| Boundary | Status in Finale | Fallback / Phase 2 lane |
| :--- | :--- | :--- |
| **Layer 0 · Voice intake** | **Live:** Sarvam `saaras:v4` code-mixed STT (`/api/stt`, blood keyterms) | Falls back to browser `SpeechRecognition` (`en-IN`/`kn-IN`/`hi-IN`/`ta-IN`), Wispr Flow input, and 4 sample chips |
| **Deterministic clinical core** | **Live:** ABDM UHI v1 parser (`parser.ts`), phonetic read-back (`phonetic.ts`), component compatibility (`compatibility.ts`), **81/81 passing Vitest tests** | Missing-Rh refusal, `"zero minus"` → `O-Ve` repair, FFP reversed rules, Bombay `Oh` anti-H isolation |
| **Layer 1 · Safety read-back** | **Live:** Offline Piper ONNX TTS sidecar (`en`, `hi`, `kn`, `ta`) with half-duplex mic pause | Browser `window.speechSynthesis` fallback |
| **Layer 2 · Counter verification** | **Live:** Bolna AI outbound `+91` PSTN call (`/api/bolna/call` + `/api/bolna/webhook` poll) | Falls back to 60s simulated parallel broadcast + Manual Counter Confirm + direct `tel:` dial |
| **Blood bank discovery** | **Simulated by design:** `MockUHIAdapter` over 8 Bengaluru facilities (NABH/NQAS, MNAT/ELISA, NBTC caps, `<48h` platelet priority) | Drop-in swap to live ABDM UHI Gateway (Ed25519 signing + HTTPS `consumer_uri`) |
| **Delivery & volunteer lanes** | **Phase 2 roadmap (separate lanes):** isolated from blood bank inventory | WhatsApp Voice Bot + Native app, pre-onboarded Red Cross / Rotary volunteer escalation, 4-state runner GPS relay |

## Code layout

```mermaid
flowchart LR
    In["Sarvam saaras:v4 / Mic / Chips / Wispr"] --> Parser["parser.ts (UHI v1 codes)"]
    Parser --> Readback["phonetic.ts + Piper ONNX TTS"]
    Readback --> L1["MockUHIAdapter (/on_search stream)"]
    L1 --> L2["Bolna AI PSTN / broadcastEngine.ts + compatibility.ts"]
    L2 --> Pass["20-min QR Pickup Pass + Checklist"]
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
│   ├── services/liveRelay.ts        # Client helpers for /api/live/config, /api/stt, and /api/bolna/*
│   ├── hooks/useVoiceDispatch.ts    # Piper/browser TTS client, half-duplex mic guard, audio level meter
│   └── components/                  # 4-step Stitch Breeze PWA + QR pickup pass (PickupPassQr.tsx)
├── deck-assets/                     # Retina Stitch Breeze UI screenshots used in Finale deck
└── tts-service/
    ├── app.py                       # FastAPI TTS (/healthz, /voices, /synthesize) + /api/live/config, /api/stt, /api/bolna/*
    └── download_voices.py           # Build-time Piper ONNX model fetcher and manifest writer
```

Protocol details, code tables, and clinical safety rules are documented in [docs/architecture.md](docs/architecture.md).

## Environment variables

All variables in `.env.example` are optional; `docker-compose.yml` reads them from `.env` (`required: false`) and degrades to zero-key offline mode when unset.

| Variable | Required | When unset |
| :--- | :--- | :--- |
| `SARVAM_API_KEY` | No | `/api/live/config` reports `sarvam_stt: false`; uses browser `SpeechRecognition`, sample chips, and text input |
| `BOLNA_API_KEY` | No | `/api/live/config` reports `bolna_live: false`; uses simulated 60s broadcast, Manual Confirm, and `tel:` links |
| `BOLNA_AGENT_ID` | No | Defaults to the configured Bolna agent ID in `docker-compose.yml` / `tts-service/app.py` |
| `DEMO_COUNTER_PHONE` | No | Skips outbound Bolna `+91` counter call unless `recipient_phone` is passed in the request |
