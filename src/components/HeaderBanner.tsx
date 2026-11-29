import { Droplets, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { TtsEngineKind } from '../hooks/useVoiceDispatch';

export type DispatchStepNumber = 1 | 2 | 3 | 4 | 5;

interface HeaderBannerProps {
  currentStep: DispatchStepNumber;
  ttsEngine: TtsEngineKind;
  ttsMuted: boolean;
  onToggleMute: () => void;
  onReset: () => void;
}

const STEP_CAPTIONS: Record<DispatchStepNumber, string> = {
  1: 'Step 1 of 5 · Speak Request',
  2: 'Step 2 of 5 · Verify Safety',
  3: 'Step 3 of 5 · Live Discovery',
  4: 'Step 4 of 5 · Counter Broadcast',
  5: 'Step 5 of 5 · Pickup Pass',
};

const ALL_STEPS: readonly DispatchStepNumber[] = [1, 2, 3, 4, 5];

export function HeaderBanner({
  currentStep,
  ttsEngine,
  ttsMuted,
  onToggleMute,
  onReset,
}: HeaderBannerProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-[#E5E7EB] bg-[#F7F6F2]/95 backdrop-blur-sm">
      <div className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#DC2626] text-white">
            <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="text-[16px] font-bold tracking-tight text-[#111827] shrink-0">
            RaktPing
          </span>
          <span
            data-testid="simulated-uhi-badge"
            className="inline-flex shrink-0 items-center rounded-full border border-[#E5E7EB] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#4B5563] whitespace-nowrap"
          >
            Simulated UHI
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span
            data-testid="tts-engine-badge"
            className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap ${
              ttsEngine === 'piper'
                ? 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]'
                : 'bg-white text-[#4B5563] border border-[#E5E7EB]'
            }`}
          >
            {ttsEngine === 'piper' ? 'Piper Neural' : 'Browser'}
          </span>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={ttsMuted ? 'Unmute voice read-back' : 'Mute voice read-back'}
            title={ttsMuted ? 'Unmute voice read-back' : 'Mute voice read-back'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#111827] hover:bg-neutral-100 transition-colors duration-150"
          >
            {ttsMuted ? (
              <VolumeX className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-[#111827]" aria-hidden="true" />
            )}
          </button>

          {currentStep > 1 && (
            <button
              type="button"
              onClick={onReset}
              aria-label="Start over"
              title="Start over"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#111827] hover:bg-neutral-100 transition-colors duration-150"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="px-4 pb-2.5 space-y-1.5">
        <div
          role="progressbar"
          aria-valuenow={currentStep}
          aria-valuemin={1}
          aria-valuemax={5}
          aria-label={STEP_CAPTIONS[currentStep]}
          className="grid grid-cols-5 gap-1.5"
        >
          {ALL_STEPS.map((step) => {
            const isActive = step === currentStep;
            const isCompleted = step < currentStep;
            return (
              <div
                key={step}
                className={`h-1 rounded-full transition-colors duration-150 ${
                  isActive
                    ? 'bg-[#DC2626]'
                    : isCompleted
                      ? 'bg-[#047857]'
                      : 'bg-[#E5E7EB]'
                }`}
              />
            );
          })}
        </div>
        <p
          data-testid="step-caption"
          className="text-xs font-medium text-[#4B5563] tabular-nums"
        >
          {STEP_CAPTIONS[currentStep]}
        </p>
      </div>
    </header>
  );
}
