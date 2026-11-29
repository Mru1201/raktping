import {
  BENGALURU_ADMIN_AREA,
  BENGALURU_BLOOD_BANKS,
  BENGALURU_DEFAULT_CENTER,
  getIndicativeFeeInr,
} from '../data/bengaluruBloodBanks';
import { computePriorityScore } from '../engine/broadcastEngine';
import { getCompatibleBloodGroups } from '../engine/compatibility';
import {
  BLOOD_GROUP_LABELS,
  COMPONENT_LABELS,
  normalizeAvailability,
  UHI_CORE_VERSION,
  UHI_DOMAIN,
  UHI_FULFILLMENT_TYPE,
  type BengaluruBloodBankFixture,
  type BengaluruBloodBankStockEntry,
  type CompatibilityMatch,
  type DiscoveredBankResult,
  type UHIOnSearchResponse,
  type UHISearchRequest,
} from '../types/uhi';
import type {
  DiscoveryAdapter,
  DiscoverySearchOptions,
  DiscoveryStreamHandle,
} from './DiscoveryAdapter';

const UHI_SOFT_WINDOW_CLOSE_MS = 15_000;

export function haversineDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const distanceKm = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
  return Math.round(distanceKm * 10) / 10;
}

function generateOnSearchMessageId(bankId: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `on-search-${bankId}-${crypto.randomUUID()}`;
  }
  return `on-search-${bankId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function buildMockOnSearchEnvelope(
  request: UHISearchRequest,
  bank: BengaluruBloodBankFixture,
  matchedEntry: BengaluruBloodBankStockEntry,
): UHIOnSearchResponse {
  const fulfillmentId = `${bank.id}-bloodstock`;
  const locationId = `${bank.id}-loc`;
  const unitFeeInr = getIndicativeFeeInr(bank, matchedEntry.componentCode);
  const normalizedAvail = normalizeAvailability(matchedEntry.rawAvailability);

  return {
    context: {
      domain: UHI_DOMAIN,
      country: 'IND',
      city: request.context.city || 'std:080',
      action: 'on_search',
      core_version: UHI_CORE_VERSION,
      consumer_id: request.context.consumer_id,
      consumer_uri: request.context.consumer_uri,
      provider_id: bank.hfr_id,
      provider_uri: `https://uhi-hspa.abdm.gov.in/bloodbank/${bank.hfr_id}`,
      transaction_id: request.context.transaction_id,
      message_id: generateOnSearchMessageId(bank.id),
      timestamp: new Date().toISOString(),
      ttl: 'PT30S',
    },
    message: {
      catalog: {
        descriptor: {
          name: 'ABDM UHI BloodStock Discovery Catalog (Simulated)',
        },
        providers: [
          {
            id: bank.hfr_id,
            descriptor: {
              name: bank.name,
              short_desc: `${bank.centre_type} · ${bank.accreditation} · ${bank.testing_tier}`,
            },
            locations: [
              {
                id: locationId,
                gps: `${bank.gps.lat},${bank.gps.lng}`,
                address: {
                  locality: bank.area,
                  street: bank.address,
                  city: 'Bengaluru',
                  state: 'Karnataka',
                  area_code: bank.pincode,
                },
              },
            ],
            categories: [
              {
                id: matchedEntry.componentCode,
                descriptor: {
                  code: matchedEntry.componentCode,
                  name: COMPONENT_LABELS[matchedEntry.componentCode],
                },
              },
            ],
            items: [
              {
                id: `${bank.id}-${matchedEntry.bloodGroupCode}-${matchedEntry.componentCode}`,
                descriptor: {
                  code: matchedEntry.bloodGroupCode,
                  name: `${BLOOD_GROUP_LABELS[matchedEntry.bloodGroupCode]} ${COMPONENT_LABELS[matchedEntry.componentCode]}`,
                },
                category_id: matchedEntry.componentCode,
                fulfillment_id: fulfillmentId,
                location_id: locationId,
                price: {
                  currency: 'INR',
                  value: String(unitFeeInr),
                },
                quantity: {
                  available: {
                    count: matchedEntry.count,
                  },
                },
                tags: {
                  blood_group: matchedEntry.bloodGroupCode,
                  blood_group_label: BLOOD_GROUP_LABELS[matchedEntry.bloodGroupCode],
                  component_code: matchedEntry.componentCode,
                  availability: matchedEntry.rawAvailability,
                  normalized_availability: normalizedAvail,
                  ...(matchedEntry.expiringWithin48hUnits !== undefined
                    ? { expiring_within_48h_units: matchedEntry.expiringWithin48hUnits }
                    : {}),
                },
              },
            ],
            fulfillments: [
              {
                id: fulfillmentId,
                type: UHI_FULFILLMENT_TYPE,
                state: {
                  descriptor: {
                    code: matchedEntry.rawAvailability,
                  },
                },
                contact: {
                  phone: bank.phone,
                },
                tags: {
                  is_24x7: String(bank.is_24x7),
                  sync_freshness: bank.sync_freshness,
                  last_synced_minutes_ago: String(bank.last_synced_minutes_ago),
                },
              },
            ],
            tags: {
              hfr_id: bank.hfr_id,
              accreditation: bank.accreditation,
              testing_tier: bank.testing_tier,
              centre_type: bank.centre_type,
              free_issue_eligible: String(bank.free_issue_eligible),
              is_simulated_facility: 'true',
            },
          },
        ],
      },
    },
  };
}

function selectBankStockMatch(
  bank: BengaluruBloodBankFixture,
  allowedMatches: readonly CompatibilityMatch[],
  intentBloodGroup: UHISearchRequest['message']['intent']['item']['descriptor']['code'],
  intentComponent: UHISearchRequest['message']['intent']['category']['descriptor']['code'],
): { entry: BengaluruBloodBankStockEntry; compatibility: CompatibilityMatch } | null {
  // Strictly filter on numeric ComponentCode first
  const componentStock = bank.stock.filter((s) => s.componentCode === intentComponent);
  if (componentStock.length === 0) {
    return null;
  }

  // Wildcard ('-1'): pick highest-stock Available standard ABO entry
  if (intentBloodGroup === '-1') {
    let bestCandidate: { entry: BengaluruBloodBankStockEntry; compatibility: CompatibilityMatch } | null =
      null;
    for (const compat of allowedMatches) {
      const found = componentStock.find(
        (s) =>
          s.bloodGroupCode === compat.bloodGroupCode &&
          normalizeAvailability(s.rawAvailability) === 'Available' &&
          s.count > 0,
      );
      if (found && (!bestCandidate || found.count > bestCandidate.entry.count)) {
        bestCandidate = { entry: found, compatibility: compat };
      }
    }
    return bestCandidate;
  }

  // 1. Prefer EXACT -> SAFE_ALTERNATIVE -> EMERGENCY_UNIVERSAL with Available stock > 0
  for (const compat of allowedMatches) {
    const availableEntry = componentStock.find(
      (s) =>
        s.bloodGroupCode === compat.bloodGroupCode &&
        normalizeAvailability(s.rawAvailability) === 'Available' &&
        s.count > 0,
    );
    if (availableEntry) {
      return { entry: availableEntry, compatibility: compat };
    }
  }

  // 2. Surface explicit NotAvailable / 'Not Available' record for the exact requested group + component
  const exactCompat = allowedMatches.find((m) => m.bloodGroupCode === intentBloodGroup);
  const explicitUnavailable = componentStock.find(
    (s) =>
      s.bloodGroupCode === intentBloodGroup &&
      normalizeAvailability(s.rawAvailability) === 'NotAvailable',
  );
  if (explicitUnavailable && exactCompat) {
    return { entry: explicitUnavailable, compatibility: exactCompat };
  }

  return null;
}

export class MockUHIAdapter implements DiscoveryAdapter {
  readonly adapterId = 'mock-uhi-bengaluru-v1';
  readonly isSimulated = true;
  readonly displayLabel = 'Simulated Dispatch Engine (MockUHIAdapter — ABDM UHI v1)';

  private readonly fixtures: readonly BengaluruBloodBankFixture[];

  constructor(fixtures: readonly BengaluruBloodBankFixture[] = BENGALURU_BLOOD_BANKS) {
    this.fixtures = fixtures;
  }

  searchStream(options: DiscoverySearchOptions): DiscoveryStreamHandle {
    const { request, requestedUnits } = options;
    const includeCompatibleFallbacks = options.includeCompatibleFallbacks ?? true;
    const transactionId = request.context.transaction_id;

    const intentBloodGroup = request.message.intent.item.descriptor.code;
    const intentComponent = request.message.intent.category.descriptor.code;
    const startLoc = request.message.intent.fulfillment.start.location;

    const allCompat = getCompatibleBloodGroups(intentBloodGroup, intentComponent);
    const allowedMatches = includeCompatibleFallbacks
      ? allCompat
      : allCompat.filter((m) => m.tier === 'EXACT');

    let cancelled = false;
    let totalResponses = 0;
    const timerHandles: Array<ReturnType<typeof setTimeout>> = [];

    for (const bank of this.fixtures) {
      let distanceKm: number | null = null;

      if (startLoc.gps) {
        const [latRaw, lngRaw] = startLoc.gps.split(',');
        const originLat = Number.parseFloat(latRaw);
        const originLng = Number.parseFloat(lngRaw);
        const radiusKm = startLoc.circle?.radius.value
          ? Number.parseFloat(startLoc.circle.radius.value)
          : 15;

        if (!Number.isFinite(originLat) || !Number.isFinite(originLng)) {
          continue;
        }
        distanceKm = haversineDistanceKm({ lat: originLat, lng: originLng }, bank.gps);
        if (distanceKm > radiusKm) {
          continue;
        }
      } else if (startLoc.state || startLoc.district) {
        if (
          (startLoc.state?.code && bank.state_code !== startLoc.state.code) ||
          (startLoc.district?.code && bank.district_code !== startLoc.district.code)
        ) {
          continue;
        }
        if (
          bank.state_code === BENGALURU_ADMIN_AREA.state_code &&
          bank.district_code === BENGALURU_ADMIN_AREA.district_code
        ) {
          distanceKm = haversineDistanceKm(BENGALURU_DEFAULT_CENTER, bank.gps);
        }
      }

      const selected = selectBankStockMatch(
        bank,
        allowedMatches,
        intentBloodGroup,
        intentComponent,
      );
      if (!selected) {
        continue;
      }

      const { entry, compatibility } = selected;
      const availability = normalizeAvailability(entry.rawAvailability);
      const expiringWithin48hUnits = entry.expiringWithin48hUnits ?? 0;
      const indicativeFeeInr = getIndicativeFeeInr(bank, entry.componentCode);
      const priorityScore = computePriorityScore({
        compatibilityTier: compatibility.tier,
        componentCode: entry.componentCode,
        indicativeUnits: entry.count,
        requestedUnits,
        availability,
        expiringWithin48hUnits,
        syncFreshness: bank.sync_freshness,
        testingTier: bank.testing_tier,
        distanceKm,
      });

      const timer = setTimeout(() => {
        if (cancelled) {
          return;
        }

        const rawOnSearch = buildMockOnSearchEnvelope(request, bank, entry);
        const enrichedResult: DiscoveredBankResult = {
          bankId: bank.id,
          hfrId: bank.hfr_id,
          bankName: bank.name,
          bank,
          providerPayload: rawOnSearch.message.catalog.providers[0],
          matchedBloodGroupCode: entry.bloodGroupCode,
          matchedComponentCode: entry.componentCode,
          compatibilityTier: compatibility.tier,
          compatibilityRationale: compatibility.clinicalRationale,
          indicativeUnits: entry.count,
          rawAvailability: entry.rawAvailability,
          availability,
          expiringWithin48hUnits,
          distanceKm,
          indicativeFeeInr,
          priorityScore,
          arrivedAtMs: bank.simulated_latency_ms,
          broadcastStatus: availability === 'Available' && entry.count > 0 ? 'QUEUED' : 'OUT_OF_STOCK',
        };

        totalResponses += 1;
        options.onResponse({
          transactionId,
          rawOnSearch,
          enrichedResult,
          elapsedMs: bank.simulated_latency_ms,
        });
      }, bank.simulated_latency_ms);

      timerHandles.push(timer);
    }

    const windowCloseTimer = setTimeout(() => {
      if (cancelled) {
        return;
      }
      options.onWindowSoftClose?.({
        transactionId,
        totalResponses,
        elapsedMs: UHI_SOFT_WINDOW_CLOSE_MS,
      });
    }, UHI_SOFT_WINDOW_CLOSE_MS);
    timerHandles.push(windowCloseTimer);

    return {
      transactionId,
      cancel: () => {
        if (cancelled) {
          return;
        }
        cancelled = true;
        for (const handle of timerHandles) {
          clearTimeout(handle);
        }
        timerHandles.length = 0;
      },
    };
  }
}
