import { useState, type FormEvent } from 'react';
import { LocateFixed, MapPin, Mic, MicOff, ArrowRight } from 'lucide-react';
import {
  BENGALURU_ADMIN_AREA,
  BENGALURU_DEFAULT_CENTER,
} from '../data/bengaluruBloodBanks';
import { SAMPLE_VOICE_CHIPS } from '../data/sampleVoiceChips';
import type { SttDebugInfo, SttLanguageOption } from '../hooks/useVoiceDispatch';
import type { UHISearchLocation } from '../types/uhi';

interface VoiceCaptureStepProps {
  sttSupported: boolean;
  sttLanguage: SttLanguageOption;
  onChangeSttLanguage: (lang: SttLanguageOption) => void;
  isListening: boolean;
  micLevel: number;
  interimTranscript: string;
  voiceError: string | null;
  lastSttDebug: SttDebugInfo | null;
  searchLocation: UHISearchLocation;
  onChangeSearchLocation: (loc: UHISearchLocation) => void;
  onStartListening: () => void;
  onStopAndParseNow: () => void;
  onSubmitTranscript: (
    transcript: string,
    confidence?: number,
    source?: 'mic' | 'chip' | 'typed',
  ) => void;
}

const LANGUAGE_OPTIONS: ReadonlyArray<{ code: SttLanguageOption; label: string }> = [
  { code: 'en-IN', label: 'EN' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ' },
  { code: 'hi-IN', label: 'हिन्दी' },
  { code: 'ta-IN', label: 'தமிழ்' },
];

const BAR_WEIGHTS = [0.45, 0.78, 1.0, 0.85, 0.55] as const;

export function VoiceCaptureStep({
  sttSupported,
  sttLanguage,
  onChangeSttLanguage,
  isListening,
  micLevel,
  interimTranscript,
  voiceError,
  lastSttDebug,
  searchLocation,
  onChangeSearchLocation,
  onStartListening,
  onStopAndParseNow,
  onSubmitTranscript,
}: VoiceCaptureStepProps) {
  const [manualInput, setManualInput] = useState('');
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = manualInput.trim();
    if (trimmed.length === 0) return;
    onSubmitTranscript(trimmed, 0.98, 'typed');
  };

  const handleCycleLocationScope = () => {
    const baseLat =
      searchLocation.mode === 'GPS_RADIUS'
        ? searchLocation.lat
        : BENGALURU_DEFAULT_CENTER.lat;
    const baseLng =
      searchLocation.mode === 'GPS_RADIUS'
        ? searchLocation.lng
        : BENGALURU_DEFAULT_CENTER.lng;
    const baseLabel =
      searchLocation.mode === 'GPS_RADIUS'
        ? searchLocation.label ?? BENGALURU_DEFAULT_CENTER.label
        : BENGALURU_DEFAULT_CENTER.label;

    if (searchLocation.mode === 'GPS_RADIUS' && searchLocation.radius_km === 15) {
      onChangeSearchLocation({
        mode: 'GPS_RADIUS',
        lat: baseLat,
        lng: baseLng,
        radius_km: 25,
        label: baseLabel,
      });
    } else if (searchLocation.mode === 'GPS_RADIUS' && searchLocation.radius_km === 25) {
      onChangeSearchLocation({
        mode: 'STATE_DISTRICT',
        state_code: BENGALURU_ADMIN_AREA.state_code,
        district_code: BENGALURU_ADMIN_AREA.district_code,
        state_name: BENGALURU_ADMIN_AREA.state_name,
        district_name: BENGALURU_ADMIN_AREA.district_name,
      });
    } else {
      onChangeSearchLocation({
        mode: 'GPS_RADIUS',
        lat: baseLat,
        lng: baseLng,
        radius_km: 15,
        label: baseLabel,
      });
    }
  };

  const handleUseBrowserGps = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGeoStatus('GPS unavailable — anchored to Central Bengaluru.');
      return;
    }
    setGeoStatus('Locating...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const inBengaluru =
          latitude >= 12.7 && latitude <= 13.2 && longitude >= 77.4 && longitude <= 77.85;
        if (inBengaluru) {
          const currentRadius =
            searchLocation.mode === 'GPS_RADIUS' ? searchLocation.radius_km : 15;
          onChangeSearchLocation({
            mode: 'GPS_RADIUS',
            lat: Number(latitude.toFixed(4)),
            lng: Number(longitude.toFixed(4)),
            radius_km: currentRadius,
            label: 'Bengaluru GPS',
          });
          setGeoStatus('Updated to device GPS coordinates.');
        } else {
          onChangeSearchLocation({
            mode: 'GPS_RADIUS',
            lat: BENGALURU_DEFAULT_CENTER.lat,
            lng: BENGALURU_DEFAULT_CENTER.lng,
            radius_km: 15,
            label: BENGALURU_DEFAULT_CENTER.label,
          });
          setGeoStatus('Outside Bengaluru — anchored to MG Road center.');
        }
      },
      () => {
        setGeoStatus('Location permission declined — using MG Road center.');
      },
      { timeout: 5000 },
    );
  };

  const locationSummary =
    searchLocation.mode === 'GPS_RADIUS'
      ? `Bengaluru · ${searchLocation.radius_km} km GPS`
      : 'Karnataka · Bengaluru Urban';

  return (
    <div className="flex-1 px-4 py-5 space-y-5">
      <div className="space-y-1">
        <h1 className="text-[22px] font-bold tracking-tight text-[#111827] leading-tight">
          What blood do you need?
        </h1>
        <p className="text-sm text-[#4B5563]">
          Speak in English, Kannada, Hindi, or Tamil
        </p>
      </div>

      {/* Hero Voice Card */}
      <section
        aria-label="Voice capture"
        className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.04)] space-y-4"
      >
        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Speech language">
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = sttLanguage === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => onChangeSttLanguage(opt.code)}
                className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors duration-150 ${
                  active
                    ? 'bg-[#111827] text-white'
                    : 'bg-[#F7F6F2] text-[#4B5563] border border-[#E5E7EB] hover:bg-neutral-200/70'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="py-2 flex flex-col items-center text-center space-y-3">
          <button
            type="button"
            data-testid="hero-mic-button"
            onClick={isListening ? onStopAndParseNow : onStartListening}
            aria-pressed={isListening}
            className={`relative inline-flex h-[88px] w-[88px] items-center justify-center rounded-full text-white shadow-sm transition-all duration-150 active:scale-95 ${
              isListening
                ? 'bg-[#B91C1C] ring-4 ring-[#FEE2E2]'
                : 'bg-[#DC2626] hover:bg-[#B91C1C]'
            }`}
          >
            {isListening ? (
              <MicOff className="h-8 w-8" aria-hidden="true" />
            ) : (
              <Mic className="h-8 w-8" aria-hidden="true" />
            )}
          </button>

          {isListening ? (
            <div className="space-y-2 w-full">
              <div
                aria-label="Live microphone audio level"
                className="flex items-end justify-center gap-1.5 h-6"
              >
                {BAR_WEIGHTS.map((weight, idx) => {
                  const pct = Math.max(20, Math.round((0.18 + micLevel * 0.82) * weight * 100));
                  return (
                    <span
                      key={idx}
                      style={{ height: `${pct}%` }}
                      className="w-1.5 rounded-full bg-[#DC2626] transition-[height] duration-75"
                    />
                  );
                })}
              </div>
              <p className="text-xs font-semibold text-[#DC2626]">
                Listening · Tap to stop &amp; parse
              </p>
            </div>
          ) : (
            <p className="text-xs font-medium text-[#4B5563]">
              Tap microphone to speak units, blood group &amp; component
            </p>
          )}

          {interimTranscript && (
            <div className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F6F2] px-3 py-2 text-left text-xs text-[#111827]">
              <span className="font-semibold text-[#DC2626] mr-1.5">Live:</span>
              {interimTranscript}
            </div>
          )}

          {!sttSupported && (
            <p className="w-full rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#B45309]">
              Live mic STT unavailable in this browser. Tap a sample request or type below.
            </p>
          )}

          {voiceError && (
            <p className="w-full rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#B45309]">
              {voiceError}
            </p>
          )}

          {lastSttDebug && !isListening && (
            <p className="text-[11px] font-mono text-[#6B7280] truncate max-w-full">
              Last input ({lastSttDebug.source}): &ldquo;{lastSttDebug.raw}&rdquo;
            </p>
          )}
        </div>

        {/* Compact 1-line location bar */}
        <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="cycle-location-btn"
            onClick={handleCycleLocationScope}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#111827] hover:text-[#DC2626] transition-colors duration-150 min-w-0 truncate"
            title="Tap to cycle discovery area (15 km / 25 km / District 572)"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
            <span className="truncate">{locationSummary}</span>
            <span className="text-[11px] text-[#6B7280] shrink-0">· Tap to change</span>
          </button>

          <button
            type="button"
            onClick={handleUseBrowserGps}
            aria-label="Use current device GPS"
            title="Use current device GPS"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F7F6F2] text-[#4B5563] hover:text-[#111827] hover:bg-neutral-200/70 transition-colors duration-150"
          >
            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {geoStatus && (
          <p className="text-[11px] text-[#6B7280]">{geoStatus}</p>
        )}
      </section>

      {/* Quick Sample Requests */}
      <section aria-label="Quick Sample Requests" className="space-y-2.5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-[#111827]">
            Quick Sample Requests (No Mic Needed)
          </h2>
        </div>

        <div className="space-y-2">
          {SAMPLE_VOICE_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              data-testid={`sample-chip-${chip.id}`}
              onClick={() => onSubmitTranscript(chip.transcript, 0.96, 'chip')}
              className="w-full min-h-[54px] rounded-xl border border-[#E5E7EB] bg-white hover:border-[#D1D5DB] hover:bg-neutral-50 active:bg-neutral-100 px-3.5 py-2.5 text-left transition-colors duration-150 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-[13px] font-medium text-[#111827] leading-snug">
                  &ldquo;{chip.transcript}&rdquo;
                </p>
                <p className="text-xs text-[#6B7280] truncate">{chip.label}</p>
              </div>
              <span className="shrink-0 rounded-full border border-[#E5E7EB] bg-[#F7F6F2] px-2.5 py-0.5 text-[11px] font-medium text-[#4B5563]">
                {chip.languageBadge}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Dictation / Manual Type Bar */}
      <form onSubmit={handleManualSubmit} className="pt-1">
        <label htmlFor="manual-transcript-input" className="sr-only">
          Or dictate with Wispr Flow or type request
        </label>
        <div className="flex gap-2">
          <input
            id="manual-transcript-input"
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Or dictate with Wispr Flow / type here..."
            className="flex-1 min-h-[48px] rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm text-[#111827] placeholder:text-[#6B7280]"
          />
          <button
            type="submit"
            disabled={manualInput.trim().length === 0}
            aria-label="Parse typed request"
            className="min-h-[48px] inline-flex items-center gap-1.5 rounded-xl bg-[#111827] hover:bg-black disabled:bg-[#E5E7EB] disabled:text-[#6B7280] px-4 text-sm font-semibold text-white transition-colors duration-150"
          >
            <span>Go</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
}
