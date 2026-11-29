import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BENGALURU_ADMIN_AREA,
  BENGALURU_BLOOD_BANKS,
  BENGALURU_DEFAULT_CENTER,
} from '../data/bengaluruBloodBanks';
import { buildUHISearchRequest, parseVoiceRequest } from '../engine/parser';
import type { DiscoveryStreamEvent } from './DiscoveryAdapter';
import {
  MockUHIAdapter,
  buildMockOnSearchEnvelope,
  haversineDistanceKm,
} from './MockUHIAdapter';

describe('MockUHIAdapter — ABDM UHI v1 Async /on_search Streaming', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('exposes honest simulation metadata', () => {
    const adapter = new MockUHIAdapter();
    expect(adapter.isSimulated).toBe(true);
    expect(adapter.adapterId).toBe('mock-uhi-bengaluru-v1');
    expect(adapter.displayLabel).toContain('MockUHIAdapter');
  });

  it('computes accurate Haversine distances across Bengaluru landmarks', () => {
    const bommasandra = BENGALURU_BLOOD_BANKS.find((b) => b.id === 'blr-narayana-bommasandra')!;
    const raceCourse = BENGALURU_BLOOD_BANKS.find((b) => b.id === 'blr-redcross-racecourse')!;

    const distBommasandra = haversineDistanceKm(BENGALURU_DEFAULT_CENTER, bommasandra.gps);
    const distRaceCourse = haversineDistanceKm(BENGALURU_DEFAULT_CENTER, raceCourse.gps);

    expect(distRaceCourse).toBeLessThan(3);
    expect(distBommasandra).toBeGreaterThan(17);
    expect(distBommasandra).toBeLessThan(23);
  });

  it('filters banks by GPS_RADIUS (10km excludes Bommasandra; 25km includes Bommasandra)', () => {
    const adapter = new MockUHIAdapter();
    const parsed = parseVoiceRequest('2 units O negative PRBC urgent');

    const nearEvents: DiscoveryStreamEvent[] = [];
    adapter.searchStream({
      request: buildUHISearchRequest(parsed, {
        location: {
          mode: 'GPS_RADIUS',
          lat: BENGALURU_DEFAULT_CENTER.lat,
          lng: BENGALURU_DEFAULT_CENTER.lng,
          radius_km: 10,
        },
        transactionId: 'txn-near',
      }),
      requestedUnits: 2,
      onResponse: (ev) => nearEvents.push(ev),
    });
    vi.advanceTimersByTime(15_000);

    expect(nearEvents.some((e) => e.enrichedResult.bankId === 'blr-narayana-bommasandra')).toBe(
      false,
    );
    expect(nearEvents.some((e) => e.enrichedResult.bankId === 'blr-ttk-bmst')).toBe(true);

    const wideEvents: DiscoveryStreamEvent[] = [];
    adapter.searchStream({
      request: buildUHISearchRequest(parsed, {
        location: {
          mode: 'GPS_RADIUS',
          lat: BENGALURU_DEFAULT_CENTER.lat,
          lng: BENGALURU_DEFAULT_CENTER.lng,
          radius_km: 25,
        },
        transactionId: 'txn-wide',
      }),
      requestedUnits: 2,
      onResponse: (ev) => wideEvents.push(ev),
    });
    vi.advanceTimersByTime(15_000);

    expect(wideEvents.some((e) => e.enrichedResult.bankId === 'blr-narayana-bommasandra')).toBe(
      true,
    );
  });

  it('supports STATE_DISTRICT fallback mode (Karnataka 29 / Bengaluru Urban 572)', () => {
    const adapter = new MockUHIAdapter();
    const parsed = parseVoiceRequest('2 units O negative PRBC urgent');
    const events: DiscoveryStreamEvent[] = [];

    adapter.searchStream({
      request: buildUHISearchRequest(parsed, {
        location: {
          mode: 'STATE_DISTRICT',
          state_code: BENGALURU_ADMIN_AREA.state_code,
          district_code: BENGALURU_ADMIN_AREA.district_code,
        },
        transactionId: 'txn-district',
      }),
      requestedUnits: 2,
      onResponse: (ev) => events.push(ev),
    });
    vi.advanceTimersByTime(15_000);

    expect(events.length).toBeGreaterThanOrEqual(4);
    expect(events.some((e) => e.enrichedResult.bankId === 'blr-narayana-bommasandra')).toBe(true);
    expect(events.every((e) => e.enrichedResult.distanceKm !== null)).toBe(true);
  });

  it('constructs strictly valid ABDM UHI v1 /on_search envelopes with matching transaction_id', () => {
    const parsed = parseVoiceRequest('2 units B positive SDP platelet urgent');
    const searchReq = buildUHISearchRequest(parsed, {
      location: {
        mode: 'GPS_RADIUS',
        lat: BENGALURU_DEFAULT_CENTER.lat,
        lng: BENGALURU_DEFAULT_CENTER.lng,
        radius_km: 15,
      },
      transactionId: 'txn-envelope-check',
    });

    const ttk = BENGALURU_BLOOD_BANKS.find((b) => b.id === 'blr-ttk-bmst')!;
    const sdpEntry = ttk.stock.find(
      (s) => s.bloodGroupCode === '13' && s.componentCode === '14',
    )!;
    const envelope = buildMockOnSearchEnvelope(searchReq, ttk, sdpEntry);

    expect(envelope.context.domain).toBe('nic2008:86906');
    expect(envelope.context.core_version).toBe('0.7.1');
    expect(envelope.context.action).toBe('on_search');
    expect(envelope.context.transaction_id).toBe('txn-envelope-check');
    expect(envelope.context.provider_id).toBe(ttk.hfr_id);

    const provider = envelope.message.catalog.providers[0];
    expect(provider.id).toBe(ttk.hfr_id);
    expect(provider.locations[0].gps).toBe(`${ttk.gps.lat},${ttk.gps.lng}`);
    expect(provider.categories[0].descriptor.code).toBe('14');
    expect(provider.items[0].descriptor.code).toBe('13');
    expect(provider.items[0].category_id).toBe('14');
    expect(provider.items[0].quantity.available.count).toBe(3);
    expect(provider.fulfillments[0].type).toBe('BloodStock');
    expect(provider.fulfillments[0].state.descriptor.code).toBe('Available');
    expect(provider.fulfillments[0].contact?.phone).toBe(ttk.phone);
  });

  it('streams /on_search responses progressively over 1.4s-13.4s and fires onWindowSoftClose at 15s', () => {
    const adapter = new MockUHIAdapter();
    const parsed = parseVoiceRequest('1 unit O positive PRBC');
    const events: DiscoveryStreamEvent[] = [];
    let softCloseSummary: { transactionId: string; totalResponses: number; elapsedMs: number } | null =
      null;

    adapter.searchStream({
      request: buildUHISearchRequest(parsed, {
        location: {
          mode: 'GPS_RADIUS',
          lat: BENGALURU_DEFAULT_CENTER.lat,
          lng: BENGALURU_DEFAULT_CENTER.lng,
          radius_km: 25,
        },
        transactionId: 'txn-stream',
      }),
      requestedUnits: 1,
      onResponse: (ev) => events.push(ev),
      onWindowSoftClose: (summary) => {
        softCloseSummary = summary;
      },
    });

    expect(events).toHaveLength(0);

    vi.advanceTimersByTime(1500); // TTK arrives at 1400ms
    expect(events).toHaveLength(1);
    expect(events[0].enrichedResult.bankId).toBe('blr-ttk-bmst');
    expect(softCloseSummary).toBeNull();

    vi.advanceTimersByTime(8500); // Up to 10s
    const countAt10s = events.length;
    expect(countAt10s).toBeGreaterThan(3);
    expect(softCloseSummary).toBeNull();

    vi.advanceTimersByTime(5000); // Reaches 15s soft window close
    expect(events.length).toBeGreaterThan(countAt10s);
    expect(softCloseSummary).toEqual({
      transactionId: 'txn-stream',
      totalResponses: events.length,
      elapsedMs: 15_000,
    });
  });

  it('cancels pending /on_search timers cleanly when cancel() is invoked', () => {
    const adapter = new MockUHIAdapter();
    const parsed = parseVoiceRequest('1 unit O positive PRBC');
    const events: DiscoveryStreamEvent[] = [];
    let closed = false;

    const handle = adapter.searchStream({
      request: buildUHISearchRequest(parsed, {
        location: {
          mode: 'GPS_RADIUS',
          lat: BENGALURU_DEFAULT_CENTER.lat,
          lng: BENGALURU_DEFAULT_CENTER.lng,
          radius_km: 25,
        },
        transactionId: 'txn-cancel',
      }),
      requestedUnits: 1,
      onResponse: (ev) => events.push(ev),
      onWindowSoftClose: () => {
        closed = true;
      },
    });

    vi.advanceTimersByTime(2000);
    expect(events).toHaveLength(1);

    handle.cancel();
    vi.advanceTimersByTime(20_000);

    expect(events).toHaveLength(1);
    expect(closed).toBe(false);
  });

  it('surfaces and normalizes raw "Not Available" (with space) to NotAvailable with priorityScore 0', () => {
    const adapter = new MockUHIAdapter();
    const parsed = parseVoiceRequest('2 units B positive SDP platelet');
    const events: DiscoveryStreamEvent[] = [];

    adapter.searchStream({
      request: buildUHISearchRequest(parsed, {
        location: {
          mode: 'GPS_RADIUS',
          lat: BENGALURU_DEFAULT_CENTER.lat,
          lng: BENGALURU_DEFAULT_CENTER.lng,
          radius_km: 25,
        },
        transactionId: 'txn-norm',
      }),
      requestedUnits: 2,
      onResponse: (ev) => events.push(ev),
    });
    vi.advanceTimersByTime(15_000);

    const victoria = events.find((e) => e.enrichedResult.bankId === 'blr-victoria-bmcri');
    expect(victoria).toBeDefined();
    expect(victoria!.enrichedResult.rawAvailability).toBe('Not Available');
    expect(victoria!.enrichedResult.availability).toBe('NotAvailable');
    expect(victoria!.enrichedResult.priorityScore).toBe(0);
  });

  it('matches strictly on numeric ComponentCode and tags compatible fallbacks accurately', () => {
    const adapter = new MockUHIAdapter();
    const parsed = parseVoiceRequest('2 units B positive SDP platelet');
    const events: DiscoveryStreamEvent[] = [];

    adapter.searchStream({
      request: buildUHISearchRequest(parsed, {
        location: {
          mode: 'GPS_RADIUS',
          lat: BENGALURU_DEFAULT_CENTER.lat,
          lng: BENGALURU_DEFAULT_CENTER.lng,
          radius_km: 25,
        },
        transactionId: 'txn-compat',
      }),
      requestedUnits: 2,
      includeCompatibleFallbacks: true,
      onResponse: (ev) => events.push(ev),
    });
    vi.advanceTimersByTime(15_000);

    // Every result must strictly have matchedComponentCode === '14' (SDP), never '23' (RDP)
    expect(events.every((e) => e.enrichedResult.matchedComponentCode === '14')).toBe(true);

    const ttk = events.find((e) => e.enrichedResult.bankId === 'blr-ttk-bmst')!;
    expect(ttk.enrichedResult.compatibilityTier).toBe('EXACT');
    expect(ttk.enrichedResult.matchedBloodGroupCode).toBe('13');

    // Narayana has B-Ve ('14') SDP ('14'), which is SAFE_ALTERNATIVE for B+Ve ('13')
    const narayana = events.find((e) => e.enrichedResult.bankId === 'blr-narayana-bommasandra')!;
    expect(narayana.enrichedResult.compatibilityTier).toBe('SAFE_ALTERNATIVE');
    expect(narayana.enrichedResult.matchedBloodGroupCode).toBe('14');
  });

  it('excludes non-EXACT fallbacks when includeCompatibleFallbacks is false', () => {
    const adapter = new MockUHIAdapter();
    const parsed = parseVoiceRequest('2 units B positive SDP platelet');
    const events: DiscoveryStreamEvent[] = [];

    adapter.searchStream({
      request: buildUHISearchRequest(parsed, {
        location: {
          mode: 'GPS_RADIUS',
          lat: BENGALURU_DEFAULT_CENTER.lat,
          lng: BENGALURU_DEFAULT_CENTER.lng,
          radius_km: 25,
        },
      }),
      requestedUnits: 2,
      includeCompatibleFallbacks: false,
      onResponse: (ev) => events.push(ev),
    });
    vi.advanceTimersByTime(15_000);

    expect(events.every((e) => e.enrichedResult.compatibilityTier === 'EXACT')).toBe(true);
    expect(events.some((e) => e.enrichedResult.bankId === 'blr-narayana-bommasandra')).toBe(false);
  });
});
