import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockUHIAdapter } from '../adapters/MockUHIAdapter';
import {
  BENGALURU_BLOOD_BANKS,
  BENGALURU_DEFAULT_CENTER,
} from '../data/bengaluruBloodBanks';
import type { BroadcastStatus, DiscoveredBankResult } from '../types/uhi';
import {
  buildClinicalChecklist,
  computePriorityScore,
  createSoftHoldToken,
  sortDiscoveredBanks,
  startBroadcastSession,
} from './broadcastEngine';
import { buildUHISearchRequest, parseVoiceRequest } from './parser';

function collectSampleBanks(query: string): DiscoveredBankResult[] {
  const adapter = new MockUHIAdapter();
  const parsed = parseVoiceRequest(query);
  const results: DiscoveredBankResult[] = [];
  adapter.searchStream({
    request: buildUHISearchRequest(parsed, {
      location: {
        mode: 'GPS_RADIUS',
        lat: BENGALURU_DEFAULT_CENTER.lat,
        lng: BENGALURU_DEFAULT_CENTER.lng,
        radius_km: 25,
      },
      transactionId: 'txn-bcast-test',
    }),
    requestedUnits: parsed.units,
    onResponse: (ev) => results.push(ev.enrichedResult),
  });
  vi.advanceTimersByTime(15_000);
  return results;
}

describe('60-Second Emergency Broadcast & 20-Minute Soft-Hold Engine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns priorityScore 0 when availability is NotAvailable or indicativeUnits <= 0', () => {
    expect(
      computePriorityScore({
        compatibilityTier: 'EXACT',
        componentCode: '12',
        indicativeUnits: 5,
        requestedUnits: 2,
        availability: 'NotAvailable',
        expiringWithin48hUnits: 0,
        syncFreshness: 'LIVE_SYNC',
        testingTier: 'MNAT',
        distanceKm: 2.0,
      }),
    ).toBe(0);

    expect(
      computePriorityScore({
        compatibilityTier: 'EXACT',
        componentCode: '12',
        indicativeUnits: 0,
        requestedUnits: 2,
        availability: 'Available',
        expiringWithin48hUnits: 0,
        syncFreshness: 'LIVE_SYNC',
        testingTier: 'MNAT',
        distanceKm: 2.0,
      }),
    ).toBe(0);
  });

  it('boosts priorityScore for platelet components (14, 23) with expiringWithin48hUnits > 0', () => {
    const baseParams = {
      compatibilityTier: 'EXACT' as const,
      indicativeUnits: 4,
      requestedUnits: 2,
      availability: 'Available' as const,
      syncFreshness: 'LIVE_SYNC' as const,
      testingTier: 'MNAT' as const,
      distanceKm: 4.5,
    };

    const sdpNoExpiry = computePriorityScore({
      ...baseParams,
      componentCode: '14',
      expiringWithin48hUnits: 0,
    });
    const sdpExpiring = computePriorityScore({
      ...baseParams,
      componentCode: '14',
      expiringWithin48hUnits: 2,
    });
    expect(sdpExpiring).toBeGreaterThan(sdpNoExpiry);

    const rdpNoExpiry = computePriorityScore({
      ...baseParams,
      componentCode: '23',
      expiringWithin48hUnits: 0,
    });
    const rdpExpiring = computePriorityScore({
      ...baseParams,
      componentCode: '23',
      expiringWithin48hUnits: 3,
    });
    expect(rdpExpiring).toBeGreaterThan(rdpNoExpiry);
  });

  it('ranks EXACT > SAFE_ALTERNATIVE > EMERGENCY_UNIVERSAL and LIVE_SYNC > DAILY_SYNC', () => {
    const common = {
      componentCode: '12' as const,
      indicativeUnits: 5,
      requestedUnits: 2,
      availability: 'Available' as const,
      expiringWithin48hUnits: 0,
      syncFreshness: 'LIVE_SYNC' as const,
      testingTier: 'MNAT' as const,
      distanceKm: 5,
    };

    const exact = computePriorityScore({ ...common, compatibilityTier: 'EXACT' });
    const safeAlt = computePriorityScore({ ...common, compatibilityTier: 'SAFE_ALTERNATIVE' });
    const universal = computePriorityScore({ ...common, compatibilityTier: 'EMERGENCY_UNIVERSAL' });

    expect(exact).toBeGreaterThan(safeAlt);
    expect(safeAlt).toBeGreaterThan(universal);
  });

  it('sorts discovered banks by descending priorityScore, then distanceKm, then arrivedAtMs', () => {
    const banks = collectSampleBanks('2 units O positive PRBC');
    const sorted = sortDiscoveredBanks(banks);

    for (let i = 1; i < sorted.length; i += 1) {
      expect(sorted[i - 1].priorityScore).toBeGreaterThanOrEqual(sorted[i].priorityScore);
    }
  });

  it('transitions parallel banks through PINGING -> RINGING_COUNTER -> terminal states and counts 60s to 0s', () => {
    const discovered = collectSampleBanks('1 unit O positive PRBC');
    const behaviors = Object.fromEntries(
      BENGALURU_BLOOD_BANKS.map((b) => [b.id, b.simulated_response_behavior]),
    );

    const transitions: Record<string, BroadcastStatus[]> = {};
    const ticks: number[] = [];
    let completionSummary: { confirmedBankIds: string[]; timedOut: boolean } | null = null;

    startBroadcastSession({
      banks: discovered,
      bankBehaviors: behaviors,
      durationSeconds: 60,
      onBankStatusChange: (bankId, status) => {
        transitions[bankId] = [...(transitions[bankId] ?? []), status];
      },
      onTick: (sec) => ticks.push(sec),
      onComplete: (summary) => {
        completionSummary = summary;
      },
    });

    expect(ticks[0]).toBe(60);
    expect(transitions['blr-ttk-bmst']).toEqual(['PINGING']);

    vi.advanceTimersByTime(3000);
    expect(transitions['blr-ttk-bmst']).toContain('RINGING_COUNTER');

    vi.advanceTimersByTime(10_000); // Total 13s
    expect(transitions['blr-ttk-bmst'].at(-1)).toBe('CONFIRMED'); // CONFIRM_FAST
    expect(transitions['blr-victoria-bmcri'].at(-1)).toBe('OUT_OF_STOCK'); // OUT_OF_STOCK_ON_CALL
    expect(transitions['blr-redcross-racecourse'].at(-1)).toBe('CONFIRMED'); // CONFIRM_SLOW
    expect(transitions['blr-bowring-shivajinagar'].at(-1)).toBe('RINGING_COUNTER'); // NO_ANSWER still ringing at 13s

    vi.advanceTimersByTime(6000); // Total 19s
    expect(transitions['blr-bowring-shivajinagar'].at(-1)).toBe('NO_ANSWER');
    expect(completionSummary).toBeNull();

    vi.advanceTimersByTime(41_000); // Total 60s -> completes
    expect(ticks.at(-1)).toBe(0);
    expect(completionSummary).not.toBeNull();
    expect(completionSummary!.timedOut).toBe(true);
    expect(completionSummary!.confirmedBankIds).toContain('blr-ttk-bmst');
  });

  it('immediately marks 0-unit / NotAvailable banks as OUT_OF_STOCK without pinging', () => {
    const discovered = collectSampleBanks('2 units B positive SDP platelet');
    const behaviors = Object.fromEntries(
      BENGALURU_BLOOD_BANKS.map((b) => [b.id, b.simulated_response_behavior]),
    );
    const transitions: Record<string, BroadcastStatus[]> = {};

    const session = startBroadcastSession({
      banks: discovered,
      bankBehaviors: behaviors,
      onBankStatusChange: (bankId, status) => {
        transitions[bankId] = [...(transitions[bankId] ?? []), status];
      },
      onTick: () => {},
      onComplete: () => {},
    });

    expect(transitions['blr-victoria-bmcri']).toEqual(['OUT_OF_STOCK']);
    session.stop();
  });

  it('halts all pending status updates and countdown ticks immediately when stop() is called', () => {
    const discovered = collectSampleBanks('1 unit O positive PRBC');
    const behaviors = Object.fromEntries(
      BENGALURU_BLOOD_BANKS.map((b) => [b.id, b.simulated_response_behavior]),
    );
    const ticks: number[] = [];
    let completed = false;

    const session = startBroadcastSession({
      banks: discovered,
      bankBehaviors: behaviors,
      durationSeconds: 60,
      onBankStatusChange: () => {},
      onTick: (sec) => ticks.push(sec),
      onComplete: () => {
        completed = true;
      },
    });

    vi.advanceTimersByTime(2000);
    const tickCountAtStop = ticks.length;
    session.stop();

    vi.advanceTimersByTime(60_000);
    expect(ticks.length).toBe(tickCountAtStop);
    expect(completed).toBe(false);
  });

  it('supports manual counter confirmation via confirmBankManually()', () => {
    const discovered = collectSampleBanks('1 unit O positive PRBC');
    const behaviors = Object.fromEntries(
      BENGALURU_BLOOD_BANKS.map((b) => [b.id, b.simulated_response_behavior]),
    );
    const statuses: Record<string, BroadcastStatus> = {};

    const session = startBroadcastSession({
      banks: discovered,
      bankBehaviors: behaviors,
      onBankStatusChange: (bankId, status) => {
        statuses[bankId] = status;
      },
      onTick: () => {},
      onComplete: () => {},
    });

    session.confirmBankManually('blr-bowring-shivajinagar');
    expect(statuses['blr-bowring-shivajinagar']).toBe('CONFIRMED');

    // Even after 20s, manual confirmation is not overwritten by NO_ANSWER
    vi.advanceTimersByTime(20_000);
    expect(statuses['blr-bowring-shivajinagar']).toBe('CONFIRMED');
    session.stop();
  });

  it('creates a 20-minute SoftHoldToken with exact +1,200,000ms expiration and RP-BLR-XXXX format', () => {
    const discovered = collectSampleBanks('2 units O negative PRBC');
    const ttkResult = discovered.find((d) => d.bankId === 'blr-ttk-bmst')!;
    const ttkFixture = BENGALURU_BLOOD_BANKS.find((b) => b.id === 'blr-ttk-bmst')!;
    const fixedNow = new Date('2026-11-30T00:00:00.000Z');

    const token = createSoftHoldToken({
      transactionId: 'txn-hold-01',
      bank: ttkResult,
      fixture: ttkFixture,
      unitsHeld: 2,
      now: fixedNow,
    });

    expect(token.tokenId).toMatch(/^RP-BLR-[A-Z0-9]{4}$/);
    expect(token.createdAtIso).toBe('2026-11-30T00:00:00.000Z');
    expect(token.expiresAtIso).toBe('2026-11-30T00:20:00.000Z');
    expect(Date.parse(token.expiresAtIso) - Date.parse(token.createdAtIso)).toBe(1_200_000);
    expect(token.estimatedFeeInr).toBeGreaterThan(0);
    expect(token.isSimulatedHold).toBe(true);
  });

  it('includes SDP Replacement-Donor Advisory ONLY when ComponentCode is 14 (SDP)', () => {
    const sdpChecklist = buildClinicalChecklist('14');
    expect(sdpChecklist).toHaveLength(3);
    expect(sdpChecklist.some((item) => item.id === 'sdp-replacement-advisory')).toBe(true);

    const prbcChecklist = buildClinicalChecklist('12');
    expect(prbcChecklist).toHaveLength(2);
    expect(prbcChecklist.some((item) => item.id === 'sdp-replacement-advisory')).toBe(false);

    const rdpChecklist = buildClinicalChecklist('23');
    expect(rdpChecklist).toHaveLength(2);
    expect(rdpChecklist.some((item) => item.id === 'sdp-replacement-advisory')).toBe(false);
  });

  it('sets showSdpReplacementAdvisory accurately on SoftHoldToken for SDP (14) vs PRBC (12) and RDP (23)', () => {
    const sdpBanks = collectSampleBanks('1 unit B positive SDP');
    const ttkSdp = sdpBanks.find((d) => d.bankId === 'blr-ttk-bmst')!;
    const ttkFixture = BENGALURU_BLOOD_BANKS.find((b) => b.id === 'blr-ttk-bmst')!;

    const sdpToken = createSoftHoldToken({
      transactionId: 'txn-sdp',
      bank: ttkSdp,
      fixture: ttkFixture,
      unitsHeld: 1,
    });
    expect(sdpToken.showSdpReplacementAdvisory).toBe(true);
    expect(sdpToken.checklist).toHaveLength(3);

    const rdpBanks = collectSampleBanks('2 units B positive RDP');
    const ttkRdp = rdpBanks.find((d) => d.bankId === 'blr-ttk-bmst')!;
    const rdpToken = createSoftHoldToken({
      transactionId: 'txn-rdp',
      bank: ttkRdp,
      fixture: ttkFixture,
      unitsHeld: 2,
    });
    expect(rdpToken.showSdpReplacementAdvisory).toBe(false);
    expect(rdpToken.checklist).toHaveLength(2);
  });
});
