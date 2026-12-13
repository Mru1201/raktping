import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  AudioWaveform,
  LocateFixed,
  MapPin,
  Mic,
} from 'lucide-react';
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
  hasLiveRelay: boolean;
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

type LanguageFilterId = 'auto' | SttLanguageOption;

const LANGUAGE_PILLS: ReadonlyArray<{
  id: LanguageFilterId;
  sttCode: SttLanguageOption;
  label: string;
}> = [
  { id: 'auto', sttCode: 'en-IN', label: 'Auto Code-Mix' },
  { id: 'en-IN', sttCode: 'en-IN', label: 'English' },
  { id: 'kn-IN', sttCode: 'kn-IN', label: 'ಕನ್ನಡ' },
  { id: 'hi-IN', sttCode: 'hi-IN', label: 'हिंदी' },
  { id: 'ta-IN', sttCode: 'ta-IN', label: 'தமிழ்' },
];

export function VoiceCaptureStep({
  sttSupported,
  sttLanguage,
  hasLiveRelay,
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
  const [selectedLangPill, setSelectedLangPill] = useState<LanguageFilterId>(() =>
    sttLanguage === 'en-IN' ? 'auto' : sttLanguage,
  );
  const [manualInput, setManualInput] = useState('');
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const listeningRef = useRef(isListening);
  const micLevelRef = useRef(micLevel);

  listeningRef.current = isListening;
  micLevelRef.current = micLevel;

  // Audio-reactive coral-crimson harmonic sphere canvas from Stitch Breeze design
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    let rafId = 0;
    let phase = 0;
    let smoothedEnergy = 0.25;

    const drawSphere = () => {
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      ctx.clearRect(0, 0, w, h);

      const active = listeningRef.current;
      const targetEnergy = active ? Math.max(0.55, Math.min(1.25, 0.55 + micLevelRef.current)) : 0.25;
      smoothedEnergy += (targetEnergy - smoothedEnergy) * 0.1;
      phase += active ? 0.08 : 0.025;

      const aura = ctx.createRadialGradient(cx, cy, 36, cx, cy, 84);
      aura.addColorStop(0, 'rgba(225, 29, 72, 0.18)');
      aura.addColorStop(0.65, 'rgba(254, 205, 211, 0.24)');
      aura.addColorStop(1, 'rgba(244, 247, 250, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, 84, 0, Math.PI * 2);
      ctx.fill();

      const layers = [
        {
          baseR: 58,
          amp: 8 * smoothedEnergy,
          freq: 5,
          speed: 1.1,
          stroke: 'rgba(225, 29, 72, 0.28)',
          fill: 'rgba(255, 241, 242, 0.72)',
        },
        {
          baseR: 50,
          amp: 6 * smoothedEnergy,
          freq: 4,
          speed: -1.4,
          stroke: 'rgba(225, 29, 72, 0.45)',
          fill: 'rgba(254, 205, 211, 0.45)',
        },
      ];

      for (const layer of layers) {
        ctx.beginPath();
        const steps = 72;
        for (let i = 0; i <= steps; i += 1) {
          const a = (i / steps) * Math.PI * 2;
          const wave =
            Math.sin(a * layer.freq + phase * layer.speed) * layer.amp +
            Math.cos(a * (layer.freq - 1) - phase * 0.9) * (layer.amp * 0.45);
          const r = layer.baseR + wave;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.closePath();
        ctx.fillStyle = layer.fill;
        ctx.fill();
        ctx.strokeStyle = layer.stroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      const coreR = 39 + Math.sin(phase * 1.8) * (2.5 * smoothedEnergy);
      const sphereGrad = ctx.createRadialGradient(cx - 12, cy - 14, 6, cx, cy, coreR + 6);
      sphereGrad.addColorStop(0, '#FB7185');
      sphereGrad.addColorStop(0.45, '#E11D48');
      sphereGrad.addColorStop(1, '#9F1239');

      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fillStyle = sphereGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(cx, cy + 4, coreR * 0.78, coreR * 0.28, -0.25, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      rafId = window.requestAnimationFrame(drawSphere);
    };

    rafId = window.requestAnimationFrame(drawSphere);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleSelectLanguagePill = (pill: (typeof LANGUAGE_PILLS)[number]) => {
    setSelectedLangPill(pill.id);
    onChangeSttLanguage(pill.sttCode);
  };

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
      setGeoStatus('GPS unavailable — anchored to Central Bengaluru (MG Road).');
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
          setGeoStatus('Updated to live device GPS coordinates.');
        } else {
          onChangeSearchLocation({
            mode: 'GPS_RADIUS',
            lat: BENGALURU_DEFAULT_CENTER.lat,
            lng: BENGALURU_DEFAULT_CENTER.lng,
            radius_km: 15,
            label: BENGALURU_DEFAULT_CENTER.label,
          });
          setGeoStatus('Outside Bengaluru — anchored to Central Bengaluru (MG Road).');
        }
      },
      () => {
        setGeoStatus('Location permission declined — using Central Bengaluru (MG Road).');
      },
      { timeout: 5000 },
    );
  };

  const locationSummary =
    searchLocation.mode === 'GPS_RADIUS'
      ? `${searchLocation.label ?? BENGALURU_DEFAULT_CENTER.label} · ${searchLocation.radius_km} km radius`
      : `${BENGALURU_ADMIN_AREA.state_name} · ${BENGALURU_ADMIN_AREA.district_name} (District 572)`;

  return (
    <div className="flex-1 px-4 py-4 flex flex-col gap-4">
      {/* Step Label & Heading */}
      <section className="flex flex-col gap-1">
        <span
          data-testid="step-caption"
          className="font-label text-label-sm uppercase text-primary-hover"
        >
          STEP 1 OF 4 · VOICE INTAKE
        </span>
        <h1 className="font-headline text-headline-lg text-text-primary">
          Speak emergency blood request
        </h1>
        <p className="font-body text-body-md text-text-secondary">
          English, Kannada, Hindi, or Tamil — hands-free
        </p>
      </section>

      {/* 5 Language Filter Pills */}
      <section aria-label="Voice language mode" className="flex flex-wrap items-center gap-1.5">
        {LANGUAGE_PILLS.map((pill) => {
          const active = selectedLangPill === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              aria-pressed={active}
              onClick={() => handleSelectLanguagePill(pill)}
              className={`inline-flex items-center px-3 py-1.5 rounded-full font-label text-label-md transition-colors duration-state-change ${
                active
                  ? 'bg-dark-action text-on-dark-action'
                  : 'bg-surface-card text-text-secondary border border-border-subtle hover:bg-surface-muted'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </section>

      {/* Compact Location Context Bar */}
      <section className="bg-surface-card rounded-xl border border-border-subtle px-3 py-2 shadow-breeze-card space-y-1">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="cycle-location-btn"
            onClick={handleCycleLocationScope}
            title="Tap to cycle radius (15 km / 25 km / District 572)"
            className="flex items-center gap-2 min-w-0 text-left hover:text-primary transition-colors duration-state-change"
          >
            <MapPin className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <span className="font-body text-body-sm text-text-primary tabular-nums truncate">
              {locationSummary}
            </span>
          </button>

          <button
            type="button"
            onClick={handleUseBrowserGps}
            aria-label="Use current device GPS"
            title="Use current device GPS"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface text-text-secondary hover:text-text-primary hover:bg-surface-muted transition-colors duration-state-change"
          >
            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {geoStatus && <p className="text-[11px] text-text-muted">{geoStatus}</p>}
      </section>

      {/* Centered Audio-Reactive Push-to-Talk Sphere */}
      <section
        aria-label="Voice capture"
        className="flex flex-col items-center justify-center py-2 gap-3 text-center"
      >
        <div className="relative flex items-center justify-center">
          {isListening && (
            <>
              <span
                className="breeze-ring-outer absolute w-44 h-44 rounded-full border border-primary/40 pointer-events-none"
                aria-hidden="true"
              />
              <span
                className="breeze-ring-inner absolute w-40 h-40 rounded-full border border-urgent-border pointer-events-none"
                aria-hidden="true"
              />
            </>
          )}

          <button
            type="button"
            data-testid="hero-mic-button"
            onClick={isListening ? onStopAndParseNow : onStartListening}
            aria-label={
              isListening
                ? 'Listening for emergency blood request, tap to stop and parse'
                : 'Tap audio-reactive sphere to speak emergency blood request'
            }
            aria-pressed={isListening}
            className="relative flex items-center justify-center w-44 h-44 rounded-full bg-urgent-tint/40 transition-transform duration-state-change active:scale-[0.97]"
          >
            <canvas
              ref={canvasRef}
              width={176}
              height={176}
              className="w-44 h-44 block pointer-events-none"
              aria-hidden="true"
            />
            <span className="absolute inline-flex h-16 w-16 items-center justify-center rounded-full bg-primary/90 text-on-primary shadow-breeze-hero pointer-events-none">
              {isListening ? (
                <Mic className="h-7 w-7 animate-pulse" aria-hidden="true" />
              ) : (
                <AudioWaveform className="h-7 w-7" aria-hidden="true" />
              )}
            </span>
          </button>
        </div>

        <p className="font-label text-label-md text-text-secondary text-center">
          {isListening
            ? `Listening via ${hasLiveRelay ? 'Sarvam Saaras v4' : 'Browser STT'}… tap sphere to parse`
            : 'Tap sphere & speak units, blood group, component'}
        </p>

        {interimTranscript && (
          <div className="w-full rounded-xl border border-urgent-border bg-urgent-tint px-3 py-2 text-left text-xs text-on-urgent-tint">
            <span className="font-semibold mr-1.5">Live:</span>
            {interimTranscript}
          </div>
        )}

        {!sttSupported && (
          <p className="w-full rounded-xl border border-calling-border bg-calling-surface px-3 py-2 text-xs text-on-calling-surface">
            Live mic STT unavailable in this browser. Tap a sample request or type below.
          </p>
        )}

        {voiceError && (
          <p className="w-full rounded-xl border border-calling-border bg-calling-surface px-3 py-2 text-xs text-on-calling-surface">
            {voiceError}
          </p>
        )}

        {lastSttDebug && !isListening && (
          <p className="text-[11px] font-mono text-text-muted truncate max-w-full">
            Last input ({lastSttDebug.source}): &ldquo;{lastSttDebug.raw}&rdquo;
          </p>
        )}
      </section>

      {/* 1-Tap Corridor Samples */}
      <section aria-label="1-Tap Corridor Samples" className="flex flex-col gap-2">
        <span className="font-label text-label-sm uppercase text-text-secondary">
          1-Tap Corridor Samples
        </span>

        <div className="flex flex-col gap-2">
          {SAMPLE_VOICE_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              data-testid={`sample-chip-${chip.id}`}
              onClick={() => onSubmitTranscript(chip.transcript, 0.96, 'chip')}
              className="w-full text-left flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-surface-card border border-border-subtle hover:border-primary hover:bg-urgent-tint/30 active:bg-urgent-tint/50 shadow-breeze-card transition-colors duration-state-change"
            >
              <div className="min-w-0 space-y-0.5">
                <span className="block font-body text-body-sm font-medium text-text-primary leading-snug">
                  &ldquo;{chip.transcript}&rdquo;
                </span>
                <span className="block text-[11px] text-text-muted">
                  {chip.languageBadge} · {chip.label}
                </span>
              </div>
              <AudioWaveform className="h-5 w-5 text-primary shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>

      {/* Wispr Flow / Manual Dictation Bar */}
      <form onSubmit={handleManualSubmit} className="pt-1 pb-2">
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
            className="flex-1 min-h-[48px] rounded-xl border border-border-subtle bg-surface-card px-3.5 text-sm text-text-primary placeholder:text-text-muted shadow-breeze-card"
          />
          <button
            type="submit"
            disabled={manualInput.trim().length === 0}
            aria-label="Parse typed request"
            className="min-h-[48px] inline-flex items-center gap-1.5 rounded-xl bg-dark-action hover:opacity-90 disabled:bg-surface-muted disabled:text-text-muted px-4 font-label text-label-lg text-on-dark-action transition-opacity duration-state-change"
          >
            <span>Go</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
}
