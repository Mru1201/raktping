import { useEffect, useState } from 'react';
import {
  Check,
  Navigation,
  Phone,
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
    <div className="flex-1 px-4 py-5 space-y-4">
      {/* Airport Boarding-Pass Clarity Card */}
      <section
        aria-label="Locked 20-minute soft-hold pickup pass"
        className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_2px_10px_rgba(17,24,39,0.06)] divide-y divide-[#E5E7EB]"
      >
        <div className="h-1.5 w-full bg-[#047857]" aria-hidden="true" />

        <div className="p-4 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center rounded-md bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[#047857]">
              20-MIN SOFT HOLD
            </span>
            <p
              data-testid="soft-hold-token-id"
              className="text-2xl font-bold font-mono tracking-tight text-[#111827] tabular-nums"
            >
              {token.tokenId}
            </p>
          </div>

          <div className="text-right tabular-nums space-y-0.5">
            <span className="block text-[11px] font-medium text-[#6B7280]">Expires in</span>
            <p
              data-testid="soft-hold-countdown"
              className="text-2xl font-bold font-mono text-[#047857]"
            >
              {formatMmSs(remainingSec)}
            </p>
          </div>
        </div>

        {/* Blood Request Band */}
        <div className="px-4 py-3 bg-[#F7F6F2]/70 flex items-center gap-2.5 flex-wrap">
          <span className="rounded-md bg-[#DC2626] px-2.5 py-0.5 text-sm font-bold text-white tabular-nums">
            {BLOOD_GROUP_LABELS[token.bloodGroupCode]}
          </span>
          <span className="text-sm font-semibold text-[#111827] tabular-nums">
            {token.unitsHeld} {token.unitsHeld === 1 ? 'Unit' : 'Units'}
          </span>
          <span className="text-sm text-[#4B5563]">
            · {COMPONENT_LABELS[token.componentCode]}
          </span>
        </div>

        {/* Bank Address & NBTC Fee Summary */}
        <div className="p-4 space-y-2.5">
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-[#111827]">{token.bankName}</h1>
            <p className="text-xs text-[#4B5563] leading-relaxed">{token.bankAddress}</p>
            <p className="text-xs font-mono text-[#6B7280] tabular-nums">
              HFR ID: {token.hfrId}
            </p>
          </div>

          <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between gap-2 text-xs tabular-nums">
            <span className="font-semibold text-[#111827]">
              Indicative Cap: ₹{token.estimatedTotalFeeInr.toLocaleString('en-IN')}
            </span>
            {token.freeIssueEligible && (
              <span className="font-medium text-[#047857]">
                Free issue eligible
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Clean Action Hierarchy: Crimson Maps CTA + Dark-Ink Outline Call */}
      <div className="space-y-2.5">
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="open-google-maps-btn"
          className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] px-4 text-[15px] font-semibold text-white transition-colors duration-150"
        >
          <Navigation className="h-4 w-4" aria-hidden="true" />
          <span>Navigate in Google Maps</span>
        </a>

        <a
          href={`tel:${token.bankPhone}`}
          data-testid="call-counter-btn"
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#111827] bg-white hover:bg-neutral-100 px-4 text-sm font-semibold text-[#111827] transition-colors duration-150"
        >
          <Phone className="h-4 w-4" aria-hidden="true" />
          <span>Call Blood Bank ({token.bankPhone})</span>
        </a>
      </div>

      {/* Bring to Counter Checklist */}
      <section
        aria-label="Bring to Counter"
        data-testid="clinical-handoff-checklist"
        className="rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_1px_3px_rgba(17,24,39,0.04)] divide-y divide-[#E5E7EB] overflow-hidden"
      >
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#111827]">Bring to Counter</h2>
          <span className="text-xs text-[#6B7280] tabular-nums">
            {token.showSdpReplacementAdvisory ? '3 items' : '2 items'}
          </span>
        </div>

        <div className="divide-y divide-[#E5E7EB]">
          {token.checklist.map((item) => {
            const isChecked = Boolean(checkedIds[item.id]);
            const isSdpAdvisory = Boolean(item.conditionalAdvisory);

            if (isSdpAdvisory && !token.showSdpReplacementAdvisory) {
              return null;
            }

            if (isSdpAdvisory) {
              return (
                <button
                  key={item.id}
                  type="button"
                  role="checkbox"
                  aria-checked={isChecked}
                  data-testid={`checklist-item-${item.id}`}
                  onClick={() => toggleItem(item.id)}
                  className="w-full p-3.5 text-left flex items-start gap-3 bg-[#FFFBEB] border-l-4 border-[#D97706] hover:bg-amber-100/60 transition-colors duration-150"
                >
                  <span
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                      isChecked
                        ? 'bg-[#047857] border-[#047857] text-white'
                        : 'border-[#D97706] bg-white'
                    }`}
                  >
                    {isChecked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>

                  <div className="space-y-0.5 flex-1">
                    <p className="text-xs font-semibold text-[#B45309]">
                      SDP Replacement Donor Advisory
                    </p>
                    <p
                      className={`text-xs leading-relaxed ${
                        isChecked ? 'line-through text-[#6B7280]' : 'text-[#111827]'
                      }`}
                    >
                      {item.label}
                    </p>
                  </div>
                </button>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                role="checkbox"
                aria-checked={isChecked}
                data-testid={`checklist-item-${item.id}`}
                onClick={() => toggleItem(item.id)}
                className="w-full p-3.5 text-left flex items-start gap-3 hover:bg-neutral-50 transition-colors duration-150"
              >
                <span
                  className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                    isChecked
                      ? 'bg-[#047857] border-[#047857] text-white'
                      : 'border-[#D1D5DB] bg-white'
                  }`}
                >
                  {isChecked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                </span>

                <div className="space-y-0.5 flex-1">
                  <p
                    className={`text-xs font-medium leading-relaxed ${
                      isChecked ? 'line-through text-[#6B7280]' : 'text-[#111827]'
                    }`}
                  >
                    {item.label}
                  </p>
                  <p className="text-[11px] text-[#6B7280]">Required</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <p className="text-center text-[11px] text-[#6B7280] leading-relaxed px-2">
        Simulated Round 2 soft hold — live deployment connects to ABDM UHI e-RaktKosh HSPA.
      </p>

      <button
        type="button"
        onClick={onStartNewRequest}
        className="w-full min-h-[44px] rounded-xl border border-[#E5E7EB] bg-white hover:bg-neutral-50 px-4 text-sm font-medium text-[#4B5563] hover:text-[#111827] transition-colors duration-150"
      >
        Start New Emergency Request
      </button>
    </div>
  );
}
