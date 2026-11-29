import { useState, type FormEvent } from 'react';
import { LocateFixed, MapPin, Mic, MicOff, Send } from 'lucide-react';
import {
  BENGALURU_ADMIN_AREA,
  BENGALURU_DEFAULT_CENTER,
} from '../data/bengaluruBloodBanks';
import { SAMPLE_VOICE_CHIPS } from '../data/sampleVoiceChips';
import type { SttLanguageOption } from '../hooks/useVoiceDispatch';
import type { UHISearchLocation } from '../types/uhi';

interface VoiceCaptureStepProps {
  sttSupported: boolean;
  sttLanguage: SttLanguageOption;
  onChangeSttLanguage: (lang: SttLanguageOption) => void;
  isListening: boolean;
  interimTranscript: string;
  voiceError: string | null;
  searchLocation: UHISearchLocation;
  onChangeSearchLocation: (loc: UHISearchLocation) => void;
  onStartListening: () => void;
  onStopListening: () => void;
  onSubmitTranscript: (transcript: string, confidence?: number) => void;
}

const LANGUAGE_OPTIONS: ReadonlyArray<{ code: SttLanguageOption; label: string }> = [
  { code: 'en-IN', label: 'English (IN)' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ (kn-IN)' },
  { code: 'hi-IN', label: 'हिन्दी (hi-IN)' },
  { code: 'ta-IN', label: 'தமிழ் (ta-IN)' },
];

export function VoiceCaptureStep({
  sttSupported,
  sttLanguage,
  onChangeSttLanguage,
  isListening,
  interimTranscript,
  voiceError,
  searchLocation,
  onChangeSearchLocation,
  onStartListening,
  onStopListening,
  onSubmitTranscript,
}: VoiceCaptureStepProps) {
  const [manualInput, setManualInput] = useState('');
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = manualInput.trim();
    if (trimmed.length === 0) return;
    onSubmitTranscript(trimmed, 0.98);
  };

  const handleUseBrowserGps = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGeoStatus('Browser GPS unavailable — using Central Bengaluru (MG Road).');
      return;
    }
    setGeoStatus('Acquiring GPS...');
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
            label: 'Live Device GPS (Bengaluru)',
          });
          setGeoStatus('Locked onto live Bengaluru GPS coordinates.');
        } else {
          onChangeSearchLocation({
            mode: 'GPS_RADIUS',
            lat: BENGALURU_DEFAULT_CENTER.lat,
            lng: BENGALURU_DEFAULT_CENTER.lng,
            radius_km: 15,
            label: BENGALURU_DEFAULT_CENTER.label,
          });
          setGeoStatus('Device outside Bengaluru — anchored to MG Road demo center.');
        }
      },
      () => {
        setGeoStatus('GPS permission declined — using Central Bengaluru (MG Road).');
      },
      { timeout: 5000 },
    );
  };

  const activeRadius = searchLocation.mode === 'GPS_RADIUS' ? searchLocation.radius_km : null;

  return (
    <div className="flex-1 px-4 py-4 space-y-5">
      <section aria-label="Voice language and UHI discovery scope" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-base font-bold text-slate-100">
            Speak Blood Requirement
          </h1>
          <span className="text-xs text-slate-400">Zero-Key STT</span>
        </div>

        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Speech language">
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = sttLanguage === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => onChangeSttLanguage(opt.code)}
                className={`min-h-[40px] rounded-xl px-2 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                  active
                    ? 'bg-slate-100 text-slate-950'
                    : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
              <MapPin className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
              {searchLocation.mode === 'GPS_RADIUS'
                ? `${searchLocation.label ?? BENGALURU_DEFAULT_CENTER.label} • ${searchLocation.radius_km} km`
                : `${BENGALURU_ADMIN_AREA.state_name} / ${BENGALURU_ADMIN_AREA.district_name}`}
            </span>
            <button
              type="button"
              onClick={handleUseBrowserGps}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 transition-colors duration-150"
            >
              <LocateFixed className="h-3 w-3 text-emerald-400" aria-hidden="true" />
              <span>Live GPS</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-xs tabular-nums">
            <button
              type="button"
              onClick={() =>
                onChangeSearchLocation({
                  mode: 'GPS_RADIUS',
                  lat:
                    searchLocation.mode === 'GPS_RADIUS'
                      ? searchLocation.lat
                      : BENGALURU_DEFAULT_CENTER.lat,
                  lng:
                    searchLocation.mode === 'GPS_RADIUS'
                      ? searchLocation.lng
                      : BENGALURU_DEFAULT_CENTER.lng,
                  radius_km: 15,
                  label:
                    searchLocation.mode === 'GPS_RADIUS'
                      ? searchLocation.label
                      : BENGALURU_DEFAULT_CENTER.label,
                })
              }
              className={`min-h-[38px] rounded-lg px-2 font-semibold transition-colors duration-150 ${
                activeRadius === 15
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              GPS • 15 km
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeSearchLocation({
                  mode: 'GPS_RADIUS',
                  lat:
                    searchLocation.mode === 'GPS_RADIUS'
                      ? searchLocation.lat
                      : BENGALURU_DEFAULT_CENTER.lat,
                  lng:
                    searchLocation.mode === 'GPS_RADIUS'
                      ? searchLocation.lng
                      : BENGALURU_DEFAULT_CENTER.lng,
                  radius_km: 25,
                  label:
                    searchLocation.mode === 'GPS_RADIUS'
                      ? searchLocation.label
                      : BENGALURU_DEFAULT_CENTER.label,
                })
              }
              className={`min-h-[38px] rounded-lg px-2 font-semibold transition-colors duration-150 ${
                activeRadius === 25
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              GPS • 25 km
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeSearchLocation({
                  mode: 'STATE_DISTRICT',
                  state_code: BENGALURU_ADMIN_AREA.state_code,
                  district_code: BENGALURU_ADMIN_AREA.district_code,
                  state_name: BENGALURU_ADMIN_AREA.state_name,
                  district_name: BENGALURU_ADMIN_AREA.district_name,
                })
              }
              className={`min-h-[38px] rounded-lg px-2 font-semibold transition-colors duration-150 ${
                searchLocation.mode === 'STATE_DISTRICT'
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              District 572
            </button>
          </div>

          {geoStatus && <p className="text-[11px] text-slate-300">{geoStatus}</p>}
        </div>
      </section>

      <section
        aria-label="Emergency voice microphone"
        className="rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-5 flex flex-col items-center text-center space-y-3"
      >
        <button
          type="button"
          onClick={isListening ? onStopListening : onStartListening}
          className={`relative inline-flex h-28 w-28 items-center justify-center rounded-full font-bold text-white transition-transform duration-150 active:scale-95 ${
            isListening
              ? 'bg-rose-600 ring-4 ring-rose-500/40'
              : 'bg-red-600 hover:bg-red-500'
          }`}
          aria-pressed={isListening}
        >
          {isListening && (
            <span
              className="absolute inset-0 rounded-full border-2 border-rose-400 animate-ping"
              aria-hidden="true"
            />
          )}
          <span className="flex flex-col items-center gap-1.5">
            {isListening ? (
              <MicOff className="h-8 w-8" aria-hidden="true" />
            ) : (
              <Mic className="h-8 w-8" aria-hidden="true" />
            )}
            <span className="text-xs font-semibold tracking-tight">
              {isListening ? 'Stop Mic' : 'Tap to Speak'}
            </span>
          </span>
        </button>

        <div className="space-y-1 max-w-[34ch]">
          <p className="text-sm font-semibold text-slate-100">
            {isListening
              ? 'Listening... state units, blood group (+Ve/-Ve) & component'
              : 'Tap to Speak Emergency Request'}
          </p>
          <p className="text-xs text-slate-300">
            Supports English, Kannada, Hindi, Tamil &amp; code-switched speech
          </p>
        </div>

        {interimTranscript && (
          <div className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-left text-xs text-slate-100">
            <span className="text-rose-400 font-semibold mr-1.5">Live:</span>
            {interimTranscript}
          </div>
        )}

        {!sttSupported && (
          <p className="w-full rounded-xl border border-amber-500/30 bg-amber-950/50 px-3 py-2 text-xs text-amber-200">
            Web Speech STT is unavailable in this browser. Tap any Sample Voice Chip or type below to run the identical UHI pipeline.
          </p>
        )}

        {voiceError && (
          <p className="w-full rounded-xl border border-amber-500/30 bg-amber-950/50 px-3 py-2 text-xs text-amber-200">
            {voiceError}
          </p>
        )}
      </section>

      <section aria-label="Sample Voice Chips" className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-100">
            Sample Voice Chips (Mic-Less Judge Mode)
          </h2>
          <span className="text-[11px] text-slate-400">1-tap preset</span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {SAMPLE_VOICE_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              data-testid={`sample-chip-${chip.id}`}
              onClick={() => onSubmitTranscript(chip.transcript, 0.96)}
              className="w-full min-h-[56px] rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800/90 active:bg-slate-800 px-3.5 py-2.5 text-left transition-colors duration-150 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-100">{chip.label}</span>
                <span className="rounded-full bg-red-950/80 border border-red-500/30 px-2 py-0.5 text-[11px] font-semibold text-red-200">
                  {chip.languageBadge}
                </span>
              </div>
              <p className="text-xs text-slate-200 leading-snug">
                &ldquo;{chip.transcript}&rdquo;
              </p>
              <p className="text-[11px] text-slate-400">{chip.demoHighlight}</p>
            </button>
          ))}
        </div>
      </section>

      <form onSubmit={handleManualSubmit} className="space-y-2 pt-1">
        <label htmlFor="manual-transcript-input" className="block text-xs font-semibold text-slate-200">
          Or type / edit request manually
        </label>
        <div className="flex gap-2">
          <input
            id="manual-transcript-input"
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="e.g., 2 units O negative PRBC urgent Indiranagar"
            className="flex-1 min-h-[48px] rounded-xl border border-slate-700 bg-slate-900 px-3.5 text-sm text-slate-50 placeholder:text-slate-400"
          />
          <button
            type="submit"
            disabled={manualInput.trim().length === 0}
            className="min-h-[48px] inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:bg-slate-800 disabled:text-slate-500 px-4 text-sm font-bold text-white transition-colors duration-150"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Parse</span>
          </button>
        </div>
      </form>
    </div>
  );
}
