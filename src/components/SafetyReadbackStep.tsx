import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Mic,
  Radio,
  SlidersHorizontal,
  Volume2,
} from 'lucide-react';
import {
  buildSafetyReadbackScript,
  type VerbalConfirmationResult,
} from '../engine/phonetic';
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
  isListening: boolean;
  isSpeaking: boolean;
  interimTranscript: string;
  sttSupported: boolean;
  onUpdateParsed: (updated: ParsedVoiceRequest) => void;
  onSpeakReadback: (text: string, onEnd?: () => void) => void;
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

export function SafetyReadbackStep({
  parsed,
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

  const triggerReadbackAndListen = () => {
    setVerbalFeedback(null);
    onSpeakReadback(script.spokenText, () => {
      if (parsed.bloodGroupCode !== null && sttSupported) {
        onStartConfirmListening((decision, raw) => {
          if (decision === 'CONFIRM') {
            onConfirmBroadcast();
          } else if (decision === 'REJECT') {
            setShowEditor(true);
            setVerbalFeedback(`Heard "${raw}" — adjust fields below or tap Back to re-record.`);
          } else {
            setVerbalFeedback(
              `Heard "${raw}" (ambiguous) — please tap Confirm & Broadcast or say Yes / Haan / Sari clearly.`,
            );
          }
        });
      }
    });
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
    <div className="flex-1 px-4 py-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-base font-bold text-slate-100">
          Phonetic Safety Verification
        </h1>
        <button
          type="button"
          onClick={triggerReadbackAndListen}
          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors duration-150"
        >
          <Volume2 className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
          <span>{isSpeaking ? 'Speaking...' : 'Replay Read-Back'}</span>
        </button>
      </div>

      <section
        aria-label="Parsed blood dispatch parameters"
        className="rounded-2xl border border-slate-800 bg-slate-900 divide-y divide-slate-800"
      >
        <div className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`inline-flex items-center rounded-xl px-3 py-1 text-xl font-extrabold tabular-nums ${
                    parsed.bloodGroupCode
                      ? 'bg-red-600 text-white'
                      : 'bg-amber-950 text-amber-200 border border-amber-500/40'
                  }`}
                >
                  {parsed.bloodGroupCode
                    ? BLOOD_GROUP_LABELS[parsed.bloodGroupCode]
                    : 'Group Required'}
                </span>
                <span className="rounded-xl bg-slate-800 px-2.5 py-1 text-sm font-bold text-slate-100 tabular-nums">
                  {parsed.units} {parsed.units === 1 ? 'Unit' : 'Units'}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    parsed.urgency === 'CRITICAL_NOW'
                      ? 'bg-rose-950 text-rose-200 border border-rose-500/40'
                      : parsed.urgency === 'URGENT_2H'
                        ? 'bg-amber-950 text-amber-200 border border-amber-500/40'
                        : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {parsed.urgency.replace('_', ' ')}
                </span>
              </div>

              <p className="text-base font-bold text-slate-50 pt-1">
                {script.displayPhonetic}
              </p>
              <p className="text-sm font-medium text-slate-200">
                {COMPONENT_LABELS[parsed.componentCode]}
                {parsed.componentWasDefaulted ? ' (Defaulted — verify below)' : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1 text-xs font-mono tabular-nums text-slate-300">
            <span className="rounded-lg bg-slate-950 border border-slate-800 px-2 py-1">
              UHI item.code: {parsed.bloodGroupCode ?? 'NULL'}
            </span>
            <span className="rounded-lg bg-slate-950 border border-slate-800 px-2 py-1">
              category.code: {parsed.componentCode}
            </span>
            <span className="rounded-lg bg-slate-950 border border-slate-800 px-2 py-1">
              lang: {parsed.detectedLanguage}
            </span>
            {parsed.locationHint && (
              <span className="rounded-lg bg-slate-950 border border-slate-800 px-2 py-1">
                area: {parsed.locationHint}
              </span>
            )}
          </div>
        </div>

        <div className="px-4 py-3 bg-slate-950/60 space-y-1.5">
          <p className="text-xs text-slate-300">
            Heard: <span className="text-slate-100">&ldquo;{parsed.rawTranscript}&rdquo;</span>
          </p>
          <p className="text-xs font-medium text-emerald-300">{script.confirmPrompt}</p>
        </div>
      </section>

      {parsed.warnings.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/40 bg-amber-950/60 px-3.5 py-3 space-y-1.5"
        >
          {parsed.warnings.map((warning, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" aria-hidden="true" />
              <span>{warning}</span>
            </div>
          ))}
        </div>
      )}

      {isListening && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-emerald-200">
          <span className="inline-flex items-center gap-2 font-semibold">
            <Mic className="h-4 w-4 text-emerald-400 animate-pulse" aria-hidden="true" />
            Listening for &ldquo;Yes / Haan / Sari&rdquo; or &ldquo;No&rdquo;...
          </span>
          {interimTranscript && <span className="truncate">{interimTranscript}</span>}
        </div>
      )}

      {verbalFeedback && (
        <p className="rounded-xl border border-amber-500/40 bg-amber-950/60 px-3.5 py-2.5 text-xs text-amber-200">
          {verbalFeedback}
        </p>
      )}

      <div className="space-y-2">
        <button
          type="button"
          onClick={() => setShowEditor((prev) => !prev)}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 px-3.5 text-xs font-semibold text-slate-200 transition-colors duration-150"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
          <span>{showEditor ? 'Hide Quick Override Pills' : 'Edit Group / Component / Units'}</span>
        </button>

        {showEditor && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-3.5 space-y-3.5">
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-200">
                1-Tap Blood Group (+Ve / -Ve)
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {SELECTABLE_BLOOD_GROUPS.map((code) => {
                  const selected = parsed.bloodGroupCode === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleSelectBloodGroup(code)}
                      className={`min-h-[40px] rounded-lg px-2 text-xs font-bold tabular-nums transition-colors duration-150 ${
                        selected
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-950 text-slate-200 border border-slate-800 hover:bg-slate-800'
                      }`}
                    >
                      {BLOOD_GROUP_LABELS[code]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-200">
                Component (ABDM UHI Numeric Code)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {ALL_COMPONENT_CODES.map((code) => {
                  const selected = parsed.componentCode === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleSelectComponent(code)}
                      className={`min-h-[40px] rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition-colors duration-150 ${
                        selected
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-950 text-slate-200 border border-slate-800 hover:bg-slate-800'
                      }`}
                    >
                      <span className="font-mono mr-1">[{code}]</span>
                      {COMPONENT_LABELS[code]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs font-semibold text-slate-200">Units Needed (1–10)</span>
              <div className="inline-flex items-center gap-2 tabular-nums">
                <button
                  type="button"
                  onClick={() => handleAdjustUnits(parsed.units - 1)}
                  className="h-10 w-10 rounded-lg border border-slate-700 bg-slate-950 text-base font-bold text-slate-100 hover:bg-slate-800"
                  aria-label="Decrease units"
                >
                  -
                </button>
                <span className="w-8 text-center text-sm font-bold text-slate-50">
                  {parsed.units}
                </span>
                <button
                  type="button"
                  onClick={() => handleAdjustUnits(parsed.units + 1)}
                  className="h-10 w-10 rounded-lg border border-slate-700 bg-slate-950 text-base font-bold text-slate-100 hover:bg-slate-800"
                  aria-label="Increase units"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="pt-2 space-y-2.5">
        <button
          type="button"
          data-testid="confirm-broadcast-btn"
          disabled={!canBroadcast}
          onClick={onConfirmBroadcast}
          className="w-full min-h-[56px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:bg-slate-800 disabled:text-slate-500 px-4 text-base font-bold text-white transition-colors duration-150"
        >
          <Radio className="h-5 w-5" aria-hidden="true" />
          <span>Confirm &amp; Broadcast (60s)</span>
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        </button>

        {!canBroadcast && (
          <p className="text-center text-xs text-amber-300">
            Select patient blood group (+Ve / -Ve) above to unlock emergency broadcast.
          </p>
        )}

        <button
          type="button"
          onClick={onBack}
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 px-4 text-sm font-semibold text-slate-200 transition-colors duration-150"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back / Re-record</span>
        </button>
      </div>
    </div>
  );
}
