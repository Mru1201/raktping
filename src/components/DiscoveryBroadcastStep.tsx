import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Code2,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import type { DiscoveryStreamEvent } from '../adapters/DiscoveryAdapter';
import { sortDiscoveredBanks } from '../engine/broadcastEngine';
import {
  BLOOD_GROUP_LABELS,
  COMPONENT_LABELS,
  type BroadcastStatus,
  type DiscoveredBankResult,
  type ParsedVoiceRequest,
  type UHISearchRequest,
} from '../types/uhi';
import { CompatibilityDrawer } from './CompatibilityDrawer';

interface DiscoveryBroadcastStepProps {
  parsed: ParsedVoiceRequest;
  searchRequest: UHISearchRequest;
  discoveredBanks: readonly DiscoveredBankResult[];
  rawStreamEvents: readonly DiscoveryStreamEvent[];
  streamWindowClosed: boolean;
  broadcastRemainingSec: number;
  broadcastTimedOut: boolean;
  onConfirmBankManually: (bankId: string) => void;
  onLockSoftHold: (bank: DiscoveredBankResult) => void;
}

function formatSyncLabel(syncFreshness: 'LIVE_SYNC' | 'DAILY_SYNC', minutes: number): string {
  const prefix = syncFreshness === 'LIVE_SYNC' ? 'Live' : 'Daily';
  if (minutes < 60) {
    return `${prefix} ${minutes}m ago`;
  }
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${prefix} ${hours}h ago`;
}

function shortComponentName(code: ParsedVoiceRequest['componentCode']): string {
  if (code === '14') return 'SDP';
  if (code === '23') return 'RDP';
  return COMPONENT_LABELS[code];
}

function statusPillMeta(status: BroadcastStatus): { label: string; className: string } {
  switch (status) {
    case 'CONFIRMED':
      return {
        label: 'Confirmed',
        className: 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]',
      };
    case 'RINGING_COUNTER':
      return {
        label: 'Ringing',
        className: 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]',
      };
    case 'PINGING':
    case 'QUEUED':
      return {
        label: 'Pinging',
        className: 'bg-[#F7F6F2] text-[#4B5563] border border-[#E5E7EB]',
      };
    case 'OUT_OF_STOCK':
      return {
        label: 'Out of Stock',
        className: 'bg-[#F3F4F6] text-[#6B7280] border border-[#E5E7EB]',
      };
    case 'NO_ANSWER':
      return {
        label: 'No Answer',
        className: 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]',
      };
  }
}

export function DiscoveryBroadcastStep({
  parsed,
  searchRequest,
  discoveredBanks,
  rawStreamEvents,
  streamWindowClosed,
  broadcastRemainingSec,
  broadcastTimedOut,
  onConfirmBankManually,
  onLockSoftHold,
}: DiscoveryBroadcastStepProps) {
  const [showCompatFallbacks, setShowCompatFallbacks] = useState(true);
  const [showCompatDrawer, setShowCompatDrawer] = useState(false);
  const [showProtocolInspector, setShowProtocolInspector] = useState(false);
  const [expandedDetailsIds, setExpandedDetailsIds] = useState<Record<string, boolean>>({});

  const sortedBanks = useMemo(
    () => sortDiscoveredBanks(discoveredBanks),
    [discoveredBanks],
  );

  const exactAvailableUnits = useMemo(
    () =>
      sortedBanks
        .filter((b) => b.compatibilityTier === 'EXACT' && b.availability === 'Available')
        .reduce((sum, b) => sum + b.indicativeUnits, 0),
    [sortedBanks],
  );

  const effectiveShowFallbacks = showCompatFallbacks || exactAvailableUnits === 0;

  const visibleBanks = useMemo(
    () =>
      effectiveShowFallbacks
        ? sortedBanks
        : sortedBanks.filter((b) => b.compatibilityTier === 'EXACT'),
    [effectiveShowFallbacks, sortedBanks],
  );

  const primaryConfirmedBankId = useMemo(
    () => visibleBanks.find((b) => b.broadcastStatus === 'CONFIRMED')?.bankId ?? null,
    [visibleBanks],
  );

  const targetGroupCode = parsed.bloodGroupCode ?? '-1';

  const toggleDetails = (bankId: string) => {
    setExpandedDetailsIds((prev) => ({ ...prev, [bankId]: !prev[bankId] }));
  };

  return (
    <div className="flex-1 px-4 py-4 space-y-3.5">
      {/* Crisp Sticky Status Strip */}
      <section
        aria-label="Active discovery and broadcast telemetry"
        className="sticky top-[80px] z-10 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 shadow-[0_1px_3px_rgba(17,24,39,0.05)] flex items-center justify-between gap-3"
      >
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-semibold text-[#111827] truncate">
            {parsed.units}u {BLOOD_GROUP_LABELS[targetGroupCode]} ·{' '}
            {shortComponentName(parsed.componentCode)}
          </p>
          <p className="text-xs text-[#4B5563] tabular-nums truncate">
            {streamWindowClosed
              ? `Window Complete · ${rawStreamEvents.length} of 8`
              : `Streaming /on_search · ${rawStreamEvents.length} of 8`}
          </p>
        </div>

        <div className="shrink-0 text-right tabular-nums">
          <span className="inline-flex items-center rounded-lg border border-[#E5E7EB] bg-[#F7F6F2] px-2.5 py-1 text-xs font-mono font-semibold text-[#111827]">
            {broadcastTimedOut ? '60s Ended' : `${broadcastRemainingSec}s Broadcast`}
          </span>
        </div>
      </section>

      {/* Utility Row: Compatibility Guide & UHI v1 JSON */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setShowCompatDrawer((prev) => !prev)}
          className="min-h-[40px] inline-flex items-center justify-between gap-1.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-neutral-50 px-3 text-xs font-semibold text-[#111827] transition-colors duration-150"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <ShieldCheck className="h-3.5 w-3.5 text-[#047857] shrink-0" aria-hidden="true" />
            <span className="truncate">Compatibility Guide</span>
          </span>
          {showCompatDrawer ? (
            <ChevronUp className="h-3.5 w-3.5 text-[#6B7280] shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-[#6B7280] shrink-0" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          data-testid="toggle-uhi-inspector-btn"
          onClick={() => setShowProtocolInspector((prev) => !prev)}
          className="min-h-[40px] inline-flex items-center justify-between gap-1.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-neutral-50 px-3 text-xs font-semibold text-[#111827] transition-colors duration-150"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Code2 className="h-3.5 w-3.5 text-[#4B5563] shrink-0" aria-hidden="true" />
            <span className="truncate">UHI v1 JSON ({rawStreamEvents.length})</span>
          </span>
          {showProtocolInspector ? (
            <ChevronUp className="h-3.5 w-3.5 text-[#6B7280] shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-[#6B7280] shrink-0" aria-hidden="true" />
          )}
        </button>
      </div>

      <CompatibilityDrawer
        recipientGroup={targetGroupCode}
        componentCode={parsed.componentCode}
        isOpen={showCompatDrawer}
      />

      {showProtocolInspector && (
        <section
          aria-label="ABDM UHI v1 Protocol JSON Inspector"
          className="rounded-2xl border border-[#E5E7EB] bg-white divide-y divide-[#E5E7EB] shadow-[0_1px_3px_rgba(17,24,39,0.04)]"
        >
          <div className="p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#111827]">POST /search Payload</span>
              <span className="font-mono text-[11px] text-[#4B5563]">
                {searchRequest.context.domain} · v{searchRequest.context.core_version}
              </span>
            </div>
            <pre className="max-h-40 overflow-auto rounded-xl bg-[#F7F6F2] border border-[#E5E7EB] p-2.5 text-[11px] font-mono text-[#111827]">
              {JSON.stringify(searchRequest, null, 2)}
            </pre>
          </div>

          <div className="p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#111827]">
                Async /on_search Callbacks ({rawStreamEvents.length})
              </span>
              <span className="font-mono text-[11px] text-[#047857]">BloodStock</span>
            </div>
            {rawStreamEvents.length === 0 ? (
              <p className="text-xs text-[#6B7280]">
                Awaiting first HSPA /on_search callback...
              </p>
            ) : (
              <pre className="max-h-48 overflow-auto rounded-xl bg-[#F7F6F2] border border-[#E5E7EB] p-2.5 text-[11px] font-mono text-[#111827]">
                {JSON.stringify(
                  rawStreamEvents.map((ev) => ({
                    elapsedMs: ev.elapsedMs,
                    rawOnSearch: ev.rawOnSearch,
                  })),
                  null,
                  2,
                )}
              </pre>
            )}
          </div>
        </section>
      )}

      <div className="flex items-center justify-between gap-2 px-0.5">
        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#4B5563] cursor-pointer">
          <input
            type="checkbox"
            checked={effectiveShowFallbacks}
            disabled={exactAvailableUnits === 0}
            onChange={(e) => setShowCompatFallbacks(e.target.checked)}
            className="h-4 w-4 rounded border-[#D1D5DB] text-[#DC2626]"
          />
          <span>
            Compatible fallbacks
            {exactAvailableUnits === 0 ? ' (Auto-enabled)' : ''}
          </span>
        </label>
        <span className="text-xs text-[#6B7280] tabular-nums">
          {visibleBanks.length} {visibleBanks.length === 1 ? 'bank' : 'banks'}
        </span>
      </div>

      {visibleBanks.length === 0 ? (
        <div aria-busy={!streamWindowClosed} className="space-y-3">
          {!streamWindowClosed ? (
            <>
              {[1, 2].map((skeleton) => (
                <div
                  key={skeleton}
                  className="rounded-2xl border border-[#E5E7EB] bg-white p-4 space-y-2.5 animate-pulse"
                >
                  <div className="h-4 w-2/3 rounded bg-[#E5E7EB]" />
                  <div className="h-3 w-1/2 rounded bg-[#F3F4F6]" />
                  <div className="h-9 w-full rounded-xl bg-[#F3F4F6]" />
                </div>
              ))}
              <p className="text-center text-xs text-[#6B7280]">
                Receiving progressive ABDM UHI /on_search callbacks...
              </p>
            </>
          ) : (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#111827]">
                No matching stock within current radius
              </p>
              <p className="text-xs text-[#6B7280]">
                Reset and widen to 25 km GPS or District 572 fallback.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleBanks.map((item) => {
            const statusMeta = statusPillMeta(item.broadcastStatus);
            const isAvailable = item.availability === 'Available' && item.indicativeUnits > 0;
            const isExpanded = Boolean(expandedDetailsIds[item.bankId]);
            const isPrimaryHoldCta = item.bankId === primaryConfirmedBankId;

            const cautionLabel =
              item.expiringWithin48hUnits > 0
                ? 'Expiring <48h · Priority'
                : item.compatibilityTier !== 'EXACT'
                  ? `${BLOOD_GROUP_LABELS[item.matchedBloodGroupCode]} Compatible`
                  : item.bank.sync_freshness === 'DAILY_SYNC'
                    ? 'Daily sync · Call to verify'
                    : null;

            return (
              <article
                key={item.bankId}
                data-testid={`bank-card-${item.bankId}`}
                className={`rounded-2xl border bg-white p-3.5 space-y-2.5 shadow-[0_1px_3px_rgba(17,24,39,0.04)] transition-colors duration-150 ${
                  item.broadcastStatus === 'CONFIRMED'
                    ? 'border-[#A7F3D0]'
                    : 'border-[#E5E7EB]'
                }`}
              >
                {/* Row 1: Bank Name + Distance + Status Pill */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-semibold text-[#111827] leading-snug">
                      {item.bankName}
                    </h2>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                    {item.distanceKm !== null && (
                      <span className="text-xs font-mono font-medium text-[#4B5563]">
                        {item.distanceKm.toFixed(1)} km
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>
                </div>

                {/* Row 2: Single Clean Metadata Line + Optional Amber Caution */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs text-[#4B5563] font-mono tabular-nums">
                    {item.bank.accreditation} · {item.bank.testing_tier} ·{' '}
                    {formatSyncLabel(item.bank.sync_freshness, item.bank.last_synced_minutes_ago)} ·
                    ₹{item.indicativeFeeInr.toLocaleString('en-IN')}
                  </p>

                  {cautionLabel && (
                    <span className="inline-flex items-center rounded-md bg-[#FFFBEB] border border-[#FDE68A] px-2 py-0.5 text-[11px] font-medium text-[#B45309]">
                      {cautionLabel}
                    </span>
                  )}
                </div>

                {/* Row 3: Indicative Stock + Free Issue */}
                <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                  <span
                    className={`font-medium ${
                      isAvailable ? 'text-[#111827]' : 'text-[#6B7280]'
                    }`}
                  >
                    {isAvailable
                      ? `${item.indicativeUnits} ${
                          item.indicativeUnits === 1 ? 'unit' : 'units'
                        } indicative (${BLOOD_GROUP_LABELS[item.matchedBloodGroupCode]})`
                      : '0 units indicative'}
                  </span>

                  {item.bank.free_issue_eligible && (
                    <span className="font-medium text-[#047857]">
                      Free issue eligible
                    </span>
                  )}
                </div>

                {/* Row 4: Action Hierarchy */}
                {item.broadcastStatus === 'CONFIRMED' ? (
                  <div className="pt-1 flex items-center gap-2">
                    <button
                      type="button"
                      data-testid={`lock-hold-btn-${item.bankId}`}
                      onClick={() => onLockSoftHold(item)}
                      className={`flex-1 min-h-[44px] inline-flex items-center justify-center rounded-xl px-3.5 text-sm font-semibold transition-colors duration-150 ${
                        isPrimaryHoldCta
                          ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                          : 'border border-[#DC2626] bg-white hover:bg-[#FEF2F2] text-[#DC2626]'
                      }`}
                    >
                      Lock 20-Min Hold
                    </button>
                    <a
                      href={`tel:${item.bank.phone}`}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#111827] bg-white hover:bg-neutral-100 px-3.5 text-xs font-semibold text-[#111827] transition-colors duration-150"
                    >
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Call</span>
                    </a>
                  </div>
                ) : (
                  <div className="pt-1 flex items-center gap-2">
                    <a
                      href={`tel:${item.bank.phone}`}
                      className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#111827] bg-white hover:bg-neutral-100 px-3 text-xs font-semibold text-[#111827] transition-colors duration-150"
                    >
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Call to Confirm</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => toggleDetails(item.bankId)}
                      className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F7F6F2] hover:bg-neutral-200/70 px-3 text-xs font-medium text-[#4B5563] transition-colors duration-150"
                    >
                      <span>Details</span>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                )}

                {isExpanded && (
                  <div className="pt-2.5 border-t border-[#E5E7EB] space-y-2 text-xs text-[#4B5563]">
                    <p>{item.bank.address}</p>
                    <p className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                      HFR ID: {item.hfrId} · {item.bank.phone}
                    </p>
                    <p className="text-[11px] text-[#6B7280]">{item.bank.fee_policy.policy_note}</p>

                    {(item.broadcastStatus === 'NO_ANSWER' ||
                      item.broadcastStatus === 'RINGING_COUNTER') &&
                      isAvailable && (
                        <button
                          type="button"
                          onClick={() => onConfirmBankManually(item.bankId)}
                          className="w-full min-h-[38px] rounded-lg border border-[#E5E7EB] bg-[#F7F6F2] hover:bg-neutral-200/70 px-3 text-xs font-semibold text-[#111827] transition-colors duration-150"
                        >
                          Confirmed on Phone? Unlock Hold
                        </button>
                      )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
