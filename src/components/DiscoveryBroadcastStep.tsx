import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Code2,
  Phone,
  PhoneCall,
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
  broadcastElapsedSec: number;
  broadcastTimedOut: boolean;
  bolnaLive: boolean;
  liveBolnaBankName?: string | null;
  liveBolnaStatus?: string;
  onConfirmBankManually: (bankId: string) => void;
  onLockSoftHold: (bank: DiscoveredBankResult) => void;
}

type BankStatusFilter = 'all' | 'confirmed' | 'calling';

function formatMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatSyncLabel(syncFreshness: 'LIVE_SYNC' | 'DAILY_SYNC', minutes: number): string {
  const prefix = syncFreshness === 'LIVE_SYNC' ? 'Live' : 'Daily';
  if (minutes < 60) {
    return `${prefix} ${minutes}m`;
  }
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${prefix} ${hours}h`;
}

function estimateTravelMinutes(distanceKm: number): number {
  return Math.max(4, Math.round(distanceKm * 3.6));
}

function statusPillMeta(status: BroadcastStatus): {
  label: string;
  className: string;
  dotClass: string | null;
} {
  switch (status) {
    case 'CONFIRMED':
      return {
        label: 'CONFIRMED',
        className: 'bg-verified-surface text-on-verified-surface border border-verified-border',
        dotClass: 'bg-verified',
      };
    case 'RINGING_COUNTER':
    case 'PINGING':
      return {
        label: 'CALLING...',
        className: 'bg-calling-surface text-on-calling-surface border border-calling-border',
        dotClass: 'bg-calling animate-pulse',
      };
    case 'QUEUED':
      return {
        label: 'QUEUED',
        className: 'bg-surface-muted text-on-surface-muted border border-border-subtle',
        dotClass: null,
      };
    case 'OUT_OF_STOCK':
      return {
        label: 'OUT OF STOCK',
        className: 'bg-surface-muted text-text-muted border border-border-subtle',
        dotClass: null,
      };
    case 'NO_ANSWER':
      return {
        label: 'NO ANSWER',
        className: 'bg-calling-surface text-on-calling-surface border border-calling-border',
        dotClass: null,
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
  broadcastElapsedSec,
  broadcastTimedOut,
  bolnaLive,
  liveBolnaBankName = null,
  liveBolnaStatus = 'IDLE',
  onConfirmBankManually,
  onLockSoftHold,
}: DiscoveryBroadcastStepProps) {
  const [statusFilter, setStatusFilter] = useState<BankStatusFilter>('all');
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

  const baseBanks = useMemo(
    () =>
      effectiveShowFallbacks
        ? sortedBanks
        : sortedBanks.filter((b) => b.compatibilityTier === 'EXACT'),
    [effectiveShowFallbacks, sortedBanks],
  );

  const confirmedCount = useMemo(
    () => baseBanks.filter((b) => b.broadcastStatus === 'CONFIRMED').length,
    [baseBanks],
  );

  const callingCount = useMemo(
    () =>
      baseBanks.filter(
        (b) =>
          b.broadcastStatus === 'RINGING_COUNTER' ||
          b.broadcastStatus === 'PINGING',
      ).length,
    [baseBanks],
  );

  const visibleBanks = useMemo(() => {
    if (statusFilter === 'confirmed') {
      return baseBanks.filter((b) => b.broadcastStatus === 'CONFIRMED');
    }
    if (statusFilter === 'calling') {
      return baseBanks.filter(
        (b) =>
          b.broadcastStatus === 'RINGING_COUNTER' ||
          b.broadcastStatus === 'PINGING',
      );
    }
    return baseBanks;
  }, [baseBanks, statusFilter]);

  const activeCallBank = useMemo(
    () =>
      sortedBanks.find(
        (b) =>
          b.broadcastStatus === 'RINGING_COUNTER' ||
          b.broadcastStatus === 'PINGING',
      ) ??
      sortedBanks.find((b) => b.broadcastStatus === 'CONFIRMED') ??
      sortedBanks[0] ??
      null,
    [sortedBanks],
  );

  const targetGroupCode = parsed.bloodGroupCode ?? '-1';

  const toggleDetails = (bankId: string) => {
    setExpandedDetailsIds((prev) => ({ ...prev, [bankId]: !prev[bankId] }));
  };

  return (
    <div className="flex-1 px-4 py-4 flex flex-col gap-3.5">
      {/* Prominent Warm Amber Live Call Banner */}
      <section
        aria-label="Live automated counter call"
        className="rounded-2xl bg-calling-surface border border-calling-border p-4 shadow-breeze-card flex flex-col gap-2"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary">
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
            </span>
            <p className="font-title text-title-md text-on-calling-surface leading-snug">
              {bolnaLive ? 'Bolna AI Calling Counter' : 'Bolna AI Calling Counter (Sim)'} ·{' '}
              {bolnaLive && liveBolnaStatus === 'RINGING' && liveBolnaBankName
                ? liveBolnaBankName
                : activeCallBank
                  ? activeCallBank.bankName
                  : 'Scanning Bengaluru HFR'}{' '}
              ·{' '}
              <span className="font-mono text-mono-md tabular-nums">
                {formatMmSs(broadcastElapsedSec)}
              </span>
            </p>
          </div>

          <div className="flex items-end gap-1 h-5 shrink-0" aria-hidden="true">
            <span className="breeze-bar-1 w-1 h-4 rounded-full bg-primary" />
            <span className="breeze-bar-2 w-1 h-4 rounded-full bg-calling" />
            <span className="breeze-bar-3 w-1 h-4 rounded-full bg-primary" />
            <span className="breeze-bar-4 w-1 h-4 rounded-full bg-calling" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-on-calling-surface">
          <span>
            {parsed.units}u {BLOOD_GROUP_LABELS[targetGroupCode]} ·{' '}
            {COMPONENT_LABELS[parsed.componentCode]} — locking 20-min hold
          </span>
          <span className="font-mono font-bold tabular-nums shrink-0">
            {broadcastTimedOut ? '60s done' : `${broadcastRemainingSec}s left`}
          </span>
        </div>
      </section>

      {/* Filter Pill Tabs */}
      <nav aria-label="Filter blood banks by status" className="flex items-center gap-2">
        <button
          type="button"
          aria-pressed={statusFilter === 'all'}
          onClick={() => setStatusFilter('all')}
          className={`inline-flex items-center px-3 py-1.5 rounded-full font-label text-label-md tabular-nums transition-colors duration-state-change ${
            statusFilter === 'all'
              ? 'bg-dark-action text-on-dark-action'
              : 'bg-surface-card text-text-secondary border border-border-subtle hover:bg-surface-muted'
          }`}
        >
          All Banks ({baseBanks.length})
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === 'confirmed'}
          onClick={() => setStatusFilter('confirmed')}
          className={`inline-flex items-center px-3 py-1.5 rounded-full font-label text-label-md tabular-nums transition-colors duration-state-change ${
            statusFilter === 'confirmed'
              ? 'bg-dark-action text-on-dark-action'
              : 'bg-surface-card text-text-secondary border border-border-subtle hover:bg-surface-muted'
          }`}
        >
          Confirmed ({confirmedCount})
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === 'calling'}
          onClick={() => setStatusFilter('calling')}
          className={`inline-flex items-center px-3 py-1.5 rounded-full font-label text-label-md tabular-nums transition-colors duration-state-change ${
            statusFilter === 'calling'
              ? 'bg-dark-action text-on-dark-action'
              : 'bg-surface-card text-text-secondary border border-border-subtle hover:bg-surface-muted'
          }`}
        >
          Calling ({callingCount})
        </button>
      </nav>

      {/* Protocol & Compatibility Drawers */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setShowCompatDrawer((prev) => !prev)}
          className="min-h-[40px] inline-flex items-center justify-between gap-1.5 rounded-xl border border-border-subtle bg-surface-card hover:bg-surface-muted px-3 font-label text-label-md text-text-primary shadow-breeze-card transition-colors duration-state-change"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <ShieldCheck className="h-3.5 w-3.5 text-verified shrink-0" aria-hidden="true" />
            <span className="truncate">Compatibility Guide</span>
          </span>
          {showCompatDrawer ? (
            <ChevronUp className="h-3.5 w-3.5 text-text-muted shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-text-muted shrink-0" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          data-testid="toggle-uhi-inspector-btn"
          onClick={() => setShowProtocolInspector((prev) => !prev)}
          className="min-h-[40px] inline-flex items-center justify-between gap-1.5 rounded-xl border border-border-subtle bg-surface-card hover:bg-surface-muted px-3 font-label text-label-md text-text-primary shadow-breeze-card transition-colors duration-state-change"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Code2 className="h-3.5 w-3.5 text-text-secondary shrink-0" aria-hidden="true" />
            <span className="truncate">UHI v1 JSON ({rawStreamEvents.length})</span>
          </span>
          {showProtocolInspector ? (
            <ChevronUp className="h-3.5 w-3.5 text-text-muted shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-text-muted shrink-0" aria-hidden="true" />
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
          className="rounded-2xl border border-border-subtle bg-surface-card divide-y divide-border-subtle shadow-breeze-card"
        >
          <div className="p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-text-primary">POST /search Payload</span>
              <span className="font-mono text-[11px] text-text-secondary">
                {searchRequest.context.domain} · v{searchRequest.context.core_version}
              </span>
            </div>
            <pre className="max-h-40 overflow-auto rounded-xl bg-surface border border-border-subtle p-2.5 text-[11px] font-mono text-text-primary">
              {JSON.stringify(searchRequest, null, 2)}
            </pre>
          </div>

          <div className="p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-text-primary">
                Async /on_search Callbacks ({rawStreamEvents.length})
              </span>
              <span className="font-mono text-[11px] text-verified-text">BloodStock</span>
            </div>
            {rawStreamEvents.length === 0 ? (
              <p className="text-xs text-text-muted">
                Awaiting first HSPA /on_search callback...
              </p>
            ) : (
              <pre className="max-h-48 overflow-auto rounded-xl bg-surface border border-border-subtle p-2.5 text-[11px] font-mono text-text-primary">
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
        <label className="inline-flex items-center gap-2 text-xs font-medium text-text-secondary cursor-pointer">
          <input
            type="checkbox"
            checked={effectiveShowFallbacks}
            disabled={exactAvailableUnits === 0}
            onChange={(e) => setShowCompatFallbacks(e.target.checked)}
            className="h-4 w-4 rounded border-border-subtle text-primary"
          />
          <span>
            Compatible fallbacks
            {exactAvailableUnits === 0 ? ' (Auto-enabled)' : ''}
          </span>
        </label>
        <span className="text-xs text-text-muted tabular-nums">
          {streamWindowClosed
            ? `Window Complete · ${rawStreamEvents.length}/8`
            : `Streaming /on_search · ${rawStreamEvents.length}/8`}
        </span>
      </div>

      {/* Ranked Bengaluru Blood Bank Cards */}
      {visibleBanks.length === 0 ? (
        <div aria-busy={!streamWindowClosed} className="space-y-3">
          {!streamWindowClosed && baseBanks.length === 0 ? (
            <>
              {[1, 2].map((skeleton) => (
                <div
                  key={skeleton}
                  className="rounded-2xl border border-border-subtle bg-surface-card p-4 space-y-2.5 animate-pulse shadow-breeze-card"
                >
                  <div className="h-4 w-2/3 rounded bg-surface-muted" />
                  <div className="h-3 w-1/2 rounded bg-surface-muted" />
                  <div className="h-9 w-full rounded-xl bg-surface-muted" />
                </div>
              ))}
              <p className="text-center text-xs text-text-muted">
                Receiving progressive ABDM UHI /on_search callbacks...
              </p>
            </>
          ) : (
            <div className="rounded-2xl border border-border-subtle bg-surface-card p-5 text-center space-y-1.5 shadow-breeze-card">
              <p className="font-title text-title-md text-text-primary">
                {baseBanks.length === 0
                  ? 'No matching stock within current radius'
                  : 'No blood banks match the selected filter'}
              </p>
              <p className="font-body text-body-sm text-text-muted">
                {baseBanks.length === 0
                  ? 'Reset and widen to 25 km GPS or District 572 fallback.'
                  : 'Switch filter tabs above to view other centres.'}
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visibleBanks.map((item) => {
            const statusMeta = statusPillMeta(item.broadcastStatus);
            const isAvailable = item.availability === 'Available' && item.indicativeUnits > 0;
            const isExpanded = Boolean(expandedDetailsIds[item.bankId]);
            const isConfirmed = item.broadcastStatus === 'CONFIRMED';

            return (
              <article
                key={item.bankId}
                data-testid={`bank-card-${item.bankId}`}
                className={`bg-surface-card rounded-2xl p-4 flex flex-col gap-3 shadow-breeze-card transition-colors duration-state-change ${
                  isConfirmed
                    ? 'border-2 border-verified'
                    : 'border border-border-subtle'
                }`}
              >
                <header className="flex items-start justify-between gap-2">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <h2 className="font-title text-title-md text-text-primary leading-snug">
                      {item.bankName}
                    </h2>
                    <p className="font-body text-body-sm text-text-secondary tabular-nums">
                      {item.distanceKm !== null
                        ? `${item.distanceKm.toFixed(1)} km · ${estimateTravelMinutes(
                            item.distanceKm,
                          )} mins`
                        : item.bank.area}{' '}
                      ·{' '}
                      {isAvailable
                        ? `${item.indicativeUnits}u ${
                            BLOOD_GROUP_LABELS[item.matchedBloodGroupCode]
                          }`
                        : '0u indicative'}
                    </p>
                  </div>

                  <span
                    role="status"
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full shrink-0 font-label text-label-sm ${statusMeta.className}`}
                  >
                    {statusMeta.dotClass && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`}
                        aria-hidden="true"
                      />
                    )}
                    <span>{statusMeta.label}</span>
                  </span>
                </header>

                {/* Metadata Badges */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-muted text-text-secondary border border-border-subtle font-label text-label-sm">
                    {item.bank.accreditation}
                  </span>

                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-muted text-text-secondary border border-border-subtle font-label text-label-sm">
                    {item.bank.testing_tier} Tested
                  </span>

                  {item.expiringWithin48hUnits > 0 && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-urgent-tint text-on-urgent-tint border border-urgent-border font-label text-label-sm">
                      &lt;48h Platelet
                    </span>
                  )}

                  {item.bank.is_24x7 && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-muted text-text-secondary border border-border-subtle font-label text-label-sm">
                      24x7
                    </span>
                  )}

                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-muted text-text-secondary border border-border-subtle font-mono text-[11px] font-semibold tabular-nums">
                    ₹{item.indicativeFeeInr.toLocaleString('en-IN')}
                  </span>

                  {item.bank.free_issue_eligible && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-verified-surface text-on-verified-surface border border-verified-border font-label text-label-sm">
                      Free-Issue Eligible
                    </span>
                  )}
                </div>

                {/* Action Row */}
                {isConfirmed ? (
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      data-testid={`lock-hold-btn-${item.bankId}`}
                      onClick={() => onLockSoftHold(item)}
                      className="flex-1 min-h-[46px] inline-flex items-center justify-center rounded-xl bg-primary hover:bg-primary-hover px-4 font-label text-label-lg text-on-primary transition-colors duration-state-change active:scale-[0.99]"
                    >
                      Lock 20-Min Hold
                    </button>
                    <a
                      href={`tel:${item.bank.phone}`}
                      className="min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-dark-action hover:opacity-90 px-4 font-label text-label-md text-on-dark-action transition-opacity duration-state-change"
                    >
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Call</span>
                    </a>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 pt-0.5">
                    <a
                      href={`tel:${item.bank.phone}`}
                      className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-surface-card hover:bg-surface-muted px-3 font-label text-label-md text-text-primary transition-colors duration-state-change"
                    >
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Call Counter</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => toggleDetails(item.bankId)}
                      className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-border-subtle bg-surface hover:bg-surface-muted px-3 font-label text-label-md text-text-secondary transition-colors duration-state-change"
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
                  <div className="pt-2.5 border-t border-border-subtle space-y-2 text-xs text-text-secondary">
                    <p>{item.bank.address}</p>
                    <p className="font-mono text-[11px] text-text-muted tabular-nums">
                      HFR ID: {item.hfrId} ·{' '}
                      {formatSyncLabel(item.bank.sync_freshness, item.bank.last_synced_minutes_ago)}{' '}
                      · {item.bank.phone}
                    </p>
                    <p className="text-[11px] text-text-muted">{item.bank.fee_policy.policy_note}</p>

                    {(item.broadcastStatus === 'NO_ANSWER' ||
                      item.broadcastStatus === 'RINGING_COUNTER') &&
                      isAvailable && (
                        <button
                          type="button"
                          onClick={() => onConfirmBankManually(item.bankId)}
                          className="w-full min-h-[38px] rounded-xl border border-border-subtle bg-surface hover:bg-surface-muted px-3 font-label text-label-md text-text-primary transition-colors duration-state-change"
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
