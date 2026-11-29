import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  ExternalLink,
  FileText,
  Navigation,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import {
  BLOOD_GROUP_LABELS,
  COMPONENT_LABELS,
  type SoftHoldToken,
} from '../types/uhi';

interface PickupTokenStepProps {
  token: SoftHoldToken;
  onStartNewRequest: () => void;
}

function formatMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PickupTokenStep({ token, onStartNewRequest }: PickupTokenStepProps) {
  const [remainingSec, setRemainingSec] = useState<number>(() => {
    const diffMs = Date.parse(token.expiresAtIso) - Date.now();
    return Math.max(0, Math.round(diffMs / 1000));
  });

  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const interval = setInterval(() => {
      const diffMs = Date.parse(token.expiresAtIso) - Date.now();
      setRemainingSec(Math.max(0, Math.round(diffMs / 1000)));
    }, 1000);
    return () => clearInterval(interval);
  }, [token.expiresAtIso]);

  const toggleItem = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${token.bankGps.lat},${token.bankGps.lng}`;

  return (
    <div className="flex-1 px-4 py-4 space-y-4">
      <section
        aria-label="Locked 20-minute soft-hold pickup token"
        className="rounded-2xl border border-emerald-500/50 bg-slate-900 divide-y divide-slate-800"
      >
        <div className="p-4 bg-emerald-950/50 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
              <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>20-Minute Soft Hold Active</span>
            </div>
            <p
              data-testid="soft-hold-token-id"
              className="text-2xl font-extrabold font-mono tracking-tight text-slate-50 tabular-nums"
            >
              {token.tokenId}
            </p>
          </div>

          <div className="rounded-xl bg-slate-950 border border-emerald-500/40 px-3 py-2 text-right tabular-nums">
            <div className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hold Timer</span>
            </div>
            <p
              data-testid="soft-hold-countdown"
              className="text-lg font-extrabold font-mono text-emerald-200"
            >
              {formatMmSs(remainingSec)}
            </p>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="rounded-xl bg-red-600 px-3 py-1 text-base font-extrabold text-white tabular-nums">
              {BLOOD_GROUP_LABELS[token.bloodGroupCode]}
            </span>
            <span className="rounded-xl bg-slate-800 px-2.5 py-1 text-sm font-bold text-slate-100 tabular-nums">
              {token.unitsHeld} {token.unitsHeld === 1 ? 'Unit' : 'Units'}
            </span>
            <span className="text-sm font-semibold text-slate-200">
              {COMPONENT_LABELS[token.componentCode]}
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="text-base font-bold text-slate-50">{token.bankName}</h1>
            <p className="text-xs text-slate-300 leading-relaxed">{token.bankAddress}</p>
            <p className="text-xs font-mono text-slate-400 tabular-nums">
              HFR ID: {token.hfrId} • Phone: {token.bankPhone}
            </p>
          </div>

          <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-1 text-xs tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-300">Indicative NBTC Processing Fee</span>
              <span className="font-bold text-slate-100">
                ₹{token.estimatedTotalFeeInr.toLocaleString('en-IN')} ({token.unitsHeld} × ₹
                {token.estimatedFeeInr.toLocaleString('en-IN')})
              </span>
            </div>
            {token.freeIssueEligible && (
              <p className="text-emerald-300 font-medium">
                Free Issue Eligible for qualifying Govt / Thalassemia / BPL referrals
              </p>
            )}
            <p className="text-[11px] text-slate-400">{token.feePolicyNote}</p>
          </div>
        </div>

        <div className="px-4 py-2.5 bg-slate-950/70 text-[11px] text-amber-200">
          Simulated Layer-2 Soft-Hold Token (MVP) — in production, present this token alongside patient cross-match sample at the blood issue counter.
        </div>
      </section>

      <div className="grid grid-cols-1 gap-2.5">
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="open-google-maps-btn"
          className="w-full min-h-[54px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 text-sm font-bold text-white transition-colors duration-150"
        >
          <Navigation className="h-4 w-4" aria-hidden="true" />
          <span>Open in Google Maps</span>
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>

        <a
          href={`tel:${token.bankPhone}`}
          data-testid="call-counter-btn"
          className="w-full min-h-[54px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 hover:bg-red-500 px-4 text-sm font-bold text-white transition-colors duration-150"
        >
          <Phone className="h-4 w-4" aria-hidden="true" />
          <span>Call Blood Bank Counter ({token.bankPhone})</span>
        </a>
      </div>

      <section
        aria-label="Clinical Handoff Checklist"
        data-testid="clinical-handoff-checklist"
        className="rounded-2xl border border-slate-800 bg-slate-900 divide-y divide-slate-800"
      >
        <div className="p-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-100">
              Mandatory Clinical Handoff Checklist
            </h2>
          </div>
          <span className="text-xs text-slate-400 tabular-nums">
            {token.checklist.length} items
          </span>
        </div>

        <div className="divide-y divide-slate-800">
          {token.checklist.map((item) => {
            const isChecked = Boolean(checkedIds[item.id]);
            const isSdpAdvisory = Boolean(item.conditionalAdvisory);

            if (isSdpAdvisory && !token.showSdpReplacementAdvisory) {
              return null;
            }

            return (
              <button
                key={item.id}
                type="button"
                role="checkbox"
                aria-checked={isChecked}
                data-testid={`checklist-item-${item.id}`}
                onClick={() => toggleItem(item.id)}
                className={`w-full p-3.5 text-left flex items-start gap-3 transition-colors duration-150 ${
                  isSdpAdvisory
                    ? 'bg-amber-950/50 hover:bg-amber-950/70'
                    : 'hover:bg-slate-800/60'
                }`}
              >
                <span
                  className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    isChecked
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : isSdpAdvisory
                        ? 'border-amber-400/60 bg-slate-950'
                        : 'border-slate-600 bg-slate-950'
                  }`}
                >
                  {isChecked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                </span>

                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {isSdpAdvisory ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                        <AlertTriangle className="h-3 w-3 text-amber-400" aria-hidden="true" />
                        SDP APHERESIS ADVISORY
                      </span>
                    ) : (
                      <span className="rounded-full bg-red-950 border border-red-500/30 px-2 py-0.5 text-[10px] font-bold text-red-200">
                        MANDATORY FOR PICKUP
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-xs leading-relaxed ${
                      isChecked
                        ? 'line-through text-slate-400'
                        : isSdpAdvisory
                          ? 'text-amber-100 font-medium'
                          : 'text-slate-200'
                    }`}
                  >
                    {item.label}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <button
        type="button"
        onClick={onStartNewRequest}
        className="w-full min-h-[48px] rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 px-4 text-sm font-semibold text-slate-200 transition-colors duration-150"
      >
        Start Another Emergency Request
      </button>
    </div>
  );
}
