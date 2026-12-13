import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AudioWaveform,
  ChevronDown,
  ChevronUp,
  Mic,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import {
  buildSafetyReadbackScript,
  getLocalizedSpokenReadback,
  type TTSLanguageKey,
  type VerbalConfirmationResult,
} from '../engine/phonetic';
import type { SttLanguageOption, TtsEngineKind } from '../hooks/useVoiceDispatch';
import {
  ALL_COMPONENT_CODES,
  BLOOD_GROUP_LABELS,
  COMPONENT_LABELS,
  isPlateletComponent,
  type BloodGroupCode,
  type ComponentCode,
  type ParsedVoiceRequest,
  type UHISearchLocation,
} from '../types/uhi';

interface SafetyReadbackStepProps {
  parsed: ParsedVoiceRequest;
  searchLocation: UHISearchLocation;
  sttLanguage: SttLanguageOption;
  ttsEngine: TtsEngineKind;
  isListening: boolean;
  isSpeaking: boolean;
  interimTranscript: string;
  sttSupported: boolean;
  onUpdateParsed: (updated: ParsedVoiceRequest) => void;
  onSpeakReadback: (
    text: string,
    onEnd?: () => void,
    langKey?: TTSLanguageKey,
    englishFallbackText?: string,
  ) => void;
  onStartConfirmListening: (
    onDecision: (decision: VerbalConfirmationResult, raw: string) => void,
  ) => void;
  onConfirmBroadcast: () => void;
  onBack: () => void;
}

const SELECTABLE_BLOOD_GROUPS: readonly BloodGroupCode[] = [
  '15',
  '16',
  '13',
  '14',
  '11',
  '12',
  '17',
  '18',
  '22',
  '23',
  '-1',
];

const NBTC_BASELINE_CAP_INR: Record<ComponentCode, number> = {
  '11': 1450,
  '12': 1450,
  '13': 400,
  '14': 11000,
  '20': 400,
  '23': 400,
  '28': 1550,
  '29': 2200,
  '30': 2100,
};

function shortComponentLabel(code: ComponentCode): string {
  if (code === '14') return 'SDP';
  if (code === '23') return 'RDP';
  return COMPONENT_LABELS[code];
}

export function SafetyReadbackStep({
  parsed,
  searchLocation,
  sttLanguage,
  ttsEngine,
  isListening,
  isSpeaking,
  interimTranscript,
  sttSupported,
  onUpdateParsed,
  onSpeakReadback,
  onStartConfirmListening,
  onConfirmBroadcast,
  onBack,
}: SafetyReadbackStepProps) {
  const [showEditor, setShowEditor] = useState<boolean>(parsed.needsClarification);
  const [verbalFeedback, setVerbalFeedback] = useState<string | null>(null);
  const didAutoSpeakRef = useRef(false);

  const script = useMemo(() => buildSafetyReadbackScript(parsed), [parsed]);
  const localizedReadback = useMemo(
    () => getLocalizedSpokenReadback(parsed, sttLanguage),
    [parsed, sttLanguage],
  );

  const triggerReadbackAndListen = () => {
    setVerbalFeedback(null);
    onSpeakReadback(
      localizedReadback.text,
      () => {
        if (parsed.bloodGroupCode !== null && sttSupported) {
          onStartConfirmListening((decision, raw) => {
            if (decision === 'CONFIRM') {
              onConfirmBroadcast();
            } else if (decision === 'REJECT') {
              setShowEditor(true);
              setVerbalFeedback(`Heard "${raw}" — adjust details below or re-speak.`);
            } else {
              setVerbalFeedback(
                `Heard "${raw}" — tap Confirm & Broadcast Now or say Yes, Haan, or Sari clearly.`,
              );
            }
          });
        }
      },
      localizedReadback.ttsLang,
      script.spokenText,
    );
  };

  useEffect(() => {
    if (didAutoSpeakRef.current) {
      return;
    }
    didAutoSpeakRef.current = true;
    triggerReadbackAndListen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectBloodGroup = (code: BloodGroupCode) => {
    const filteredWarnings = parsed.warnings.filter(
      (w) => !/Blood group/i.test(w) && !/No recognizable/i.test(w),
    );
    onUpdateParsed({
      ...parsed,
      bloodGroupCode: code,
      confidence: Math.max(parsed.confidence, 0.92),
      needsClarification: false,
      warnings: filteredWarnings,
    });
  };

  const handleSelectComponent = (code: ComponentCode) => {
    const filteredWarnings = parsed.warnings.filter((w) => !/Component not specified/i.test(w));
    onUpdateParsed({
      ...parsed,
      componentCode: code,
      componentWasDefaulted: false,
      warnings: filteredWarnings,
    });
  };

  const handleAdjustUnits = (nextUnits: number) => {
    const clamped = Math.max(1, Math.min(10, nextUnits));
    onUpdateParsed({
      ...parsed,
      units: clamped,
    });
  };

  const canBroadcast = parsed.bloodGroupCode !== null;
  const nbtcBaselineInr = NBTC_BASELINE_CAP_INR[parsed.componentCode];
  const radiusLabel =
    searchLocation.mode === 'GPS_RADIUS'
      ? `Dispatch radius: ${searchLocation.radius_km} km around ${
          parsed.locationHint ?? searchLocation.label ?? 'Central Bengaluru'
        }`
      : 'Dispatch scope: Bengaluru Urban (District 572)';

  return (
    <div className="flex-1 flex flex-col justify-between">
      <div className="px-4 py-4 flex flex-col gap-4">
        {/* Soft Rose Critical Verification Banner */}
        <article className="bg-urgent-tint rounded-2xl border border-urgent-border p-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-surface-card border border-urgent-border flex items-center justify-center shrink-0">
              <AudioWaveform
                className={`h-5 w-5 text-primary ${isSpeaking ? 'animate-pulse' : ''}`}
                aria-hidden="true"
              />
            </div>
            <div className="space-y-1 min-w-0">
              <p className="font-body text-body-md text-on-urgent-tint">
                Critical Verification Active —{' '}
                {ttsEngine === 'piper' ? 'Piper Neural' : 'Browser'} Read-Back: &apos;
                {script.displayPhonetic} · {parsed.units}{' '}
                {parsed.units === 1 ? 'Unit' : 'Units'}{' '}
                {shortComponentLabel(parsed.componentCode)}&apos;
              </p>
              <p className="text-xs font-medium text-verified-text">
                Say Yes, Haan, or Sari to confirm · Heard: &ldquo;{parsed.rawTranscript}&rdquo;
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={triggerReadbackAndListen}
            aria-label="Replay safety read-back"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-card border border-urgent-border text-primary hover:bg-white transition-colors duration-state-change"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </article>

        {localizedReadback.isNativeScript && (
          <p className="rounded-xl bg-surface-card border border-border-subtle px-3.5 py-2.5 text-xs text-text-secondary leading-relaxed">
            {localizedReadback.text}
          </p>
        )}

        {/* Crisp White Parsed Summary Card */}
        <article
          aria-label="Parsed blood dispatch parameters"
          className="bg-surface-card rounded-2xl border border-border-subtle p-5 shadow-breeze-card flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center justify-center px-4 py-2 rounded-2xl bg-urgent-tint border border-urgent-border">
              <span
                data-testid="verify-blood-group"
                className={`font-display text-display-lg tabular-nums ${
                  parsed.bloodGroupCode ? 'text-on-urgent-tint' : 'text-calling-text'
                }`}
              >
                {parsed.bloodGroupCode
                  ? BLOOD_GROUP_LABELS[parsed.bloodGroupCode]
                  : 'Group Required'}
              </span>
            </span>

            <span
              role="status"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border ${
                parsed.bloodGroupCode
                  ? 'bg-verified-surface text-on-verified-surface border-verified-border'
                  : 'bg-calling-surface text-on-calling-surface border-calling-border'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  parsed.bloodGroupCode ? 'bg-verified' : 'bg-calling animate-pulse'
                }`}
                aria-hidden="true"
              />
              <span className="font-label text-label-sm">
                {parsed.bloodGroupCode ? 'VOICE PARSED' : 'CLARIFY GROUP'}
              </span>
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-headline-md text-text-primary">
              {parsed.units} {parsed.units === 1 ? 'Unit' : 'Units'} ·{' '}
              {COMPONENT_LABELS[parsed.componentCode]}
            </h2>
            <p
              data-testid="verify-phonetic"
              className="font-body text-body-sm font-medium text-primary"
            >
              {script.displayPhonetic}
            </p>
            <p className="font-body text-body-sm text-text-secondary tabular-nums">
              {radiusLabel}
            </p>
          </div>

          <div className="h-px bg-border-subtle" />

          {/* Structured Metadata Chips */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-muted text-text-secondary border border-border-subtle font-label text-label-md">
              ABO Exact Match · UHI {parsed.componentCode}
            </span>

            {isPlateletComponent(parsed.componentCode) ? (
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-calling-surface text-on-calling-surface border border-calling-border font-label text-label-md">
                &lt;48h Short-Expiry Priority
              </span>
            ) : (
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-muted text-text-secondary border border-border-subtle font-label text-label-md">
                {parsed.urgency.replace('_', ' ')}
              </span>
            )}

            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-verified-surface text-on-verified-surface border border-verified-border font-label text-label-md tabular-nums">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>NBTC Cap ₹{nbtcBaselineInr.toLocaleString('en-IN')}/unit</span>
            </span>
          </div>
        </article>

        {parsed.warnings.length > 0 && (
          <div
            role="status"
            className="rounded-xl border border-calling-border bg-calling-surface px-3.5 py-2.5 space-y-1"
          >
            {parsed.warnings.map((warning, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-on-calling-surface">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{warning}</span>
              </div>
            ))}
          </div>
        )}

        {isListening && (
          <div className="rounded-xl border border-verified-border bg-verified-surface px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-on-verified-surface">
            <span className="inline-flex items-center gap-2 font-medium">
              <Mic className="h-4 w-4 animate-pulse" aria-hidden="true" />
              Listening for &ldquo;Yes / Haan / Sari&rdquo;...
            </span>
            {interimTranscript && <span className="truncate font-mono">{interimTranscript}</span>}
          </div>
        )}

        {verbalFeedback && (
          <p className="rounded-xl border border-calling-border bg-calling-surface px-3.5 py-2.5 text-xs text-on-calling-surface">
            {verbalFeedback}
          </p>
        )}

        {/* Collapsible Quick Edit Override */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowEditor((prev) => !prev)}
            className="w-full min-h-[42px] inline-flex items-center justify-between rounded-xl border border-border-subtle bg-surface-card hover:bg-surface-muted px-3.5 font-label text-label-md text-text-primary transition-colors duration-state-change"
          >
            <span>Edit details</span>
            {showEditor ? (
              <ChevronUp className="h-4 w-4 text-text-muted" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-text-muted" aria-hidden="true" />
            )}
          </button>

          {showEditor && (
            <div className="rounded-2xl border border-border-subtle bg-surface-card p-3.5 space-y-3.5 shadow-breeze-card">
              <div className="space-y-1.5">
                <span className="block font-label text-label-md text-text-secondary">
                  Blood Group (+Ve / -Ve)
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {SELECTABLE_BLOOD_GROUPS.map((code) => {
                    const selected = parsed.bloodGroupCode === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => handleSelectBloodGroup(code)}
                        className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold tabular-nums transition-colors duration-state-change ${
                          selected
                            ? 'bg-dark-action text-on-dark-action'
                            : 'bg-surface text-text-primary border border-border-subtle hover:bg-surface-muted'
                        }`}
                      >
                        {BLOOD_GROUP_LABELS[code]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block font-label text-label-md text-text-secondary">
                  Component (ABDM UHI Code)
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {ALL_COMPONENT_CODES.map((code) => {
                    const selected = parsed.componentCode === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => handleSelectComponent(code)}
                        className={`min-h-[38px] rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors duration-state-change ${
                          selected
                            ? 'bg-dark-action text-on-dark-action'
                            : 'bg-surface text-text-primary border border-border-subtle hover:bg-surface-muted'
                        }`}
                      >
                        <span className="font-mono text-[11px] opacity-75 mr-1">{code}</span>
                        {COMPONENT_LABELS[code]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="font-label text-label-md text-text-secondary">
                  Units Needed (1–10)
                </span>
                <div className="inline-flex items-center gap-2 tabular-nums">
                  <button
                    type="button"
                    onClick={() => handleAdjustUnits(parsed.units - 1)}
                    className="h-9 w-9 rounded-lg border border-border-subtle bg-surface text-sm font-bold text-text-primary hover:bg-surface-muted"
                    aria-label="Decrease units"
                  >
                    -
                  </button>
                  <span className="w-7 text-center text-sm font-bold font-mono text-text-primary">
                    {parsed.units}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleAdjustUnits(parsed.units + 1)}
                    className="h-9 w-9 rounded-lg border border-border-subtle bg-surface text-sm font-bold text-text-primary hover:bg-surface-muted"
                    aria-label="Increase units"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sticky Bottom Action Bar */}
      <footer className="sticky bottom-0 z-20 bg-surface-card border-t border-border-subtle px-4 py-4 flex flex-col gap-2">
        <button
          type="button"
          data-testid="confirm-broadcast-btn"
          disabled={!canBroadcast}
          onClick={onConfirmBroadcast}
          className="w-full min-h-[52px] inline-flex items-center justify-center rounded-xl bg-primary hover:bg-primary-hover disabled:bg-surface-muted disabled:text-text-muted px-5 font-label text-label-lg text-on-primary transition-colors duration-state-change active:scale-[0.99]"
        >
          Confirm &amp; Broadcast Now
        </button>

        {!canBroadcast && (
          <p className="text-center text-xs text-calling-text">
            Select patient blood group (+Ve / -Ve) above to continue.
          </p>
        )}

        <button
          type="button"
          onClick={onBack}
          className="w-full min-h-[50px] inline-flex items-center justify-center rounded-xl border border-border-subtle bg-surface-card hover:bg-surface-muted px-5 font-label text-label-lg text-text-primary transition-colors duration-state-change active:scale-[0.99]"
        >
          Re-speak Request
        </button>
      </footer>
    </div>
  );
}
