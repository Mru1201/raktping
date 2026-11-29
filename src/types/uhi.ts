export const UHI_DOMAIN = 'nic2008:86906' as const;
export const UHI_CORE_VERSION = '0.7.1' as const;
export const UHI_FULFILLMENT_TYPE = 'BloodStock' as const;

export type BloodGroupCode =
  | '11'
  | '12'
  | '13'
  | '14'
  | '15'
  | '16'
  | '17'
  | '18'
  | '22'
  | '23'
  | '-1';

export type ComponentCode =
  | '11'
  | '12'
  | '13'
  | '14'
  | '20'
  | '23'
  | '28'
  | '29'
  | '30';

export const ALL_BLOOD_GROUP_CODES: readonly BloodGroupCode[] = [
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '17',
  '18',
  '22',
  '23',
  '-1',
] as const;

export const ALL_COMPONENT_CODES: readonly ComponentCode[] = [
  '11',
  '12',
  '13',
  '14',
  '20',
  '23',
  '28',
  '29',
  '30',
] as const;

export const BLOOD_GROUP_LABELS: Record<BloodGroupCode, string> = {
  '11': 'A+Ve',
  '12': 'A-Ve',
  '13': 'B+Ve',
  '14': 'B-Ve',
  '15': 'O+Ve',
  '16': 'O-Ve',
  '17': 'AB+Ve',
  '18': 'AB-Ve',
  '22': 'Oh+Ve',
  '23': 'Oh-Ve',
  '-1': 'All Groups',
};

export const COMPONENT_LABELS: Record<ComponentCode, string> = {
  '11': 'Whole Blood',
  '12': 'PRBC',
  '13': 'FFP',
  '14': 'Single Donor Platelet (SDP)',
  '20': 'Platelet Concentrate',
  '23': 'Random Donor Platelets (RDP)',
  '28': 'SAGM PRBC',
  '29': 'Irradiated RBC',
  '30': 'Leukoreduced RBC',
};

export type RawUHIAvailability = 'Available' | 'NotAvailable' | 'Not Available';
export type NormalizedAvailability = 'Available' | 'NotAvailable';

export function normalizeAvailability(raw: RawUHIAvailability): NormalizedAvailability {
  if (raw === 'Available') {
    return 'Available';
  }
  return 'NotAvailable';
}

export function isPlateletComponent(code: ComponentCode): boolean {
  return code === '14' || code === '20' || code === '23';
}

// --- ABDM UHI v1 /search and /on_search Protocol Contracts ---

export type UHIAction = 'search' | 'on_search';

export interface UHIContext {
  domain: typeof UHI_DOMAIN;
  country: 'IND';
  city: string;
  action: UHIAction;
  core_version: typeof UHI_CORE_VERSION;
  consumer_id: string;
  consumer_uri: string;
  provider_id?: string;
  provider_uri?: string;
  message_id: string;
  transaction_id: string;
  timestamp: string;
  ttl?: string;
}

export interface UHIGeoSearchLocation {
  mode: 'GPS_RADIUS';
  lat: number;
  lng: number;
  radius_km: number;
  gps?: string;
  label?: string;
}

export interface UHIAdminSearchLocation {
  mode: 'STATE_DISTRICT';
  state_code: string;
  district_code: string;
  state_name?: string;
  district_name?: string;
}

export type UHISearchLocation = UHIGeoSearchLocation | UHIAdminSearchLocation;

export interface UHISearchRequest {
  context: UHIContext;
  message: {
    intent: {
      item: {
        descriptor: {
          code: BloodGroupCode;
          name?: string;
        };
      };
      category: {
        descriptor: {
          code: ComponentCode;
          name?: string;
        };
      };
      fulfillment: {
        type: typeof UHI_FULFILLMENT_TYPE;
        start: {
          location: {
            gps?: string;
            circle?: {
              radius: {
                type: 'CONSTANT';
                value: string;
                unit: 'km';
              };
            };
            state?: { code: string; name?: string };
            district?: { code: string; name?: string };
          };
        };
        tags?: {
          units_requested?: string;
          urgency?: UrgencyLevel;
          location_mode?: 'GPS_RADIUS' | 'STATE_DISTRICT';
        };
      };
    };
  };
}

// --- Bengaluru 2026 Regulatory & Facility Metadata ---

export type AccreditationTier = 'NABH' | 'NQAS';
export type TestingTier = 'MNAT' | 'ELISA';
export type CentreType = 'Govt' | 'Charitable/Vol' | 'Private';
export type StockSyncFreshness = 'LIVE_SYNC' | 'DAILY_SYNC';

export interface NBTCFeePolicy {
  whole_blood_inr: number;
  prbc_inr: number;
  ffp_inr: number;
  rdp_inr: number;
  sdp_inr: number;
  nat_testing_surcharge_inr: number;
  policy_note: string;
}

export interface BengaluruBloodBankStockEntry {
  bloodGroupCode: Exclude<BloodGroupCode, '-1'>;
  componentCode: ComponentCode;
  count: number;
  rawAvailability: RawUHIAvailability;
  expiringWithin48hUnits?: number;
}

export type SimulatedResponseBehavior =
  | 'CONFIRM_FAST'
  | 'CONFIRM_SLOW'
  | 'OUT_OF_STOCK_ON_CALL'
  | 'NO_ANSWER';

export interface BengaluruBloodBankFixture {
  id: string;
  hfr_id: string;
  name: string;
  area: string;
  address: string;
  pincode: string;
  gps: { lat: number; lng: number };
  state_code: string;
  district_code: string;
  phone: string;
  is_simulated_facility: true;
  accreditation: AccreditationTier;
  testing_tier: TestingTier;
  centre_type: CentreType;
  fee_policy: NBTCFeePolicy;
  free_issue_eligible: boolean;
  sync_freshness: StockSyncFreshness;
  last_synced_minutes_ago: number;
  is_24x7: boolean;
  simulated_latency_ms: number;
  simulated_response_behavior: SimulatedResponseBehavior;
  stock: BengaluruBloodBankStockEntry[];
}

export interface UHICategory {
  id: ComponentCode;
  descriptor: {
    code: ComponentCode;
    name: string;
  };
}

export interface UHIItem {
  id: string;
  descriptor: {
    code: Exclude<BloodGroupCode, '-1'>;
    name: string;
  };
  category_id: ComponentCode;
  fulfillment_id: string;
  location_id?: string;
  price?: {
    currency: 'INR';
    value: string;
  };
  quantity: {
    available: {
      count: number;
    };
  };
  tags: {
    blood_group: Exclude<BloodGroupCode, '-1'>;
    blood_group_label: string;
    component_code: ComponentCode;
    availability: RawUHIAvailability;
    normalized_availability: NormalizedAvailability;
    expiring_within_48h_units?: number;
    last_updated?: string;
  };
}

export interface UHIFulfillment {
  id: string;
  type: typeof UHI_FULFILLMENT_TYPE;
  state: {
    descriptor: {
      code: RawUHIAvailability;
    };
  };
  contact?: {
    phone: string;
  };
  tags?: {
    is_24x7?: string;
    sync_freshness?: StockSyncFreshness;
    last_synced_minutes_ago?: string;
  };
}

export interface UHIProvider {
  id: string;
  descriptor: {
    name: string;
    short_desc?: string;
  };
  locations: Array<{
    id: string;
    gps: string;
    address: {
      locality: string;
      street: string;
      city: string;
      state: string;
      area_code: string;
    };
  }>;
  categories: UHICategory[];
  fulfillments: UHIFulfillment[];
  items: UHIItem[];
  tags?: {
    hfr_id: string;
    accreditation: AccreditationTier;
    testing_tier: TestingTier;
    centre_type: CentreType;
    free_issue_eligible: string;
    is_simulated_facility: 'true';
  };
}

export interface UHIOnSearchResponse {
  context: UHIContext;
  message: {
    catalog: {
      descriptor: {
        name: string;
      };
      providers: UHIProvider[];
    };
  };
}

// --- Layer 2 / Dispatch Pipeline Contracts ---

export type SupportedLanguage = 'en-IN' | 'kn-IN' | 'hi-IN' | 'ta-IN' | 'code-switched';
export type UrgencyLevel = 'CRITICAL_NOW' | 'URGENT_2H' | 'STANDARD';

export interface ParsedVoiceRequest {
  rawTranscript: string;
  normalizedTranscript: string;
  bloodGroupCode: BloodGroupCode | null;
  componentCode: ComponentCode;
  componentWasDefaulted: boolean;
  units: number;
  urgency: UrgencyLevel;
  detectedLanguage: SupportedLanguage;
  locationHint: string | null;
  confidence: number;
  needsClarification: boolean;
  warnings: string[];
}

export type CompatibilityTier = 'EXACT' | 'SAFE_ALTERNATIVE' | 'EMERGENCY_UNIVERSAL';

export interface CompatibilityMatch {
  bloodGroupCode: Exclude<BloodGroupCode, '-1'>;
  componentCode: ComponentCode;
  tier: CompatibilityTier;
  clinicalRationale: string;
  requiresCrossmatchNote?: string;
}

export type BroadcastStatus =
  | 'QUEUED'
  | 'PINGING'
  | 'RINGING_COUNTER'
  | 'CONFIRMED'
  | 'OUT_OF_STOCK'
  | 'NO_ANSWER';

export interface DiscoveredBankResult {
  bankId: string;
  hfrId: string;
  bankName: string;
  bank: BengaluruBloodBankFixture;
  providerPayload: UHIProvider;
  matchedBloodGroupCode: Exclude<BloodGroupCode, '-1'>;
  matchedComponentCode: ComponentCode;
  compatibilityTier: CompatibilityTier;
  compatibilityRationale: string;
  indicativeUnits: number;
  rawAvailability: RawUHIAvailability;
  availability: NormalizedAvailability;
  expiringWithin48hUnits: number;
  distanceKm: number | null;
  indicativeFeeInr: number;
  priorityScore: number;
  arrivedAtMs: number;
  broadcastStatus: BroadcastStatus;
  statusNote?: string;
}

export interface ClinicalChecklistItem {
  id: string;
  label: string;
  required: boolean;
  conditionalAdvisory?: boolean;
}

export interface SoftHoldToken {
  tokenId: string;
  transactionId: string;
  createdAtIso: string;
  expiresAtIso: string;
  holdDurationMinutes: number;
  isSimulatedHold: true;
  bankId: string;
  bankName: string;
  hfrId: string;
  bankArea: string;
  bankAddress: string;
  bankPhone: string;
  bankGps: { lat: number; lng: number };
  bloodGroupCode: Exclude<BloodGroupCode, '-1'>;
  componentCode: ComponentCode;
  compatibilityTier: CompatibilityTier;
  unitsHeld: number;
  estimatedFeeInr: number;
  estimatedTotalFeeInr: number;
  freeIssueEligible: boolean;
  feePolicyNote: string;
  showSdpReplacementAdvisory: boolean;
  checklist: ClinicalChecklistItem[];
}
