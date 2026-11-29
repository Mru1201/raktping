# RaktPing — 60-Second Emergency Blood Dispatch (Bengaluru MVP)

**RaktPing** is a zero-key, voice-first emergency blood and component dispatch PWA for India, built for **the quintessential panicked attendee**. It takes a stressed family attendant from a multilingual voice request (English, Kannada, Hindi, Tamil, or code-switched speech) through an audible safety read-back, progressive **ABDM UHI v1** discovery, and a 60-second parallel counter broadcast to a 20-minute pickup pass.

> [!IMPORTANT]
> **Simulation Disclosure (MVP):** All 8 Bengaluru blood bank centres, stock counts, synthetic counter phone numbers (`+91-80-4100-0101` through `+91-80-4100-0108`), and 20-minute soft-hold confirmations run on a **Simulated Dispatch Engine (`MockUHIAdapter`)**. Facility records faithfully model ABDM UHI v1 (`nic2008:86906`, `v0.7.1`) envelopes and Bengaluru 2026 regulatory metadata (`hfr_id`, `NABH`/`NQAS`, `MNAT`/`ELISA`, NBTC fee caps, and free-issue eligibility).

---

## Zero-Key Quick Start (Single Command)

No API keys, cloud accounts, or `.env` file are required.

```bash
git clone <repo-url> && cd raktping
docker compose up --build
# Open http://localhost:3000
```

Docker Compose boots two zero-key containers:
1. `raktping` — Nginx serving the Vite/React PWA on `http://localhost:3000` and proxying `/api/tts/*`.
2. `tts` — CPU-only FastAPI + **Piper ONNX** neural TTS sidecar (`tts-service/`, models baked in at image build time).

Verify both services:
```bash
curl -f http://localhost:3000/healthz
# ok

curl -f http://localhost:3000/api/tts/healthz
# {"status":"ok","engine":"piper-onnx","voices":["en","hi","kn","ta"],...}
```

### Local Development & Test Commands

```bash
npm install
npm test        # Runs Vitest (81 unit tests across 6 suites)
npm run build   # Strict tsc -b + Vite production bundle
npm run dev     # Vite dev server on http://localhost:5173
```

---

## Testing Without a Microphone (Judge Mode)

Headless browsers and noisy rooms need zero microphone setup:

1. **4 Clickable Sample Voice Chips** directly below the mic button run the exact same parser, neural TTS safety read-back, `/on_search` stream, and 60s counter broadcast pipeline:
   - **Kanglish (`1u O-Ve · Koramangala`):** `"Bega ondu unit O minus blood beku Koramangala"` — tests PRBC default guardrail.
   - **Hinglish (`2u B+Ve SDP · Manipal`):** `"Bhai jaldi do unit B positive SDP platelet chahiye Manipal ke paas"` — triggers platelet `<48h` expiry priority + conditional SDP replacement-donor advisory.
   - **Tanglish (`1u AB-Ve FFP · St Johns`):** `"Udane oru unit AB negative FFP plasma venum St Johns"` — demonstrates reversed FFP plasma compatibility (`AB` universal donor).
   - **English STT Repair (`2u O-Ve RBC`):** `"Zero minus two bags packed red cells urgent"` — repairs ASR `"zero minus"` -> `O-Ve` (`16`).
2. **Wispr Flow / Manual Dictation Bar** at the bottom of Step 1 accepts pasted or dictated text.
3. **UHI v1 JSON Inspector & Compatibility Guide** on Steps 3–4 expose raw `/search` and progressive `/on_search` protocol payloads alongside donor compatibility rules.

---

## Key Engineering Highlights

- **81 Vitest Unit Tests (6 Suites):** Covering deterministic parsing (`parser.test.ts`), transfusion compatibility (`compatibility.test.ts`), phonetic/native-script safety read-back (`phonetic.test.ts`), Bengaluru fixtures (`bengaluruBloodBanks.test.ts`), async `/on_search` streaming (`MockUHIAdapter.test.ts`), and 60s broadcast ranking/tokens (`broadcastEngine.test.ts`).
- **Offline CPU Neural TTS Sidecar:** Pre-baked Piper ONNX voices (`en_US-lessac-medium`, `hi_IN-rohan-medium`, `kn_IN-google-medium`, `ta_IN-google-medium`) with a 2-slot LRU cache and transparent fallback to `window.speechSynthesis`.
- **Strict ABDM UHI v1 Contracts:** Full numeric `BloodGroupCode` (`11`–`23`, `-1`) & `ComponentCode` (`11`–`30`) support, `Not Available` normalization, `GPS_RADIUS` (`15 km`/`25 km`), and Karnataka/Bengaluru Urban `STATE_DISTRICT` (`29`/`572`) fallback.
- **Clinical Safety First:** Rh-missing requests require explicit clarification, RBC vs. FFP plasma compatibility is strictly separated, Bombay (`Oh`) phenotype isolates `O-Ve` donors, and half-duplex audio stops mic capture + `AnalyserNode` metering before read-back.
- **Swiss Clinical Emergency Light UI:** Daylight-readable `#F7F6F2` mobile sheet (`max-w-[430px]`) using `Inter` + `JetBrains Mono` (`tabular-nums`), single surgical crimson primary action per screen, and boarding-pass pickup clarity.

---

## Project Structure

```text
raktping/
├── src/
│   ├── adapters/            # DiscoveryAdapter contract + MockUHIAdapter (/on_search stream)
│   ├── components/          # 5-step Swiss Clinical UI (VoiceCapture -> PickupToken)
│   ├── data/                # 8 Bengaluru 2026 blood bank fixtures + 4 Sample Voice Chips
│   ├── engine/              # parser.ts, compatibility.ts, phonetic.ts, broadcastEngine.ts
│   ├── hooks/               # useVoiceDispatch.ts (Piper/Browser TTS, half-duplex STT, mic meter)
│   └── types/               # Strict ABDM UHI v1 TypeScript contracts (uhi.ts)
├── tts-service/             # FastAPI + Piper ONNX neural TTS microservice & voice downloader
├── docs/
│   └── architecture.md      # Protocol details, clinical guardrails, and live ABDM UHI upgrade path
├── public/                  # PWA manifest & icon
├── Dockerfile               # Multi-stage Node 20 -> Nginx 1.27 build
├── docker-compose.yml       # Zero-key full stack (raktping :3000 + tts :5050)
├── nginx.conf               # SPA routing, /healthz, and /api/tts/* proxy
└── .env.example             # Optional future production variables (zero keys needed now)
```

For full protocol mappings, two-layer architecture rationale, and the live ABDM EUA / Project Vaani STT roadmap, see [docs/architecture.md](docs/architecture.md).
