import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Navigation,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import {
  BLOOD_GROUP_LABELS,
  COMPONENT_LABELS,
  type SoftHoldToken,
} from '../types/uhi';
import { PickupPassQr } from './PickupPassQr';

interface PickupTokenStepProps {
  token: SoftHoldToken;
  isLiveBolnaHold?: boolean;
  onStartNewRequest: () => void;
}

function formatMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PickupTokenStep({
  token,
  isLiveBolnaHold = false,
  onStartNewRequest,
}: PickupTokenStepProps) {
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
  const qrPayload = `${token.tokenId}|${token.bankId}|${token.hfrId}|${token.bloodGroupCode}|${token.componentCode}`;

  return (
    <div className="flex-1 px-4 py-4 flex flex-col gap-4">
      {/* Bold Coral-Crimson Hero Pass Card with Ticket-Stub Notches */}
      <article
        aria-label="Locked 20-minute soft-hold pickup pass"
        className="relative bg-primary text-on-primary rounded-2xl p-5 flex flex-col gap-3 overflow-hidden shadow-breeze-hero"
      >
        <span
          className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-surface"
          aria-hidden="true"
        />
        <span
          className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-surface"
          aria-hidden="true"
        />

        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-2 min-w-0">
            <span
              data-testid="soft-hold-countdown"
              role="status"
              className="self-start inline-flex items-center px-3 py-1 rounded-full bg-surface-card text-primary font-mono text-mono-sm tabular-nums"
            >
              {formatMmSs(remainingSec)} MIN HOLD
            </span>

            <p
              data-testid="soft-hold-token-id"
              className="font-mono text-mono-lg text-on-primary tabular-nums"
            >
              {token.tokenId}
            </p>

            <p className="font-body text-body-sm text-on-primary">
              {token.unitsHeld} {token.unitsHeld === 1 ? 'Unit' : 'Units'} ·{' '}
              {BLOOD_GROUP_LABELS[token.bloodGroupCode]} {COMPONENT_LABELS[token.componentCode]} ·{' '}
              {token.bankName}
            </p>

            <p className="text-[11px] font-mono text-on-primary/85 tabular-nums">
              HFR ID: {token.hfrId} · {token.bankArea}
            </p>
          </div>

          <div className="flex flex-col items-center gap-1 shrink-0">
            <div
              className="bg-surface-card p-2 rounded-xl"
              aria-label={`Counter pickup QR code for ${token.tokenId}`}
            >
              <PickupPassQr
                payload={qrPayload}
                label={`QR Code for pickup token ${token.tokenId} at ${token.bankName}`}
              />
            </div>
            <span className="font-label text-label-sm text-on-primary">Show at Counter</span>
          </div>
        </div>
      </article>

      {/* Emerald Fee & Compliance Strip Card */}
      <section className="bg-verified-surface rounded-2xl border border-verified-border px-4 py-3 flex items-center gap-2.5">
        <ShieldCheck className="h-5 w-5 text-on-verified-surface shrink-0" aria-hidden="true" />
        <p className="font-label text-label-md text-on-verified-surface tabular-nums">
          NBTC Regulated Cap: ₹{token.estimatedFeeInr.toLocaleString('en-IN')}/unit
          {token.freeIssueEligible ? ' · Govt Thalassemia / BPL Free-Issue Eligible' : ''}
        </p>
      </section>

      {/* Two Side-by-Side Action Buttons */}
      <section className="grid grid-cols-2 gap-3">
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="open-google-maps-btn"
          className="inline-flex items-center justify-center gap-1.5 min-h-[52px] px-3 rounded-xl bg-primary text-on-primary hover:bg-primary-hover active:scale-[0.99] font-label text-label-lg whitespace-nowrap transition-colors duration-state-change"
        >
          <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Navigate in Maps</span>
        </a>

        <a
          href={`tel:${token.bankPhone}`}
          data-testid="call-counter-btn"
          className="inline-flex items-center justify-center gap-1.5 min-h-[52px] px-3 rounded-xl bg-dark-action text-on-dark-action hover:opacity-90 active:scale-[0.99] font-label text-label-lg whitespace-nowrap transition-opacity duration-state-change"
        >
          <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Call Counter Desk</span>
        </a>
      </section>

      {/* Compact White Checklist Card */}
      <article
        aria-label="Bring to Blood Bank Counter"
        data-testid="clinical-handoff-checklist"
        className="bg-surface-card rounded-2xl border border-border-subtle p-4 flex flex-col gap-3 shadow-breeze-card"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-title text-title-md text-text-primary">
            Bring to Blood Bank Counter
          </h2>
          <span className="font-label text-label-sm text-text-muted tabular-nums">
            {token.showSdpReplacementAdvisory ? '3 items' : '2 items'}
          </span>
        </div>

        <ul className="flex flex-col gap-2.5">
          {token.checklist.map((item) => {
            const isChecked = Boolean(checkedIds[item.id]);
            const isSdpAdvisory = Boolean(item.conditionalAdvisory);

            if (isSdpAdvisory && !token.showSdpReplacementAdvisory) {
              return null;
            }

            return (
              <li key={item.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isChecked}
                  data-testid={`checklist-item-${item.id}`}
                  onClick={() => toggleItem(item.id)}
                  className={`w-full text-left flex items-start gap-3 rounded-xl p-2.5 transition-colors duration-state-change ${
                    isSdpAdvisory
                      ? 'bg-calling-surface border border-calling-border hover:bg-amber-100/60'
                      : 'hover:bg-surface-muted/70'
                  }`}
                >
                  {isChecked ? (
                    <CheckCircle2
                      className="h-5 w-5 text-verified shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className={`h-5 w-5 shrink-0 mt-0.5 ${
                        isSdpAdvisory ? 'text-calling' : 'text-verified'
                      }`}
                      aria-hidden="true"
                    />
                  )}

                  <div className="space-y-0.5 flex-1">
                    {isSdpAdvisory && (
                      <span className="block font-label text-label-sm uppercase text-calling-text">
                        SDP Replacement Donor Advisory
                      </span>
                    )}
                    <span
                      className={`block font-body text-body-md leading-snug ${
                        isChecked ? 'line-through text-text-muted' : 'text-text-primary'
                      }`}
                    >
                      {item.label}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </article>

      <p className="text-center text-[11px] text-text-muted leading-relaxed px-2">
        {isLiveBolnaHold
          ? `Voice-verified 20-minute counter hold via Bolna AI (${token.bankAddress} · ${token.bankPhone}).`
          : `Simulated Round 2 soft hold (${token.bankAddress} · ${token.bankPhone}) — live deployment connects to ABDM UHI e-RaktKosh HSPA.`}
      </p>

      <button
        type="button"
        onClick={onStartNewRequest}
        className="w-full min-h-[46px] rounded-xl border border-border-subtle bg-surface-card hover:bg-surface-muted px-4 font-label text-label-md text-text-secondary hover:text-text-primary transition-colors duration-state-change"
      >
        Start New Emergency Request
      </button>
    </div>
  );
}
