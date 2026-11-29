import { useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Lock,
  PhoneCall,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import type { DiscoveryStreamEvent } from '../adapters/DiscoveryAdapter';
import { sortDiscoveredBanks } from '../engine/broadcastEngine';
import {
  BLOOD_GROUP_LABELS,
  COMPONENT_LABELS,
  type BroadcastStatus,
  type CompatibilityTier,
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
  streamElapsedSec: number;
  streamWindowClosed: boolean;
  broadcastRemainingSec: number;
  broadcastTimedOut: boolean;
  onConfirmBankManually: (bankId: string) => void;
  onLockSoftHold: (bank: DiscoveredBankResult) => void;
}

function formatSyncAge(minutes: number): string {
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${hours}h ago`;
}

function compatibilityLabel(tier: CompatibilityTier): { text: string; className: string } {
  switch (tier) {
    case 'EXACT':
      return {
        text: 'Exact Match',
        className: 'bg-emerald-950 text-emerald-200 border border-emerald-500/40',
      };
    case 'SAFE_ALTERNATIVE':
      return {
        text: 'Safe Alternative',
        className: 'bg-sky-950 text-sky-200 border border-sky-500/40',
      };
    case 'EMERGENCY_UNIVERSAL':
      return {
        text: 'Emergency Universal',
        className: 'bg-amber-950 text-amber-200 border border-amber-500/40',
      };
  }
}

function broadcastStatusBadge(status: BroadcastStatus): { label: string; className: string; pulse: boolean } {
  switch (status) {
    case 'CONFIRMED':
      return {
        label: 'Confirmed',
        className: 'bg-emerald-600 text-white',
        pulse: false,
      };
    case 'RINGING_COUNTER':
      return {
        label: 'Ringing Counter...',
        className: 'bg-amber-950 text-amber-200 border border-amber-500/40',
        pulse: true,
      };
    case 'PINGING':
    case 'QUEUED':
      return {
        label: 'Pinging...',
        className: 'bg-sky-950 text-sky-200 border border-sky-500/40',
        pulse: true,
      };
    case 'OUT_OF_STOCK':
      return {
        label: 'Out of Stock',
        className: 'bg-slate-800 text-slate-300',
        pulse: false,
      };
    case 'NO_ANSWER':
      return {
        label: 'No Answer',
        className: 'bg-rose-950 text-rose-200 border border-rose-500/40',
        pulse: false,
      };
  }
}

export function DiscoveryBroadcastStep({
  parsed,
  searchRequest,
  discoveredBanks,
  rawStreamEvents,
  streamElapsedSec,
  streamWindowClosed,
  broadcastRemainingSec,
  broadcastTimedOut,
  onConfirmBankManually,
  onLockSoftHold,
}: DiscoveryBroadcastStepProps) {
  const [showCompatFallbacks, setShowCompatFallbacks] = useState(true);
  const [showCompatDrawer, setShowCompatDrawer] = useState(false);
  const [showProtocolInspector, setShowProtocolInspector] = useState(false);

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

  const confirmedCount = useMemo(
    () => sortedBanks.filter((b) => b.broadcastStatus === 'CONFIRMED').length,
    [sortedBanks],
  );

  const targetGroupCode = parsed.bloodGroupCode ?? '-1';

  return (
    <div className="flex-1 px-4 py-4 space-y-4">
      <section
        aria-label="Active discovery and broadcast telemetry"
        className="rounded-2xl border border-slate-800 bg-slate-900 divide-y divide-slate-800"
      >
        <div className="p-3.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-slate-50 truncate">
              {parsed.units}u {BLOOD_GROUP_LABELS[targetGroupCode]} •{' '}
              {COMPONENT_LABELS[parsed.componentCode]}
            </h1>
            <p className="text-[11px] font-mono text-slate-400 truncate tabular-nums">
              {searchRequest.context.transaction_id}
            </p>
          </div>
          <div className="text-right shrink-0 tabular-nums">
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-red-600/20 border border-red-500/40 px-2.5 py-1 text-xs font-bold text-red-200">
              <Radio
                className={`h-3.5 w-3.5 text-red-400 ${broadcastTimedOut ? '' : 'animate-pulse'}`}
                aria-hidden="true"
              />
              <span>{broadcastTimedOut ? '60s Ended' : `Broadcast ${broadcastRemainingSec}s`}</span>
            </div>
          </div>
        </div>

        <div className="px-3.5 py-2.5 bg-slate-950/60 flex items-center justify-between gap-2 text-xs tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-slate-200">
            <Activity
              className={`h-3.5 w-3.5 ${streamWindowClosed ? 'text-emerald-400' : 'text-sky-400 animate-pulse'}`}
              aria-hidden="true"
            />
            {streamWindowClosed
              ? `UHI /on_search window complete (${rawStreamEvents.length} banks)`
              : `Streaming ABDM UHI /on_search... ${streamElapsedSec.toFixed(1)}s / 15s`}
          </span>
          <span className="font-semibold text-emerald-300">
            {confirmedCount} Confirmed
          </span>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setShowCompatDrawer((prev) => !prev)}
          className="min-h-[42px] inline-flex items-center justify-between gap-1.5 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 px-3 text-xs font-semibold text-slate-200 transition-colors duration-150"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="truncate">Compatibility</span>
          </span>
          {showCompatDrawer ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          data-testid="toggle-uhi-inspector-btn"
          onClick={() => setShowProtocolInspector((prev) => !prev)}
          className="min-h-[42px] inline-flex items-center justify-between gap-1.5 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 px-3 text-xs font-semibold text-slate-200 transition-colors duration-150"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Code2 className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
            <span className="truncate">UHI JSON ({rawStreamEvents.length})</span>
          </span>
          {showProtocolInspector ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
          className="rounded-2xl border border-slate-800 bg-slate-950 divide-y divide-slate-800"
        >
          <div className="p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-100">POST /search Payload</span>
              <span className="font-mono text-[11px] text-sky-300">
                {searchRequest.context.domain} • v{searchRequest.context.core_version}
              </span>
            </div>
            <pre className="max-h-40 overflow-auto rounded-xl bg-slate-900 p-2.5 text-[11px] font-mono text-slate-200">
              {JSON.stringify(searchRequest, null, 2)}
            </pre>
          </div>

          <div className="p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-100">
                Async /on_search Callbacks ({rawStreamEvents.length})
              </span>
              <span className="font-mono text-[11px] text-emerald-300">BloodStock</span>
            </div>
            {rawStreamEvents.length === 0 ? (
              <p className="text-xs text-slate-400">
                Awaiting first HSPA /on_search callback...
              </p>
            ) : (
              <pre className="max-h-48 overflow-auto rounded-xl bg-slate-900 p-2.5 text-[11px] font-mono text-slate-200">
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
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={effectiveShowFallbacks}
            disabled={exactAvailableUnits === 0}
            onChange={(e) => setShowCompatFallbacks(e.target.checked)}
            className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-red-600"
          />
          <span>
            Show Compatible Fallbacks
            {exactAvailableUnits === 0 ? ' (Auto-enabled: 0 exact stock)' : ''}
          </span>
        </label>
        <span className="text-xs text-slate-400 tabular-nums">
          {visibleBanks.length} {visibleBanks.length === 1 ? 'centre' : 'centres'}
        </span>
      </div>

      {visibleBanks.length === 0 ? (
        <div
          aria-busy={!streamWindowClosed}
          className="space-y-3"
        >
          {!streamWindowClosed ? (
            <>
              {[1, 2].map((skeleton) => (
                <div
                  key={skeleton}
                  className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-3 animate-pulse"
                >
                  <div className="h-4 w-2/3 rounded bg-slate-800" />
                  <div className="h-3 w-1/2 rounded bg-slate-800" />
                  <div className="h-10 w-full rounded-xl bg-slate-800" />
                </div>
              ))}
              <p className="text-center text-xs text-slate-300">
                Listening for progressive Bengaluru blood bank /on_search callbacks (1.4s–13.4s)...
              </p>
            </>
          ) : (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 text-center space-y-2">
              <p className="text-sm font-bold text-slate-100">
                No matching stock within current radius
              </p>
              <p className="text-xs text-slate-300">
                Tap Start Over to widen GPS radius to 25 km or switch to Bengaluru Urban District (572) fallback.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleBanks.map((item) => {
            const compatBadge = compatibilityLabel(item.compatibilityTier);
            const bcastBadge = broadcastStatusBadge(item.broadcastStatus);
            const isAvailable = item.availability === 'Available' && item.indicativeUnits > 0;

            return (
              <article
                key={item.bankId}
                data-testid={`bank-card-${item.bankId}`}
                className={`rounded-2xl border divide-y transition-colors duration-150 ${
                  item.broadcastStatus === 'CONFIRMED'
                    ? 'border-emerald-500/50 bg-slate-900 divide-slate-800'
                    : 'border-slate-800 bg-slate-900/90 divide-slate-800'
                }`}
              >
                {/* Layer 1: Indicative ABDM UHI Discovery */}
                <div className="p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-400">
                    <span>Layer 1 • Indicative UHI /on_search</span>
                    <span className="font-mono tabular-nums">{item.hfrId}</span>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <h2 className="text-sm font-bold text-slate-50 leading-snug">
                        {item.bankName}
                      </h2>
                      <p className="text-xs text-slate-300 tabular-nums">
                        {item.bank.area}
                        {item.distanceKm !== null ? ` • ${item.distanceKm.toFixed(1)} km` : ''}
                      </p>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <span
                        className={`inline-block rounded-xl px-2.5 py-1 text-xs font-extrabold ${
                          isAvailable
                            ? 'bg-emerald-950 text-emerald-200 border border-emerald-500/40'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {isAvailable
                          ? `${item.indicativeUnits}u Available`
                          : 'NotAvailable (0u)'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold tabular-nums">
                    <span className={`rounded-full px-2 py-0.5 ${compatBadge.className}`}>
                      {compatBadge.text}: {BLOOD_GROUP_LABELS[item.matchedBloodGroupCode]}
                    </span>

                    <span
                      className={`rounded-full px-2 py-0.5 ${
                        item.bank.sync_freshness === 'LIVE_SYNC'
                          ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/30'
                          : 'bg-amber-950/70 text-amber-200 border border-amber-500/30'
                      }`}
                    >
                      {item.bank.sync_freshness === 'LIVE_SYNC' ? 'LIVE SYNC' : 'DAILY SYNC'} •{' '}
                      {formatSyncAge(item.bank.last_synced_minutes_ago)}
                    </span>

                    {item.expiringWithin48hUnits > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-950 text-amber-200 border border-amber-500/40 px-2 py-0.5">
                        <Clock className="h-3 w-3 text-amber-400" aria-hidden="true" />
                        Expiring &lt;48h ({item.expiringWithin48hUnits}u) • Priority Ranked
                      </span>
                    )}

                    <span className="rounded-full bg-slate-950 border border-slate-800 px-2 py-0.5 text-slate-300">
                      {item.bank.accreditation}
                    </span>
                    <span className="rounded-full bg-slate-950 border border-slate-800 px-2 py-0.5 text-slate-300">
                      {item.bank.testing_tier}
                    </span>
                    <span className="rounded-full bg-slate-950 border border-slate-800 px-2 py-0.5 text-slate-300">
                      {item.bank.centre_type}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="text-xs tabular-nums">
                      <span className="font-bold text-slate-100">
                        ₹{item.indicativeFeeInr.toLocaleString('en-IN')}/unit
                      </span>
                      <span className="text-slate-400"> NBTC cap</span>
                      {item.bank.free_issue_eligible && (
                        <span className="ml-1.5 rounded-md bg-emerald-950/80 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          Free Issue Eligible
                        </span>
                      )}
                    </div>

                    <a
                      href={`tel:${item.bank.phone}`}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 text-xs font-bold text-slate-100 transition-colors duration-150"
                    >
                      <PhoneCall className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      <span>Call to Confirm</span>
                    </a>
                  </div>
                </div>

                {/* Layer 2: RaktPing 60s Parallel Broadcast Verification */}
                <div className="p-3.5 bg-slate-950/60 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-300">
                      Layer 2 • RaktPing 60s Counter Broadcast
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${bcastBadge.className}`}
                    >
                      {bcastBadge.pulse && (
                        <span className="h-1.5 w-1.5 rounded-full bg-current animate-ping" />
                      )}
                      {bcastBadge.label}
                    </span>
                  </div>

                  {item.statusNote && (
                    <p className="text-xs text-slate-300 leading-snug">{item.statusNote}</p>
                  )}

                  {item.broadcastStatus === 'CONFIRMED' && (
                    <button
                      type="button"
                      data-testid={`lock-hold-btn-${item.bankId}`}
                      onClick={() => onLockSoftHold(item)}
                      className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 text-sm font-bold text-white transition-colors duration-150"
                    >
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span>Lock 20-Min Soft Hold Token</span>
                    </button>
                  )}

                  {(item.broadcastStatus === 'NO_ANSWER' ||
                    item.broadcastStatus === 'RINGING_COUNTER') &&
                    isAvailable && (
                      <button
                        type="button"
                        onClick={() => onConfirmBankManually(item.bankId)}
                        className="w-full min-h-[40px] rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 px-3 text-xs font-semibold text-slate-300 transition-colors duration-150"
                      >
                        Confirmed by Phone Call? Unlock Pickup Token
                      </button>
                    )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
