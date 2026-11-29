import { describe, expect, it } from 'vitest';
import {
  ALL_COMPONENT_CODES,
  isPlateletComponent,
  normalizeAvailability,
  type AccreditationTier,
  type CentreType,
  type StockSyncFreshness,
  type TestingTier,
} from '../types/uhi';
import {
  BENGALURU_ADMIN_AREA,
  BENGALURU_BLOOD_BANKS,
  BENGALURU_DEFAULT_CENTER,
  getIndicativeFeeInr,
} from './bengaluruBloodBanks';

describe('Bengaluru 2026 UHI Blood Bank Fixtures & Helpers', () => {
  it('contains exactly 8 blood bank records with unique id and Karnataka HFR IDs', () => {
    expect(BENGALURU_BLOOD_BANKS).toHaveLength(8);

    const ids = new Set(BENGALURU_BLOOD_BANKS.map((bank) => bank.id));
    const hfrIds = new Set(BENGALURU_BLOOD_BANKS.map((bank) => bank.hfr_id));
    const phones = new Set(BENGALURU_BLOOD_BANKS.map((bank) => bank.phone));

    expect(ids.size).toBe(8);
    expect(hfrIds.size).toBe(8);
    expect(phones.size).toBe(8);

    for (const bank of BENGALURU_BLOOD_BANKS) {
      expect(bank.hfr_id).toMatch(/^IN29\d{8}$/);
      expect(bank.phone).toMatch(/^\+91-80-4100-010[1-8]$/);
    }
  });

  it('marks every facility as simulated and places coordinates within Bengaluru bounds', () => {
    expect(BENGALURU_DEFAULT_CENTER.lat).toBeCloseTo(12.9716, 4);
    expect(BENGALURU_DEFAULT_CENTER.lng).toBeCloseTo(77.5946, 4);
    expect(BENGALURU_ADMIN_AREA.state_code).toBe('29');
    expect(BENGALURU_ADMIN_AREA.district_code).toBe('572');

    for (const bank of BENGALURU_BLOOD_BANKS) {
      expect(bank.is_simulated_facility).toBe(true);
      expect(bank.state_code).toBe('29');
      expect(bank.district_code).toBe('572');
      expect(bank.gps.lat).toBeGreaterThanOrEqual(12.75);
      expect(bank.gps.lat).toBeLessThanOrEqual(13.15);
      expect(bank.gps.lng).toBeGreaterThanOrEqual(77.45);
      expect(bank.gps.lng).toBeLessThanOrEqual(77.8);
    }
  });

  it('represents all centre types, accreditation tiers, testing tiers, and sync freshness tiers', () => {
    const centreTypes = new Set<CentreType>(BENGALURU_BLOOD_BANKS.map((b) => b.centre_type));
    const accreditations = new Set<AccreditationTier>(
      BENGALURU_BLOOD_BANKS.map((b) => b.accreditation),
    );
    const testingTiers = new Set<TestingTier>(BENGALURU_BLOOD_BANKS.map((b) => b.testing_tier));
    const syncTiers = new Set<StockSyncFreshness>(
      BENGALURU_BLOOD_BANKS.map((b) => b.sync_freshness),
    );

    expect(centreTypes).toEqual(new Set(['Govt', 'Charitable/Vol', 'Private']));
    expect(accreditations).toEqual(new Set(['NABH', 'NQAS']));
    expect(testingTiers).toEqual(new Set(['MNAT', 'ELISA']));
    expect(syncTiers).toEqual(new Set(['LIVE_SYNC', 'DAILY_SYNC']));
  });

  it('spans simulated_latency_ms from under 2s up to the 10-15s async streaming window', () => {
    const latencies = BENGALURU_BLOOD_BANKS.map((b) => b.simulated_latency_ms);
    const minLatency = Math.min(...latencies);
    const maxLatency = Math.max(...latencies);

    expect(minLatency).toBeLessThan(2000);
    expect(maxLatency).toBeGreaterThanOrEqual(10000);
    expect(maxLatency).toBeLessThanOrEqual(15000);
  });

  it('includes both raw Not Available and NotAvailable strings and normalizes both strictly', () => {
    const allRawAvailabilities = BENGALURU_BLOOD_BANKS.flatMap((bank) =>
      bank.stock.map((entry) => entry.rawAvailability),
    );

    expect(allRawAvailabilities).toContain('Available');
    expect(allRawAvailabilities).toContain('Not Available');
    expect(allRawAvailabilities).toContain('NotAvailable');

    expect(normalizeAvailability('Available')).toBe('Available');
    expect(normalizeAvailability('NotAvailable')).toBe('NotAvailable');
    expect(normalizeAvailability('Not Available')).toBe('NotAvailable');
  });

  it('identifies platelet components accurately via isPlateletComponent', () => {
    expect(isPlateletComponent('14')).toBe(true);
    expect(isPlateletComponent('20')).toBe(true);
    expect(isPlateletComponent('23')).toBe(true);

    expect(isPlateletComponent('11')).toBe(false);
    expect(isPlateletComponent('12')).toBe(false);
    expect(isPlateletComponent('13')).toBe(false);
    expect(isPlateletComponent('28')).toBe(false);
    expect(isPlateletComponent('29')).toBe(false);
    expect(isPlateletComponent('30')).toBe(false);
  });

  it('computes positive indicative INR fees across all 9 ComponentCode values and applies MNAT surcharge accurately', () => {
    for (const bank of BENGALURU_BLOOD_BANKS) {
      for (const code of ALL_COMPONENT_CODES) {
        const fee = getIndicativeFeeInr(bank, code);
        expect(fee).toBeGreaterThan(0);
      }
    }

    const mnatBank = BENGALURU_BLOOD_BANKS.find((b) => b.id === 'blr-ttk-bmst')!;
    const elisaBank = BENGALURU_BLOOD_BANKS.find((b) => b.id === 'blr-victoria-bmcri')!;

    expect(getIndicativeFeeInr(mnatBank, '12')).toBe(
      mnatBank.fee_policy.prbc_inr + mnatBank.fee_policy.nat_testing_surcharge_inr,
    );
    expect(getIndicativeFeeInr(mnatBank, '13')).toBe(mnatBank.fee_policy.ffp_inr);
    expect(getIndicativeFeeInr(elisaBank, '12')).toBe(elisaBank.fee_policy.prbc_inr);
  });
});
