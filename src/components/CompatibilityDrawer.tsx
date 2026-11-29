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
    badgeClass: 'bg-emerald-950 text-emerald-200 border border-emerald-500/40',
  },
  SAFE_ALTERNATIVE: {
    title: 'Safe Clinical Alternative',
    badgeClass: 'bg-sky-950 text-sky-200 border border-sky-500/40',
  },
  EMERGENCY_UNIVERSAL: {
    title: 'Emergency Universal Fallback',
    badgeClass: 'bg-amber-950 text-amber-200 border border-amber-500/40',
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
      className="rounded-2xl border border-slate-800 bg-slate-900 divide-y divide-slate-800"
    >
      <div className="p-3.5 space-y-1.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <h2 className="text-xs font-bold text-slate-100">
            Clinical Compatibility Matrix — {BLOOD_GROUP_LABELS[recipientGroup]} •{' '}
            {COMPONENT_LABELS[componentCode]}
          </h2>
        </div>
        <p className="text-xs text-amber-200 leading-relaxed">{disclaimer}</p>
      </div>

      <div className="p-3.5 space-y-3">
        {tiers.map((tier) => {
          const groupMatches = matches.filter((m) => m.tier === tier);
          if (groupMatches.length === 0) return null;
          const meta = TIER_META[tier];

          return (
            <div key={tier} className="space-y-1.5">
              <span
                className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
              >
                {meta.title}
              </span>
              <ul className="space-y-1.5">
                {groupMatches.map((m) => (
                  <li
                    key={`${tier}-${m.bloodGroupCode}`}
                    className="flex items-start gap-2 text-xs text-slate-200"
                  >
                    <span className="shrink-0 rounded-md bg-slate-950 border border-slate-800 px-2 py-0.5 font-mono font-bold text-slate-100 tabular-nums">
                      {BLOOD_GROUP_LABELS[m.bloodGroupCode]} ({m.bloodGroupCode})
                    </span>
                    <span className="text-slate-300 leading-snug">{m.clinicalRationale}</span>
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
