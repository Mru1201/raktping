import { CheckCircle2, Droplets, ShieldAlert } from 'lucide-react';

export function App() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-50 flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900/80 p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3.5 py-1.5 text-xs sm:text-sm font-medium text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>Simulated Dispatch Engine (MockUHIAdapter) — ABDM UHI v1 MVP</span>
        </div>

        <header className="space-y-2">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-red-600/20 border border-red-500/40 text-red-400">
              <Droplets className="h-6 w-6" aria-hidden="true" />
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-50">
              RaktPing
            </h1>
          </div>
          <p className="text-sm sm:text-base text-slate-300">
            60-second, voice-first emergency blood dispatch for Bengaluru.
          </p>
        </header>

        <section
          aria-label="Boot status"
          className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-950/40 px-4 py-3"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
            <span className="text-sm font-semibold text-emerald-200">
              Zero-Key Container Ready
            </span>
          </div>
          <span className="text-xs font-mono uppercase tracking-wider text-emerald-400">
            ONLINE
          </span>
        </section>
      </div>
    </main>
  );
}

export default App;
