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
    badgeClass: 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]',
  },
  SAFE_ALTERNATIVE: {
    title: 'Safe Clinical Alternative',
    badgeClass: 'bg-[#F7F6F2] text-[#111827] border border-[#E5E7EB]',
  },
  EMERGENCY_UNIVERSAL: {
    title: 'Emergency Universal Fallback',
    badgeClass: 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]',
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
      className="rounded-2xl border border-[#E5E7EB] bg-white divide-y divide-[#E5E7EB] shadow-[0_1px_3px_rgba(17,24,39,0.04)]"
    >
      <div className="p-3.5 space-y-1.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#047857] shrink-0" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-[#111827]">
            Compatibility Guide · {BLOOD_GROUP_LABELS[recipientGroup]} ·{' '}
            {COMPONENT_LABELS[componentCode]}
          </h2>
        </div>
        <p className="text-xs text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-2.5 py-2 leading-relaxed">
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
                className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
              >
                {meta.title}
              </span>
              <ul className="space-y-1.5">
                {groupMatches.map((m) => (
                  <li
                    key={`${tier}-${m.bloodGroupCode}`}
                    className="flex items-start gap-2 text-xs text-[#4B5563]"
                  >
                    <span className="shrink-0 rounded-md bg-[#F7F6F2] border border-[#E5E7EB] px-2 py-0.5 font-mono font-semibold text-[#111827] tabular-nums">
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
