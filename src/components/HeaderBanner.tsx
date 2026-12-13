import { ArrowLeft, Droplets, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { TtsEngineKind } from '../hooks/useVoiceDispatch';

export type DispatchStepNumber = 1 | 2 | 3 | 4;

interface HeaderBannerProps {
  currentStep: DispatchStepNumber;
  ttsEngine: TtsEngineKind;
  ttsMuted: boolean;
  sarvamLive: boolean;
  bolnaLive: boolean;
  onToggleMute: () => void;
  onReset: () => void;
}

const ALL_STEPS: readonly DispatchStepNumber[] = [1, 2, 3, 4];

const STEP_CAPTIONS: Record<DispatchStepNumber, string> = {
  1: 'STEP 1 OF 4 · VOICE INTAKE',
  2: 'STEP 2 OF 4 · SAFETY READ-BACK',
  3: 'STEP 3 OF 4 · COUNTER BROADCAST',
  4: 'STEP 4 OF 4 · LOCKED PICKUP PASS',
};

export function HeaderBanner({
  currentStep,
  ttsEngine,
  ttsMuted,
  sarvamLive,
  bolnaLive,
  onToggleMute,
  onReset,
}: HeaderBannerProps) {
  return (
    <header className="sticky top-0 z-20 bg-surface border-b border-border-subtle">
      <div className="px-4 py-3 flex items-center justify-between gap-2">
        {currentStep === 1 && (
          <>
            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-urgent-tint border border-urgent-border text-primary">
                <Droplets className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="font-headline text-title-lg text-text-primary">RaktPing</span>
            </div>

            <div className="flex items-center gap-1.5 min-w-0">
              <span
                data-testid="simulated-uhi-badge"
                role="status"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border font-label text-[10px] font-semibold whitespace-nowrap ${
                  sarvamLive
                    ? 'bg-verified-surface text-on-verified-surface border-verified-border'
                    : 'bg-surface-muted text-on-surface-muted border-border-subtle'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    sarvamLive ? 'bg-verified' : 'bg-text-muted'
                  }`}
                  aria-hidden="true"
                />
                <span>{sarvamLive ? 'Sarvam Saaras v4' : 'Browser STT'}</span>
              </span>

              <span
                data-testid="tts-engine-badge"
                role="status"
                className={`inline-flex items-center px-2 py-1 rounded-full border font-label text-[10px] font-semibold whitespace-nowrap ${
                  ttsEngine === 'piper'
                    ? 'bg-verified-surface text-on-verified-surface border-verified-border'
                    : 'bg-surface-muted text-on-surface-muted border-border-subtle'
                }`}
              >
                {ttsEngine === 'piper' ? 'Piper ONNX' : 'Browser TTS'}
              </span>

              <button
                type="button"
                onClick={onToggleMute}
                aria-label={ttsMuted ? 'Unmute voice read-back' : 'Mute voice read-back'}
                title={ttsMuted ? 'Unmute voice read-back' : 'Mute voice read-back'}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-surface-card text-text-primary hover:bg-surface-muted transition-colors duration-state-change"
              >
                {ttsMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-calling-text" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-text-primary" aria-hidden="true" />
                )}
              </button>
            </div>
          </>
        )}

        {currentStep === 2 && (
          <>
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onReset}
                aria-label="Back to voice intake"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-card border border-border-subtle text-text-primary hover:bg-surface-muted transition-colors duration-state-change"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="flex flex-col min-w-0">
                <span
                  data-testid="step-caption"
                  className="font-label text-label-sm uppercase text-primary-hover truncate"
                >
                  {STEP_CAPTIONS[2]}
                </span>
                <span className="font-headline text-title-lg text-text-primary truncate">
                  Phonetic Verification
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                data-testid="tts-engine-badge"
                className={`inline-flex items-center px-2 py-1 rounded-full border font-label text-[10px] font-semibold whitespace-nowrap ${
                  ttsEngine === 'piper'
                    ? 'bg-verified-surface text-on-verified-surface border-verified-border'
                    : 'bg-surface-muted text-on-surface-muted border-border-subtle'
                }`}
              >
                {ttsEngine === 'piper' ? 'Piper ONNX' : 'Browser TTS'}
              </span>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={ttsMuted ? 'Unmute voice read-back' : 'Mute voice read-back'}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-surface-card text-text-primary hover:bg-surface-muted transition-colors duration-state-change"
              >
                {ttsMuted ? (
                  <VolumeX className="h-4 w-4 text-calling-text" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4 text-text-primary" aria-hidden="true" />
                )}
              </button>
            </div>
          </>
        )}

        {currentStep === 3 && (
          <>
            <div className="flex flex-col min-w-0">
              <span
                data-testid="step-caption"
                className="font-label text-label-sm uppercase text-primary-hover truncate"
              >
                {STEP_CAPTIONS[3]}
              </span>
              <span className="font-headline text-title-lg text-text-primary truncate">
                Bengaluru Blood Banks
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                data-testid="simulated-uhi-badge"
                role="status"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-calling-surface text-on-calling-surface border border-calling-border font-label text-[10px] font-semibold whitespace-nowrap"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-calling animate-pulse" aria-hidden="true" />
                <span>{bolnaLive ? 'Bolna AI Live' : 'Sim Broadcast'}</span>
              </span>

              <button
                type="button"
                onClick={onToggleMute}
                aria-label={ttsMuted ? 'Unmute voice read-back' : 'Mute voice read-back'}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-surface-card text-text-primary hover:bg-surface-muted transition-colors duration-state-change"
              >
                {ttsMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-calling-text" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-text-primary" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={onReset}
                aria-label="Start over"
                title="Start over"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-surface-card text-text-primary hover:bg-surface-muted transition-colors duration-state-change"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </>
        )}

        {currentStep === 4 && (
          <>
            <div className="flex flex-col min-w-0">
              <span
                data-testid="step-caption"
                className="font-label text-label-sm uppercase text-primary-hover truncate"
              >
                {STEP_CAPTIONS[4]}
              </span>
              <span className="font-headline text-title-lg text-text-primary truncate">
                Dispatch Confirmed
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                data-testid="simulated-uhi-badge"
                role="status"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-verified-surface text-on-verified-surface border border-verified-border font-label text-[10px] font-semibold whitespace-nowrap"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-verified" aria-hidden="true" />
                <span>{bolnaLive ? 'HOLD VERIFIED' : 'SIMULATED HOLD'}</span>
              </span>

              <button
                type="button"
                onClick={onReset}
                aria-label="Start over"
                title="Start over"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-surface-card text-text-primary hover:bg-surface-muted transition-colors duration-state-change"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Slim 4-step progress strip */}
      <div
        role="progressbar"
        aria-valuenow={currentStep}
        aria-valuemin={1}
        aria-valuemax={4}
        aria-label={STEP_CAPTIONS[currentStep]}
        className="px-4 pb-2 grid grid-cols-4 gap-1.5"
      >
        {ALL_STEPS.map((step) => {
          const isActive = step === currentStep;
          const isCompleted = step < currentStep;
          return (
            <div
              key={step}
              className={`h-[3px] rounded-full transition-colors duration-state-change ${
                isActive ? 'bg-primary' : isCompleted ? 'bg-verified' : 'bg-border-subtle'
              }`}
            />
          );
        })}
      </div>
    </header>
  );
}
