import { getIndicativeFeeInr } from '../data/bengaluruBloodBanks';
import {
  isPlateletComponent,
  type BengaluruBloodBankFixture,
  type BroadcastStatus,
  type ClinicalChecklistItem,
  type CompatibilityTier,
  type ComponentCode,
  type DiscoveredBankResult,
  type NormalizedAvailability,
  type SoftHoldToken,
  type StockSyncFreshness,
  type TestingTier,
} from '../types/uhi';

export interface PriorityScoreParams {
  compatibilityTier: CompatibilityTier;
  componentCode: ComponentCode;
  indicativeUnits: number;
  requestedUnits: number;
  availability: NormalizedAvailability;
  expiringWithin48hUnits: number;
  syncFreshness: StockSyncFreshness;
  testingTier: TestingTier;
  distanceKm: number | null;
}

/**
 * Computes a deterministic priority rank score for a discovered blood bank.
 * Returns 0 when normalized availability is 'NotAvailable' or indicativeUnits <= 0.
 * Applies a dedicated Platelet Urgency/Expiry Boost when componentCode is a platelet
 * ('14', '20', '23') and expiringWithin48hUnits > 0 to prioritize short-shelf-life
 * (5-day) platelet bags and reduce wastage.
 */
export function computePriorityScore(params: PriorityScoreParams): number {
  if (params.availability === 'NotAvailable' || params.indicativeUnits <= 0) {
    return 0;
  }

  let score = 0;

  // 1. Clinical compatibility tier weight
  if (params.compatibilityTier === 'EXACT') {
    score += 40;
  } else if (params.compatibilityTier === 'SAFE_ALTERNATIVE') {
    score += 26;
  } else {
    score += 16;
  }

  // 2. Stock sufficiency bonus
  const targetUnits = Math.max(1, params.requestedUnits);
  if (params.indicativeUnits >= targetUnits) {
    score += 18;
  } else {
    score += 8;
  }

  // 3. Platelet Urgency / Expiry Boost (5-day platelet shelf life & wastage reduction)
  if (isPlateletComponent(params.componentCode) && params.expiringWithin48hUnits > 0) {
    score += 15 + Math.min(6, params.expiringWithin48hUnits * 2);
  }

  // 4. eRaktKosh / UHI sync freshness weight
  score += params.syncFreshness === 'LIVE_SYNC' ? 12 : 4;

  // 5. Screening tier weight (MNAT window-period safety)
  score += params.testingTier === 'MNAT' ? 8 : 3;

  // 6. Bengaluru proximity bonus
  if (params.distanceKm !== null) {
    const clampedKm = Math.max(0, Math.min(25, params.distanceKm));
    score += Math.round((25 - clampedKm) * 0.8);
  } else {
    score += 6;
  }

  return Math.round(score);
}

export function sortDiscoveredBanks(
  results: readonly DiscoveredBankResult[],
): DiscoveredBankResult[] {
  return [...results].sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) {
      return b.priorityScore - a.priorityScore;
    }

    const distA = a.distanceKm ?? Number.POSITIVE_INFINITY;
    const distB = b.distanceKm ?? Number.POSITIVE_INFINITY;
    if (distA !== distB) {
      return distA - distB;
    }

    return a.arrivedAtMs - b.arrivedAtMs;
  });
}

export interface BroadcastEngineCallbacks {
  onBankStatusChange: (bankId: string, status: BroadcastStatus, note: string) => void;
  onTick: (remainingSeconds: number) => void;
  onComplete: (summary: { confirmedBankIds: string[]; timedOut: boolean }) => void;
}

export interface StartBroadcastSessionParams extends BroadcastEngineCallbacks {
  banks: readonly DiscoveredBankResult[];
  bankBehaviors: Record<string, BengaluruBloodBankFixture['simulated_response_behavior']>;
  durationSeconds?: number;
}

export function startBroadcastSession(params: StartBroadcastSessionParams): {
  stop: () => void;
  confirmBankManually: (bankId: string) => void;
} {
  const durationSeconds = params.durationSeconds ?? 60;
  let remainingSeconds = durationSeconds;
  let active = true;

  const confirmedBankIds = new Set<string>();
  const manuallyConfirmedBankIds = new Set<string>();
  const timeoutHandles: Array<ReturnType<typeof setTimeout>> = [];
  let countdownInterval: ReturnType<typeof setInterval> | null = null;

  const clearAllTimers = () => {
    for (const handle of timeoutHandles) {
      clearTimeout(handle);
    }
    timeoutHandles.length = 0;
    if (countdownInterval !== null) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
  };

  params.banks.forEach((entry, index) => {
    const bankId = entry.bankId;
    if (entry.availability === 'NotAvailable' || entry.indicativeUnits <= 0) {
      params.onBankStatusChange(
        bankId,
        'OUT_OF_STOCK',
        'Indicative UHI stock is 0 — skipped counter ping',
      );
      return;
    }

    // Immediate parallel ping at t = 0s
    params.onBankStatusChange(
      bankId,
      'PINGING',
      'Dispatching parallel UHI emergency ping to blood bank counter',
    );

    const ringDelayMs = 1600 + (index % 3) * 450; // ~1.6s - 2.5s
    const ringTimer = setTimeout(() => {
      if (!active || manuallyConfirmedBankIds.has(bankId)) {
        return;
      }
      params.onBankStatusChange(
        bankId,
        'RINGING_COUNTER',
        'Ringing 24x7 blood issue counter for physical cross-match stock check',
      );
    }, ringDelayMs);
    timeoutHandles.push(ringTimer);

    const behavior =
      params.bankBehaviors[bankId] ??
      params.bankBehaviors[entry.hfrId] ??
      entry.bank.simulated_response_behavior;

    let terminalDelayMs: number;
    let terminalStatus: BroadcastStatus;
    let terminalNote: string;

    switch (behavior) {
      case 'CONFIRM_FAST':
        terminalDelayMs = 4400 + (index % 2) * 600; // ~4.4s - 5.0s
        terminalStatus = 'CONFIRMED';
        terminalNote =
          'Blood bank counter confirmed physical cross-match stock — 20-min soft hold available';
        break;
      case 'CONFIRM_SLOW':
        terminalDelayMs = 9600 + (index % 3) * 800; // ~9.6s - 11.2s
        terminalStatus = 'CONFIRMED';
        terminalNote =
          'Counter verified stock after manual register check — 20-min soft hold available';
        break;
      case 'OUT_OF_STOCK_ON_CALL':
        terminalDelayMs = 6800; // ~6.8s
        terminalStatus = 'OUT_OF_STOCK';
        terminalNote = 'Stale daily sync — counter confirmed units were just issued';
        break;
      case 'NO_ANSWER':
        terminalDelayMs = 18_000; // 18s
        terminalStatus = 'NO_ANSWER';
        terminalNote = 'No counter pickup after 18s — try direct phone call';
        break;
    }

    const terminalTimer = setTimeout(() => {
      if (!active || manuallyConfirmedBankIds.has(bankId)) {
        return;
      }
      if (terminalStatus === 'CONFIRMED') {
        confirmedBankIds.add(bankId);
      }
      params.onBankStatusChange(bankId, terminalStatus, terminalNote);
    }, terminalDelayMs);
    timeoutHandles.push(terminalTimer);
  });

  // Emit initial countdown value and start 1-second interval down to 0
  params.onTick(remainingSeconds);

  countdownInterval = setInterval(() => {
    if (!active) {
      return;
    }
    remainingSeconds -= 1;
    params.onTick(Math.max(0, remainingSeconds));

    if (remainingSeconds <= 0) {
      active = false;
      clearAllTimers();
      params.onComplete({
        confirmedBankIds: Array.from(confirmedBankIds),
        timedOut: true,
      });
    }
  }, 1000);

  return {
    stop: () => {
      if (!active) {
        return;
      }
      active = false;
      clearAllTimers();
    },
    confirmBankManually: (bankId: string) => {
      if (!active) {
        return;
      }
      manuallyConfirmedBankIds.add(bankId);
      confirmedBankIds.add(bankId);
      params.onBankStatusChange(
        bankId,
        'CONFIRMED',
        'Manually verified via direct phone call — 20-min soft hold available',
      );
    },
  };
}

export function buildClinicalChecklist(componentCode: ComponentCode): ClinicalChecklistItem[] {
  const checklist: ClinicalChecklistItem[] = [
    {
      id: 'requisition-sample',
      required: true,
      label:
        "Signed doctor's blood requisition form and patient cross-match blood sample (EDTA/plain vials).",
    },
    {
      id: 'cold-chain',
      required: true,
      label:
        'Insulated cold-chain carrier box (for RBCs/FFP) or approved room-temp agitator/transport container (for Platelets).',
    },
  ];

  if (componentCode === '14') {
    checklist.push({
      id: 'sdp-replacement-advisory',
      required: false,
      conditionalAdvisory: true,
      label:
        'Replacement-Donor Advisory (SDP Only): Emergency apheresis platelet prep may require a screened replacement donor on standby—confirm with the counter during pickup.',
    });
  }

  return checklist;
}

function generateDeterministicHoldSuffix(seed: string): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let code = '';
  let unsigned = hash >>> 0;
  for (let i = 0; i < 4; i += 1) {
    code += alphabet[unsigned % alphabet.length];
    unsigned = Math.floor(unsigned / alphabet.length);
  }
  return code;
}

export function createSoftHoldToken(params: {
  transactionId: string;
  bank: DiscoveredBankResult;
  fixture: BengaluruBloodBankFixture;
  unitsHeld: number;
  now?: Date;
}): SoftHoldToken {
  const createdAt = params.now ?? new Date();
  const HOLD_DURATION_MS = 20 * 60 * 1000; // 1,200,000 ms (20 minutes)
  const expiresAt = new Date(createdAt.getTime() + HOLD_DURATION_MS);

  const suffix = generateDeterministicHoldSuffix(
    `${params.transactionId}:${params.fixture.id}:${params.bank.matchedComponentCode}:${createdAt.getTime()}`,
  );
  const tokenId = `RP-BLR-${suffix}`;

  const estimatedFeeInr = getIndicativeFeeInr(params.fixture, params.bank.matchedComponentCode);
  const safeUnits = Math.max(1, params.unitsHeld);
  const showSdpReplacementAdvisory = params.bank.matchedComponentCode === '14';

  return {
    tokenId,
    transactionId: params.transactionId,
    createdAtIso: createdAt.toISOString(),
    expiresAtIso: expiresAt.toISOString(),
    holdDurationMinutes: 20,
    isSimulatedHold: true,
    bankId: params.fixture.id,
    bankName: params.fixture.name,
    hfrId: params.fixture.hfr_id,
    bankArea: params.fixture.area,
    bankAddress: params.fixture.address,
    bankPhone: params.fixture.phone,
    bankGps: params.fixture.gps,
    bloodGroupCode: params.bank.matchedBloodGroupCode,
    componentCode: params.bank.matchedComponentCode,
    compatibilityTier: params.bank.compatibilityTier,
    unitsHeld: safeUnits,
    estimatedFeeInr,
    estimatedTotalFeeInr: estimatedFeeInr * safeUnits,
    freeIssueEligible: params.fixture.free_issue_eligible,
    feePolicyNote: params.fixture.fee_policy.policy_note,
    showSdpReplacementAdvisory,
    checklist: buildClinicalChecklist(params.bank.matchedComponentCode),
  };
}
