import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Mic,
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
  type BloodGroupCode,
  type ComponentCode,
  type ParsedVoiceRequest,
} from '../types/uhi';

interface SafetyReadbackStepProps {
  parsed: ParsedVoiceRequest;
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

const URGENCY_LABELS: Record<ParsedVoiceRequest['urgency'], string> = {
  CRITICAL_NOW: 'Critical Immediate',
  URGENT_2H: 'Urgent (Within 2h)',
  STANDARD: 'Standard Request',
};

export function SafetyReadbackStep({
  parsed,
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
              setVerbalFeedback(`Heard "${raw}" — adjust details below or re-record.`);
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

  return (
    <div className="flex-1 px-4 py-5 space-y-4">
      <div className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-[#111827]">
          Verify Safety Read-Back
        </h1>
        <p className="text-xs text-[#6B7280]">
          Heard: &ldquo;{parsed.rawTranscript}&rdquo;
        </p>
      </div>

      {/* Main Clinical Confirmation Card */}
      <section
        aria-label="Parsed blood dispatch parameters"
        className="rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_1px_3px_rgba(17,24,39,0.04)] divide-y divide-[#E5E7EB]"
      >
        <div className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span
                  data-testid="verify-blood-group"
                  className={`text-3xl font-bold tracking-tight tabular-nums ${
                    parsed.bloodGroupCode ? 'text-[#111827]' : 'text-[#B45309]'
                  }`}
                >
                  {parsed.bloodGroupCode
                    ? BLOOD_GROUP_LABELS[parsed.bloodGroupCode]
                    : 'Group Required'}
                </span>
                <span className="rounded-md bg-[#F7F6F2] border border-[#E5E7EB] px-2 py-0.5 text-xs font-semibold text-[#111827] tabular-nums">
                  {parsed.units} {parsed.units === 1 ? 'Unit' : 'Units'}
                </span>
              </div>

              <p
                data-testid="verify-phonetic"
                className="text-sm font-semibold text-[#DC2626]"
              >
                {script.displayPhonetic}
              </p>
            </div>

            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                parsed.urgency === 'CRITICAL_NOW'
                  ? 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]'
                  : parsed.urgency === 'URGENT_2H'
                    ? 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]'
                    : 'bg-[#F7F6F2] text-[#4B5563] border border-[#E5E7EB]'
              }`}
            >
              {URGENCY_LABELS[parsed.urgency]}
            </span>
          </div>

          <div className="pt-1 flex items-center justify-between gap-2 text-sm">
            <span className="font-medium text-[#111827]">
              {COMPONENT_LABELS[parsed.componentCode]} ·{' '}
              <span className="font-mono text-xs text-[#6B7280]">UHI {parsed.componentCode}</span>
            </span>
            {parsed.locationHint && (
              <span className="text-xs text-[#4B5563] truncate">
                Near {parsed.locationHint}
              </span>
            )}
          </div>

          {localizedReadback.isNativeScript && (
            <p className="rounded-lg bg-[#F7F6F2] px-3 py-2 text-xs text-[#4B5563] leading-relaxed">
              {localizedReadback.text}
            </p>
          )}
        </div>

        {/* Calm Audio Bar */}
        <div className="px-4 py-3 bg-[#F7F6F2]/70 flex items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-medium text-[#111827]">
              {isSpeaking
                ? ttsEngine === 'piper'
                  ? 'Speaking via Piper Neural TTS'
                  : 'Speaking via Browser TTS'
                : ttsEngine === 'piper'
                  ? 'Piper Neural TTS'
                  : 'Browser TTS'}
            </p>
            <p className="text-[11px] text-[#047857] font-medium">
              Say Yes, Haan, or Sari
            </p>
          </div>

          <button
            type="button"
            onClick={triggerReadbackAndListen}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white hover:bg-neutral-100 px-3 text-xs font-semibold text-[#111827] transition-colors duration-150 shrink-0"
          >
            <Volume2 className="h-3.5 w-3.5 text-[#DC2626]" aria-hidden="true" />
            <span>Replay</span>
          </button>
        </div>
      </section>

      {parsed.warnings.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 space-y-1"
        >
          {parsed.warnings.map((warning, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-[#B45309]">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{warning}</span>
            </div>
          ))}
        </div>
      )}

      {isListening && (
        <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[#047857]">
          <span className="inline-flex items-center gap-2 font-medium">
            <Mic className="h-4 w-4 animate-pulse" aria-hidden="true" />
            Listening for confirmation...
          </span>
          {interimTranscript && <span className="truncate font-mono">{interimTranscript}</span>}
        </div>
      )}

      {verbalFeedback && (
        <p className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#B45309]">
          {verbalFeedback}
        </p>
      )}

      {/* Collapsible Edit Details */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => setShowEditor((prev) => !prev)}
          className="w-full min-h-[42px] inline-flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white hover:bg-neutral-50 px-3.5 text-xs font-semibold text-[#111827] transition-colors duration-150"
        >
          <span>Edit details</span>
          {showEditor ? (
            <ChevronUp className="h-4 w-4 text-[#6B7280]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#6B7280]" aria-hidden="true" />
          )}
        </button>

        {showEditor && (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 space-y-3.5">
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[#4B5563]">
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
                      className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold tabular-nums transition-colors duration-150 ${
                        selected
                          ? 'bg-[#111827] text-white'
                          : 'bg-[#F7F6F2] text-[#111827] border border-[#E5E7EB] hover:bg-neutral-200/70'
                      }`}
                    >
                      {BLOOD_GROUP_LABELS[code]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[#4B5563]">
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
                      className={`min-h-[38px] rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors duration-150 ${
                        selected
                          ? 'bg-[#111827] text-white'
                          : 'bg-[#F7F6F2] text-[#111827] border border-[#E5E7EB] hover:bg-neutral-200/70'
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
              <span className="text-xs font-semibold text-[#4B5563]">Units Needed (1–10)</span>
              <div className="inline-flex items-center gap-2 tabular-nums">
                <button
                  type="button"
                  onClick={() => handleAdjustUnits(parsed.units - 1)}
                  className="h-9 w-9 rounded-lg border border-[#E5E7EB] bg-[#F7F6F2] text-sm font-bold text-[#111827] hover:bg-neutral-200/70"
                  aria-label="Decrease units"
                >
                  -
                </button>
                <span className="w-7 text-center text-sm font-bold font-mono text-[#111827]">
                  {parsed.units}
                </span>
                <button
                  type="button"
                  onClick={() => handleAdjustUnits(parsed.units + 1)}
                  className="h-9 w-9 rounded-lg border border-[#E5E7EB] bg-[#F7F6F2] text-sm font-bold text-[#111827] hover:bg-neutral-200/70"
                  aria-label="Increase units"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Actions: ONE Crimson CTA + Secondary Outline */}
      <div className="pt-2 space-y-2.5">
        <button
          type="button"
          data-testid="confirm-broadcast-btn"
          disabled={!canBroadcast}
          onClick={onConfirmBroadcast}
          className="w-full min-h-[52px] inline-flex items-center justify-center rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-[#E5E7EB] disabled:text-[#6B7280] px-4 text-[15px] font-semibold text-white transition-colors duration-150"
        >
          Confirm &amp; Broadcast Now
        </button>

        {!canBroadcast && (
          <p className="text-center text-xs text-[#B45309]">
            Select patient blood group (+Ve / -Ve) above to continue.
          </p>
        )}

        <button
          type="button"
          onClick={onBack}
          className="w-full min-h-[46px] inline-flex items-center justify-center rounded-xl border border-[#111827] bg-white hover:bg-neutral-100 px-4 text-sm font-semibold text-[#111827] transition-colors duration-150"
        >
          Re-record
        </button>
      </div>
    </div>
  );
}
