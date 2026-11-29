import { Droplets, RotateCcw, ShieldAlert, Volume2, VolumeX } from 'lucide-react';

export type DispatchStepNumber = 1 | 2 | 3 | 4 | 5;

interface HeaderBannerProps {
  currentStep: DispatchStepNumber;
  ttsMuted: boolean;
  onToggleMute: () => void;
  onReset: () => void;
}

const STEPS: ReadonlyArray<{ step: DispatchStepNumber; label: string }> = [
  { step: 1, label: '1. Speak' },
  { step: 2, label: '2. Verify' },
  { step: 3, label: '3. UHI Stream' },
  { step: 4, label: '4. Broadcast' },
  { step: 5, label: '5. Pickup' },
];

export function HeaderBanner({
  currentStep,
  ttsMuted,
  onToggleMute,
  onReset,
}: HeaderBannerProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/95 backdrop-blur-sm">
      <div className="bg-amber-950/70 border-b border-amber-500/30 px-3.5 py-1.5 flex items-center gap-2 text-[11px] font-medium text-amber-200">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
        <span className="truncate">
          Simulated Dispatch Engine (MockUHIAdapter) • ABDM UHI v1 MVP
        </span>
      </div>

      <div className="px-4 pt-3 pb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-600/20 border border-red-500/40 text-red-400">
            <Droplets className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-slate-50">RaktPing</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-950/80 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                BLR 24x7
              </span>
            </div>
            <p className="text-xs text-slate-400 truncate">
              60-Second Emergency Blood Dispatch
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={ttsMuted ? 'Unmute voice read-back' : 'Mute voice read-back'}
            title={ttsMuted ? 'Unmute voice read-back' : 'Mute voice read-back'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-200 hover:bg-slate-800 active:bg-slate-800/80 transition-colors duration-150"
          >
            {ttsMuted ? (
              <VolumeX className="h-4 w-4 text-amber-400" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-slate-200" aria-hidden="true" />
            )}
          </button>

          {currentStep > 1 && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors duration-150"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Start Over</span>
            </button>
          )}
        </div>
      </div>

      <nav
        aria-label="Dispatch progress"
        className="px-3 pb-2.5 grid grid-cols-5 gap-1 text-[11px] tabular-nums"
      >
        {STEPS.map(({ step, label }) => {
          const isActive = step === currentStep;
          const isCompleted = step < currentStep;
          return (
            <div
              key={step}
              aria-current={isActive ? 'step' : undefined}
              className={`rounded-lg px-1.5 py-1 text-center font-medium truncate transition-colors duration-150 ${
                isActive
                  ? 'bg-red-600 text-white font-semibold'
                  : isCompleted
                    ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/30'
                    : 'bg-slate-900 text-slate-400 border border-slate-800/80'
              }`}
            >
              {label}
            </div>
          );
        })}
      </nav>
    </header>
  );
}
