import { useMemo } from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  getClinicalSafetyDisclaimer,
  getCompatibleBloodGroups,
} from '../engine/compatibility';
import {
  BLOOD_GROUP_LABELS,
  COMPONENT_LABELS,
  type BloodGroupCode,
  type CompatibilityTier,
  type ComponentCode,
} from '../types/uhi';

interface CompatibilityDrawerProps {
  recipientGroup: BloodGroupCode;
  componentCode: ComponentCode;
  isOpen: boolean;
}

const TIER_META: Record<
  CompatibilityTier,
  { title: string; badgeClass: string }
> = {
  EXACT: {
    title: 'Exact Match',
    badgeClass: 'bg-verified-surface text-on-verified-surface border border-verified-border',
  },
  SAFE_ALTERNATIVE: {
    title: 'Safe Clinical Alternative',
    badgeClass: 'bg-surface-muted text-on-surface-muted border border-border-subtle',
  },
  EMERGENCY_UNIVERSAL: {
    title: 'Emergency Universal Fallback',
    badgeClass: 'bg-calling-surface text-on-calling-surface border border-calling-border',
  },
};

export function CompatibilityDrawer({
  recipientGroup,
  componentCode,
  isOpen,
}: CompatibilityDrawerProps) {
  const matches = useMemo(
    () => getCompatibleBloodGroups(recipientGroup, componentCode),
    [recipientGroup, componentCode],
  );
  const disclaimer = useMemo(
    () => getClinicalSafetyDisclaimer(recipientGroup, componentCode),
    [recipientGroup, componentCode],
  );

  if (!isOpen) {
    return null;
  }

  const tiers: CompatibilityTier[] = ['EXACT', 'SAFE_ALTERNATIVE', 'EMERGENCY_UNIVERSAL'];

  return (
    <section
      aria-label="Clinical blood compatibility matrix"
      className="rounded-2xl border border-border-subtle bg-surface-card divide-y divide-border-subtle shadow-breeze-card"
    >
      <div className="p-3.5 space-y-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-verified shrink-0" aria-hidden="true" />
          <h2 className="font-title text-xs font-bold text-text-primary">
            Compatibility Guide · {BLOOD_GROUP_LABELS[recipientGroup]} ·{' '}
            {COMPONENT_LABELS[componentCode]}
          </h2>
        </div>
        <p className="text-xs text-on-calling-surface bg-calling-surface border border-calling-border rounded-xl px-3 py-2 leading-relaxed">
          {disclaimer}
        </p>
      </div>

      <div className="p-3.5 space-y-3">
        {tiers.map((tier) => {
          const groupMatches = matches.filter((m) => m.tier === tier);
          if (groupMatches.length === 0) return null;
          const meta = TIER_META[tier];

          return (
            <div key={tier} className="space-y-1.5">
              <span
                className={`inline-block rounded-full px-2.5 py-0.5 font-label text-label-sm ${meta.badgeClass}`}
              >
                {meta.title}
              </span>
              <ul className="space-y-1.5">
                {groupMatches.map((m) => (
                  <li
                    key={`${tier}-${m.bloodGroupCode}`}
                    className="flex items-start gap-2 text-xs text-text-secondary"
                  >
                    <span className="shrink-0 rounded-md bg-surface-muted border border-border-subtle px-2 py-0.5 font-mono font-bold text-text-primary tabular-nums">
                      {BLOOD_GROUP_LABELS[m.bloodGroupCode]} ({m.bloodGroupCode})
                    </span>
                    <span className="leading-snug">{m.clinicalRationale}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
