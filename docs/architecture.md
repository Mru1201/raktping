# RaktPing Systems Architecture

RaktPing is a 60-second, voice-first emergency blood and component dispatch PWA built for India (Bengaluru MVP) on **ABDM UHI v1** contracts with a deterministic clinical parser, offline **Piper ONNX** neural voice read-back, and a clean two-layer separation between indicative blood bank discovery and active counter confirmation.

---

## 1. End-to-End Voice-to-Pickup Pipeline

```mermaid
flowchart TD
    A["1. Dual-Entry Funnel<br/>Browser Web Speech API (continuous + AnalyserNode)<br/>OR 4 Sample Voice Chips / Wispr Flow Text Bar"] --> B["parser.ts<br/>Normalize + Guardrails + UHI Codes"]
    B --> C["2. Safety Read-Back Gate<br/>phonetic.ts + useVoiceDispatch.ts"]
    C <-->|"POST /api/tts/synthesize<br/>Half-duplex: stop mic before audio"| D["Piper ONNX TTS Sidecar (:5050)<br/>4 offline voices + 2-slot LRU cache<br/>(Fallback: window.speechSynthesis)"]
    C -->|"Spoken Yes/Haan/Sari<br/>or Tap Confirm & Broadcast"| E["buildUHISearchRequest()<br/>nic2008:86906 · core v0.7.1"]
    E --> F["Layer 1: DiscoveryAdapter<br/>MockUHIAdapter streams /on_search<br/>1.4s–13.4s (15s soft window)"]
    F --> G["Layer 2: broadcastEngine.ts + compatibility.ts<br/>60s counter ping · Platelet <48h priority<br/>Component-aware compatibility"]
    G -->|"CONFIRMED bank"| H["5. SoftHoldToken (20 min)<br/>RP-BLR-XXXX · Maps & Counter tel:<br/>Conditional SDP Donor Checklist"]
```

---

## 2. ABDM UHI v1 Protocol Compliance

All discovery requests (`src/engine/parser.ts` -> `UHISearchRequest`) and streamed callbacks (`src/adapters/MockUHIAdapter.ts` -> `UHIOnSearchResponse`) conform to the ABDM Unified Health Interface (UHI) blood-stock contract defined in `src/types/uhi.ts`:

- **Domain:** `nic2008:86906` (`UHI_DOMAIN`)
- **Core Version:** `0.7.1` (`UHI_CORE_VERSION`)
- **Fulfillment Type:** `BloodStock` (`UHI_FULFILLMENT_TYPE`)

### ABDM UHI Numeric Code Tables

| `BloodGroupCode` | Label | Notes |
| :--- | :--- | :--- |
| `'11'` / `'12'` | `A+Ve` / `A-Ve` | Group A |
| `'13'` / `'14'` | `B+Ve` / `B-Ve` | Group B |
| `'15'` / `'16'` | `O+Ve` / `O-Ve` | Group O |
| `'17'` / `'18'` | `AB+Ve` / `AB-Ve` | Group AB |
| `'22'` / `'23'` | `Oh+Ve` / `Oh-Ve` | Rare Bombay blood phenotype |
| `'-1'` | `All Groups` | Wildcard lookup across standard ABO/Rh |

| `ComponentCode` | Component Name | Default / Special Handling |
| :--- | :--- | :--- |
| `'11'` | `Whole Blood` | ABO-identical only in compatibility engine |
| `'12'` | `PRBC` | Default clinical guardrail when component is omitted |
| `'13'` | `FFP` | Reversed ABO plasma rules (`AB` universal plasma donor) |
| `'14'` | `Single Donor Platelet (SDP)` | Expiry boost + conditional replacement-donor advisory |
| `'20'` | `Platelet Concentrate` | 5-day shelf-life expiry boost (`<48h` priority) |
| `'23'` | `Random Donor Platelets (RDP)` | 5-day shelf-life expiry boost (`<48h` priority) |
| `'28'` | `SAGM PRBC` | Strict numeric code match (distinct from `'12'` PRBC) |
| `'29'` | `Irradiated RBC` | Strict numeric code match |
| `'30'` | `Leukoreduced RBC` | Strict numeric code match |

### Protocol Normalization & Search Scope
1. **Strict Numeric Component Matching:** Banks match exact numeric `ComponentCode` values rather than conflating specialized products (e.g., requesting `'29'` Irradiated RBC will not silently substitute generic `'12'` PRBC stock).
2. **Availability Normalization:** Upstream UHI / e-RaktKosh providers emit both `'Not Available'` and `'NotAvailable'`. `normalizeAvailability()` canonicalizes both into `'NotAvailable'` while retaining the raw token for protocol inspection.
3. **Dual Location Modes:**
   - `GPS_RADIUS`: Haversine filtering around device coordinates or Central Bengaluru (`12.9716, 77.5946`) at `15 km` or `25 km`.
   - `STATE_DISTRICT`: Regulatory fallback (`state_code: '29'` Karnataka, `district_code: '572'` Bengaluru Urban) when GPS radius returns too few banks.
4. **Why Async `/on_search` Requires a 15-Second Soft Window:** Like Beckn, ABDM UHI decouples `/search` (immediate ACK) from asynchronous HSPA `/on_search` callbacks pushed to `consumer_uri`. `MockUHIAdapter.searchStream()` stamps a unique `transaction_id`, streams simulated Bengaluru HSPA responses between `1.4s` and `13.4s`, and closes the collection window at `UHI_SOFT_WINDOW_CLOSE_MS = 15_000`.

---

## 3. Two-Layer Separation: Why Discovery != Reservation

ABDM UHI v1 / e-RaktKosh provides **indicative blood-stock discovery only** (`search` / `on_search`). Blood banks cannot reliably honor blind automated stock locks without bedside cross-matching and phlebotomy counter readiness. RaktPing models this operational boundary explicitly:

- **Layer 1 — Indicative UHI Discovery (`MockUHIAdapter`):**
  - Displays indicative unit counts, NBTC processing fee caps (`fee_policy`), accreditation/screening tiers (`NABH`/`NQAS`, `MNAT`/`ELISA`), `free_issue_eligible` flags, and stock sync age (`LIVE_SYNC` vs. `DAILY_SYNC`).
  - Always exposes a direct one-tap `tel:` call button so attendants can speak to the blood bank counter immediately.
- **Layer 2 — Parallel Counter Verification & Soft Hold (`broadcastEngine.ts`):**
  - Enrolls each discovered bank into a **60-second parallel broadcast** (`QUEUED` -> `PINGING` -> `RINGING_COUNTER` -> `CONFIRMED` / `OUT_OF_STOCK` / `NO_ANSWER`).
  - Ranks centres via `computePriorityScore()`, combining clinical compatibility tier (`EXACT` > `SAFE_ALTERNATIVE` > `EMERGENCY_UNIVERSAL`), unit sufficiency, **platelet `<48h` expiry priority weighting** (mitigating short 5-day platelet wastage), `LIVE_SYNC` freshness, `MNAT` NAT-screening tier, and Bengaluru distance.
  - Only once a counter confirms availability (simulated or phone-verified) can the user mint a 20-minute `RP-BLR-XXXX` `SoftHoldToken` and open turn-by-turn navigation.

---

## 4. Clinical Safety Guardrails

1. **Missing Rh Polarity Refusal (`src/engine/parser.ts`):** Bare ABO tokens (`"A"`, `"B"`, `"O"`, `"AB"` without `+`, `-`, `positive`, or `negative`) return `bloodGroupCode: null` with `needsClarification: true` and an explicit warning — RaktPing **never** guesses Rh positive.
2. **Hindi `"do"` Ambiguity Guard (`src/engine/parser.ts`):** Disambiguates Hindi numeral `"do"` (`2` when immediately preceding `unit`/`units`/`bag`/`bags`/`packet`/`packets`) from English `"do you have..."` (`1` unit default).
3. **Component-Aware Compatibility (`src/engine/compatibility.ts`):**
   - **PRBC & Specialized RBCs (`12`, `28`, `29`, `30`):** Standard donor RBC antigen compatibility (`O-Ve` universal emergency RBC donor).
   - **FFP Plasma (`13`):** **Reversed ABO compatibility** — `AB+Ve`/`AB-Ve` are universal FFP donors because AB plasma lacks anti-A and anti-B isoagglutinins; RBC donor logic is never applied to plasma.
   - **Whole Blood (`11`):** Strictly ABO-identical (`EXACT` match only) due to residual donor plasma antibodies.
   - **Bombay Phenotype (`22` `Oh+Ve`, `23` `Oh-Ve`):** Strict isolation rejecting `O-Ve` (`16`) because `Oh` patients carry potent anti-H antibodies that cause fatal acute hemolysis against standard group O RBCs.
4. **Half-Duplex Voice Loop Guardrail (`src/hooks/useVoiceDispatch.ts`):** `speak()` calls `stopListening()` and tears down the `AudioContext`/`AnalyserNode` meter before Piper/browser TTS playback begins, followed by a `250ms` post-TTS debounce before opening confirmation speech recognition so speaker output never self-triggers broadcast.
5. **Conditional SDP Replacement-Donor Advisory (`broadcastEngine.ts` + `PickupTokenStep.tsx`):** Automatically surfaces apheresis replacement-donor screening preparation alongside requisition & cold-chain/agitator carrier items only when `componentCode === '14'`.

---

## 5. Production Upgrade Path

- **Live ABDM UHI Gateway Swap:** Implement a `LiveUHIGatewayAdapter` conforming to `DiscoveryAdapter` (`src/adapters/DiscoveryAdapter.ts`). Register RaktPing as an ABDM End User Application (EUA), sign outbound `/search` payloads with Ed25519 HTTP `Authorization` headers (`Blake2b-512` digest), and terminate inbound HSPA `/on_search` callbacks at `ABDM_EUA_CONSUMER_URI`, pushing `DiscoveryStreamEvent` records to the client over SSE or WebSockets with zero UI changes.
- **Production Indic STT Sidecar:** The TTS tier already runs a self-hosted CPU **Piper ONNX** FastAPI microservice (`tts-service/app.py`) serving `en_US-lessac-medium`, `hi_IN-rohan-medium`, `kn_IN-google-medium`, and `ta_IN-google-medium` behind Nginx at `/api/tts/*` (with a 2-voice LRU cache keeping RAM under ~250 MB). For noisy ICU corridors where browser `SpeechRecognition` struggles, plug a GPU-backed **Project Vaani `SraVaani-1.0`** (IISc Bengaluru 430M FastConformer, MIT) or **AI4Bharat `IndicConformer`** service into `STT_SIDECAR_URL`.
