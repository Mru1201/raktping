import {
  BLOOD_GROUP_LABELS,
  COMPONENT_LABELS,
  isPlateletComponent,
  type BloodGroupCode,
  type CompatibilityMatch,
  type CompatibilityTier,
  type ComponentCode,
} from '../types/uhi';

type SpecificBloodGroup = Exclude<BloodGroupCode, '-1'>;

const STANDARD_ABO_GROUPS: readonly SpecificBloodGroup[] = [
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '17',
  '18',
] as const;

const CROSSMATCH_NOTE =
  'Mandatory pre-transfusion major cross-match and bedside patient ID verification required before issue.';

function makeMatch(
  bloodGroupCode: SpecificBloodGroup,
  componentCode: ComponentCode,
  tier: CompatibilityTier,
  clinicalRationale: string,
  requiresCrossmatchNote?: string,
): CompatibilityMatch {
  return {
    bloodGroupCode,
    componentCode,
    tier,
    clinicalRationale,
    ...(requiresCrossmatchNote ? { requiresCrossmatchNote } : {}),
  };
}

function getRbcCompatibleGroups(
  recipientGroup: SpecificBloodGroup,
  componentCode: ComponentCode,
): CompatibilityMatch[] {
  const compName = COMPONENT_LABELS[componentCode];

  switch (recipientGroup) {
    case '11': // A+Ve
      return [
        makeMatch('11', componentCode, 'EXACT', `Exact ABO/Rh match (A+Ve) for ${compName}.`, CROSSMATCH_NOTE),
        makeMatch('12', componentCode, 'SAFE_ALTERNATIVE', `ABO-identical RhD-negative (A-Ve) ${compName} safe for A+Ve recipient.`, CROSSMATCH_NOTE),
        makeMatch('15', componentCode, 'SAFE_ALTERNATIVE', `Group O RhD-positive (O+Ve) ${compName} lacks A/B antigens; safe for A+Ve recipient.`, CROSSMATCH_NOTE),
        makeMatch('16', componentCode, 'EMERGENCY_UNIVERSAL', `Universal emergency RBC donor (O-Ve) for standard ABO recipients.`, CROSSMATCH_NOTE),
      ];
    case '12': // A-Ve
      return [
        makeMatch('12', componentCode, 'EXACT', `Exact ABO/RhD-negative match (A-Ve) for ${compName}.`, CROSSMATCH_NOTE),
        makeMatch('16', componentCode, 'EMERGENCY_UNIVERSAL', `Universal RhD-negative RBC donor (O-Ve) for A-Ve recipient.`, CROSSMATCH_NOTE),
      ];
    case '13': // B+Ve
      return [
        makeMatch('13', componentCode, 'EXACT', `Exact ABO/Rh match (B+Ve) for ${compName}.`, CROSSMATCH_NOTE),
        makeMatch('14', componentCode, 'SAFE_ALTERNATIVE', `ABO-identical RhD-negative (B-Ve) ${compName} safe for B+Ve recipient.`, CROSSMATCH_NOTE),
        makeMatch('15', componentCode, 'SAFE_ALTERNATIVE', `Group O RhD-positive (O+Ve) ${compName} lacks A/B antigens; safe for B+Ve recipient.`, CROSSMATCH_NOTE),
        makeMatch('16', componentCode, 'EMERGENCY_UNIVERSAL', `Universal emergency RBC donor (O-Ve) for standard ABO recipients.`, CROSSMATCH_NOTE),
      ];
    case '14': // B-Ve
      return [
        makeMatch('14', componentCode, 'EXACT', `Exact ABO/RhD-negative match (B-Ve) for ${compName}.`, CROSSMATCH_NOTE),
        makeMatch('16', componentCode, 'EMERGENCY_UNIVERSAL', `Universal RhD-negative RBC donor (O-Ve) for B-Ve recipient.`, CROSSMATCH_NOTE),
      ];
    case '15': // O+Ve
      return [
        makeMatch('15', componentCode, 'EXACT', `Exact ABO/Rh match (O+Ve) for ${compName}.`, CROSSMATCH_NOTE),
        makeMatch('16', componentCode, 'EMERGENCY_UNIVERSAL', `ABO-identical RhD-negative (O-Ve) ${compName} safe for O+Ve recipient.`, CROSSMATCH_NOTE),
      ];
    case '16': // O-Ve
      return [
        makeMatch(
          '16',
          componentCode,
          'EXACT',
          `O-Negative (O-Ve) recipients carry anti-A and anti-B and require RhD-negative O-Ve ${compName} ONLY.`,
          CROSSMATCH_NOTE,
        ),
      ];
    case '17': // AB+Ve
      return [
        makeMatch('17', componentCode, 'EXACT', `Exact ABO/Rh match (AB+Ve) for ${compName}.`, CROSSMATCH_NOTE),
        makeMatch('18', componentCode, 'SAFE_ALTERNATIVE', `ABO-identical RhD-negative (AB-Ve) ${compName} safe for AB+Ve recipient.`, CROSSMATCH_NOTE),
        makeMatch('11', componentCode, 'SAFE_ALTERNATIVE', `Compatible A+Ve ${compName} for AB+Ve universal RBC recipient.`, CROSSMATCH_NOTE),
        makeMatch('12', componentCode, 'SAFE_ALTERNATIVE', `Compatible A-Ve ${compName} for AB+Ve universal RBC recipient.`, CROSSMATCH_NOTE),
        makeMatch('13', componentCode, 'SAFE_ALTERNATIVE', `Compatible B+Ve ${compName} for AB+Ve universal RBC recipient.`, CROSSMATCH_NOTE),
        makeMatch('14', componentCode, 'SAFE_ALTERNATIVE', `Compatible B-Ve ${compName} for AB+Ve universal RBC recipient.`, CROSSMATCH_NOTE),
        makeMatch('15', componentCode, 'SAFE_ALTERNATIVE', `Compatible O+Ve ${compName} for AB+Ve universal RBC recipient.`, CROSSMATCH_NOTE),
        makeMatch('16', componentCode, 'EMERGENCY_UNIVERSAL', `Universal emergency RBC donor (O-Ve) for AB+Ve recipient.`, CROSSMATCH_NOTE),
      ];
    case '18': // AB-Ve
      return [
        makeMatch('18', componentCode, 'EXACT', `Exact ABO/RhD-negative match (AB-Ve) for ${compName}.`, CROSSMATCH_NOTE),
        makeMatch('12', componentCode, 'SAFE_ALTERNATIVE', `RhD-negative A-Ve ${compName} safe for AB-Ve recipient.`, CROSSMATCH_NOTE),
        makeMatch('14', componentCode, 'SAFE_ALTERNATIVE', `RhD-negative B-Ve ${compName} safe for AB-Ve recipient.`, CROSSMATCH_NOTE),
        makeMatch('16', componentCode, 'EMERGENCY_UNIVERSAL', `Universal RhD-negative RBC donor (O-Ve) for AB-Ve recipient.`, CROSSMATCH_NOTE),
      ];
    case '22': // Oh+Ve (Bombay Rh+)
      return [
        makeMatch(
          '22',
          componentCode,
          'EXACT',
          'Bombay (Oh+Ve) exact match. Bombay (Oh) patients have potent anti-H antibodies and CANNOT receive O-Negative or standard ABO blood.',
          'Mandatory 37°C IAT cross-match and anti-H verification by Blood Bank Medical Officer.',
        ),
        makeMatch(
          '23',
          componentCode,
          'SAFE_ALTERNATIVE',
          'Bombay RhD-negative (Oh-Ve) donor safe for Oh+Ve recipient. Bombay (Oh) patients have anti-H antibodies and CANNOT receive O-Negative or standard ABO blood.',
          'Mandatory 37°C IAT cross-match and anti-H verification by Blood Bank Medical Officer.',
        ),
      ];
    case '23': // Oh-Ve (Bombay Rh-)
      return [
        makeMatch(
          '23',
          componentCode,
          'EXACT',
          'Bombay RhD-negative (Oh-Ve) ONLY. Bombay (Oh) patients have potent anti-H antibodies and CANNOT receive O-Negative, Oh+Ve, or standard ABO blood.',
          'Mandatory 37°C IAT cross-match and Rare Donor Registry verification by Blood Bank Medical Officer.',
        ),
      ];
  }
}

function getWholeBloodCompatibleGroups(recipientGroup: SpecificBloodGroup): CompatibilityMatch[] {
  const wbNote =
    'Whole Blood requires strict ABO-identical matching (donor plasma contains anti-A/anti-B) and full major/minor cross-match verification.';

  switch (recipientGroup) {
    case '11':
      return [
        makeMatch('11', '11', 'EXACT', 'ABO/Rh-identical (A+Ve) Whole Blood; Whole Blood requires ABO-identical matching and cross-match verification.', wbNote),
        makeMatch('12', '11', 'SAFE_ALTERNATIVE', 'ABO-identical RhD-negative (A-Ve) Whole Blood for A+Ve recipient; cross-match verification required.', wbNote),
      ];
    case '12':
      return [
        makeMatch('12', '11', 'EXACT', 'ABO/Rh-identical (A-Ve) Whole Blood ONLY; Whole Blood requires ABO-identical matching and cross-match verification.', wbNote),
      ];
    case '13':
      return [
        makeMatch('13', '11', 'EXACT', 'ABO/Rh-identical (B+Ve) Whole Blood; Whole Blood requires ABO-identical matching and cross-match verification.', wbNote),
        makeMatch('14', '11', 'SAFE_ALTERNATIVE', 'ABO-identical RhD-negative (B-Ve) Whole Blood for B+Ve recipient; cross-match verification required.', wbNote),
      ];
    case '14':
      return [
        makeMatch('14', '11', 'EXACT', 'ABO/Rh-identical (B-Ve) Whole Blood ONLY; Whole Blood requires ABO-identical matching and cross-match verification.', wbNote),
      ];
    case '15':
      return [
        makeMatch('15', '11', 'EXACT', 'ABO/Rh-identical (O+Ve) Whole Blood; Whole Blood requires ABO-identical matching and cross-match verification.', wbNote),
        makeMatch('16', '11', 'SAFE_ALTERNATIVE', 'ABO-identical RhD-negative (O-Ve) Whole Blood for O+Ve recipient; cross-match verification required.', wbNote),
      ];
    case '16':
      return [
        makeMatch('16', '11', 'EXACT', 'ABO/Rh-identical (O-Ve) Whole Blood ONLY; Whole Blood requires ABO-identical matching and cross-match verification.', wbNote),
      ];
    case '17':
      return [
        makeMatch('17', '11', 'EXACT', 'ABO/Rh-identical (AB+Ve) Whole Blood; Whole Blood requires ABO-identical matching and cross-match verification.', wbNote),
        makeMatch('18', '11', 'SAFE_ALTERNATIVE', 'ABO-identical RhD-negative (AB-Ve) Whole Blood for AB+Ve recipient; cross-match verification required.', wbNote),
      ];
    case '18':
      return [
        makeMatch('18', '11', 'EXACT', 'ABO/Rh-identical (AB-Ve) Whole Blood ONLY; Whole Blood requires ABO-identical matching and cross-match verification.', wbNote),
      ];
    case '22':
      return [
        makeMatch('22', '11', 'EXACT', 'Bombay (Oh+Ve) identical Whole Blood ONLY. Anti-H antibodies prohibit O-Negative or standard ABO Whole Blood.', wbNote),
        makeMatch('23', '11', 'SAFE_ALTERNATIVE', 'Bombay RhD-negative (Oh-Ve) Whole Blood for Oh+Ve recipient. Anti-H antibodies prohibit O-Negative or standard ABO blood.', wbNote),
      ];
    case '23':
      return [
        makeMatch('23', '11', 'EXACT', 'Bombay RhD-negative (Oh-Ve) Whole Blood ONLY. Anti-H antibodies prohibit O-Negative or standard ABO Whole Blood.', wbNote),
      ];
  }
}

function getPlasmaCompatibleGroups(recipientGroup: SpecificBloodGroup): CompatibilityMatch[] {
  const ffpNote =
    'FFP compatibility is governed by donor plasma antibodies (reverse of RBC rules; AB is universal plasma donor). Verify ABO group prior to thawing.';

  switch (recipientGroup) {
    case '17': // AB+Ve
      return [
        makeMatch('17', '13', 'EXACT', 'Exact AB+Ve FFP; AB recipients can ONLY receive AB plasma (lacks anti-A and anti-B).', ffpNote),
        makeMatch('18', '13', 'SAFE_ALTERNATIVE', 'AB-Ve FFP lacks anti-A and anti-B antibodies; safe for AB+Ve recipient.', ffpNote),
      ];
    case '18': // AB-Ve
      return [
        makeMatch('18', '13', 'EXACT', 'Exact AB-Ve FFP; AB recipients can ONLY receive AB plasma (lacks anti-A and anti-B).', ffpNote),
        makeMatch('17', '13', 'SAFE_ALTERNATIVE', 'AB+Ve FFP lacks anti-A and anti-B antibodies; safe for AB-Ve plasma transfusion.', ffpNote),
      ];
    case '11': // A+Ve
      return [
        makeMatch('11', '13', 'EXACT', 'Exact A+Ve FFP match.', ffpNote),
        makeMatch('12', '13', 'SAFE_ALTERNATIVE', 'ABO-identical A-Ve FFP safe for A+Ve recipient.', ffpNote),
        makeMatch('17', '13', 'EMERGENCY_UNIVERSAL', 'Universal plasma donor AB+Ve FFP (no anti-A/anti-B).', ffpNote),
        makeMatch('18', '13', 'EMERGENCY_UNIVERSAL', 'Universal plasma donor AB-Ve FFP (no anti-A/anti-B).', ffpNote),
      ];
    case '12': // A-Ve
      return [
        makeMatch('12', '13', 'EXACT', 'Exact A-Ve FFP match.', ffpNote),
        makeMatch('11', '13', 'SAFE_ALTERNATIVE', 'ABO-identical A+Ve FFP compatible for A-Ve plasma recipient.', ffpNote),
        makeMatch('17', '13', 'EMERGENCY_UNIVERSAL', 'Universal plasma donor AB+Ve FFP (no anti-A/anti-B).', ffpNote),
        makeMatch('18', '13', 'EMERGENCY_UNIVERSAL', 'Universal plasma donor AB-Ve FFP (no anti-A/anti-B).', ffpNote),
      ];
    case '13': // B+Ve
      return [
        makeMatch('13', '13', 'EXACT', 'Exact B+Ve FFP match.', ffpNote),
        makeMatch('14', '13', 'SAFE_ALTERNATIVE', 'ABO-identical B-Ve FFP safe for B+Ve recipient.', ffpNote),
        makeMatch('17', '13', 'EMERGENCY_UNIVERSAL', 'Universal plasma donor AB+Ve FFP (no anti-A/anti-B).', ffpNote),
        makeMatch('18', '13', 'EMERGENCY_UNIVERSAL', 'Universal plasma donor AB-Ve FFP (no anti-A/anti-B).', ffpNote),
      ];
    case '14': // B-Ve
      return [
        makeMatch('14', '13', 'EXACT', 'Exact B-Ve FFP match.', ffpNote),
        makeMatch('13', '13', 'SAFE_ALTERNATIVE', 'ABO-identical B+Ve FFP compatible for B-Ve plasma recipient.', ffpNote),
        makeMatch('17', '13', 'EMERGENCY_UNIVERSAL', 'Universal plasma donor AB+Ve FFP (no anti-A/anti-B).', ffpNote),
        makeMatch('18', '13', 'EMERGENCY_UNIVERSAL', 'Universal plasma donor AB-Ve FFP (no anti-A/anti-B).', ffpNote),
      ];
    case '15': // O+Ve
      return [
        makeMatch('15', '13', 'EXACT', 'Exact O+Ve FFP match.', ffpNote),
        makeMatch('16', '13', 'SAFE_ALTERNATIVE', 'ABO-identical O-Ve FFP safe for O+Ve recipient.', ffpNote),
        makeMatch('11', '13', 'SAFE_ALTERNATIVE', 'A+Ve donor plasma compatible with Group O red cells (no H/O antigen target).', ffpNote),
        makeMatch('12', '13', 'SAFE_ALTERNATIVE', 'A-Ve donor plasma compatible with Group O red cells.', ffpNote),
        makeMatch('13', '13', 'SAFE_ALTERNATIVE', 'B+Ve donor plasma compatible with Group O red cells.', ffpNote),
        makeMatch('14', '13', 'SAFE_ALTERNATIVE', 'B-Ve donor plasma compatible with Group O red cells.', ffpNote),
        makeMatch('17', '13', 'EMERGENCY_UNIVERSAL', 'Universal plasma donor AB+Ve FFP (lacks anti-A and anti-B).', ffpNote),
        makeMatch('18', '13', 'EMERGENCY_UNIVERSAL', 'Universal plasma donor AB-Ve FFP (lacks anti-A and anti-B).', ffpNote),
      ];
    case '16': // O-Ve
      return [
        makeMatch('16', '13', 'EXACT', 'Exact O-Ve FFP match.', ffpNote),
        makeMatch('15', '13', 'SAFE_ALTERNATIVE', 'ABO-identical O+Ve FFP compatible for O-Ve plasma recipient.', ffpNote),
        makeMatch('11', '13', 'SAFE_ALTERNATIVE', 'A+Ve donor plasma compatible with Group O red cells.', ffpNote),
        makeMatch('12', '13', 'SAFE_ALTERNATIVE', 'A-Ve donor plasma compatible with Group O red cells.', ffpNote),
        makeMatch('13', '13', 'SAFE_ALTERNATIVE', 'B+Ve donor plasma compatible with Group O red cells.', ffpNote),
        makeMatch('14', '13', 'SAFE_ALTERNATIVE', 'B-Ve donor plasma compatible with Group O red cells.', ffpNote),
        makeMatch('17', '13', 'EMERGENCY_UNIVERSAL', 'Universal plasma donor AB+Ve FFP (lacks anti-A and anti-B).', ffpNote),
        makeMatch('18', '13', 'EMERGENCY_UNIVERSAL', 'Universal plasma donor AB-Ve FFP (lacks anti-A and anti-B).', ffpNote),
      ];
    case '22': // Oh+Ve
      return [
        makeMatch('22', '13', 'EXACT', 'Exact Bombay Oh+Ve FFP; consult blood bank Medical Officer prior to issue.', 'Consult Blood Bank Medical Officer for Bombay phenotype plasma transfusion.'),
        makeMatch('23', '13', 'SAFE_ALTERNATIVE', 'Bombay Oh-Ve FFP; consult blood bank Medical Officer prior to issue.', 'Consult Blood Bank Medical Officer for Bombay phenotype plasma transfusion.'),
      ];
    case '23': // Oh-Ve
      return [
        makeMatch('23', '13', 'EXACT', 'Exact Bombay Oh-Ve FFP; consult blood bank Medical Officer prior to issue.', 'Consult Blood Bank Medical Officer for Bombay phenotype plasma transfusion.'),
        makeMatch('22', '13', 'SAFE_ALTERNATIVE', 'Bombay Oh+Ve FFP; consult blood bank Medical Officer prior to issue.', 'Consult Blood Bank Medical Officer for Bombay phenotype plasma transfusion.'),
      ];
  }
}

function getPlateletCompatibleGroups(
  recipientGroup: SpecificBloodGroup,
  componentCode: ComponentCode,
): CompatibilityMatch[] {
  const compName = COMPONENT_LABELS[componentCode];
  const moNote =
    'ABO-identical platelets are strongly preferred; out-of-group platelets require Blood Bank Medical Officer approval.';
  const rhNegNote =
    'RhD-negative platelets strongly preferred; consider anti-D (RhIG) prophylaxis if RhD-positive platelets are issued to females of childbearing potential.';

  switch (recipientGroup) {
    case '11': // A+Ve
      return [
        makeMatch('11', componentCode, 'EXACT', `Exact ABO/Rh match (A+Ve) for ${compName}.`),
        makeMatch('12', componentCode, 'SAFE_ALTERNATIVE', `Same-ABO RhD-negative (A-Ve) ${compName} safe for A+Ve recipient.`),
        makeMatch('17', componentCode, 'EMERGENCY_UNIVERSAL', `Plasma-compatible AB+Ve ${compName}; ${moNote}`, moNote),
        makeMatch('18', componentCode, 'EMERGENCY_UNIVERSAL', `Plasma-compatible AB-Ve ${compName}; ${moNote}`, moNote),
      ];
    case '12': // A-Ve
      return [
        makeMatch('12', componentCode, 'EXACT', `Exact RhD-negative match (A-Ve) for ${compName}. ${rhNegNote}`, rhNegNote),
        makeMatch('18', componentCode, 'EMERGENCY_UNIVERSAL', `Plasma-compatible RhD-negative AB-Ve ${compName}; ${moNote}`, moNote),
        makeMatch('17', componentCode, 'EMERGENCY_UNIVERSAL', `Plasma-compatible AB+Ve ${compName}; ${moNote} ${rhNegNote}`, `${moNote} ${rhNegNote}`),
      ];
    case '13': // B+Ve
      return [
        makeMatch('13', componentCode, 'EXACT', `Exact ABO/Rh match (B+Ve) for ${compName}.`),
        makeMatch('14', componentCode, 'SAFE_ALTERNATIVE', `Same-ABO RhD-negative (B-Ve) ${compName} safe for B+Ve recipient.`),
        makeMatch('17', componentCode, 'EMERGENCY_UNIVERSAL', `Plasma-compatible AB+Ve ${compName}; ${moNote}`, moNote),
        makeMatch('18', componentCode, 'EMERGENCY_UNIVERSAL', `Plasma-compatible AB-Ve ${compName}; ${moNote}`, moNote),
      ];
    case '14': // B-Ve
      return [
        makeMatch('14', componentCode, 'EXACT', `Exact RhD-negative match (B-Ve) for ${compName}. ${rhNegNote}`, rhNegNote),
        makeMatch('18', componentCode, 'EMERGENCY_UNIVERSAL', `Plasma-compatible RhD-negative AB-Ve ${compName}; ${moNote}`, moNote),
        makeMatch('17', componentCode, 'EMERGENCY_UNIVERSAL', `Plasma-compatible AB+Ve ${compName}; ${moNote} ${rhNegNote}`, `${moNote} ${rhNegNote}`),
      ];
    case '15': // O+Ve
      return [
        makeMatch('15', componentCode, 'EXACT', `Exact ABO/Rh match (O+Ve) for ${compName}.`),
        makeMatch('16', componentCode, 'SAFE_ALTERNATIVE', `Same-ABO RhD-negative (O-Ve) ${compName} safe for O+Ve recipient.`),
        makeMatch('17', componentCode, 'EMERGENCY_UNIVERSAL', `Plasma-compatible AB+Ve ${compName}; ${moNote}`, moNote),
        makeMatch('18', componentCode, 'EMERGENCY_UNIVERSAL', `Plasma-compatible AB-Ve ${compName}; ${moNote}`, moNote),
      ];
    case '16': // O-Ve
      return [
        makeMatch('16', componentCode, 'EXACT', `Exact RhD-negative match (O-Ve) for ${compName}. ${rhNegNote}`, rhNegNote),
        makeMatch('18', componentCode, 'EMERGENCY_UNIVERSAL', `Plasma-compatible RhD-negative AB-Ve ${compName}; ${moNote}`, moNote),
        makeMatch('17', componentCode, 'EMERGENCY_UNIVERSAL', `Plasma-compatible AB+Ve ${compName}; ${moNote} ${rhNegNote}`, `${moNote} ${rhNegNote}`),
      ];
    case '17': // AB+Ve
      return [
        makeMatch('17', componentCode, 'EXACT', `Exact ABO/Rh match (AB+Ve) for ${compName}.`),
        makeMatch('18', componentCode, 'SAFE_ALTERNATIVE', `Same-ABO RhD-negative (AB-Ve) ${compName} safe for AB+Ve recipient.`),
      ];
    case '18': // AB-Ve
      return [
        makeMatch('18', componentCode, 'EXACT', `Exact RhD-negative match (AB-Ve) for ${compName}. ${rhNegNote}`, rhNegNote),
        makeMatch('17', componentCode, 'EMERGENCY_UNIVERSAL', `ABO-identical AB+Ve ${compName}; ${rhNegNote}`, rhNegNote),
      ];
    case '22': // Oh+Ve
      return [
        makeMatch(
          '22',
          componentCode,
          'EXACT',
          `Bombay (Oh+Ve) ${compName} ONLY — anti-H antibodies prohibit O-Negative or standard ABO platelets. Consult Blood Bank Medical Officer.`,
          'Consult Blood Bank Medical Officer for Bombay (Oh) platelet transfusion.',
        ),
        makeMatch(
          '23',
          componentCode,
          'SAFE_ALTERNATIVE',
          `Bombay RhD-negative (Oh-Ve) ${compName} — anti-H antibodies prohibit O-Negative or standard ABO platelets. Consult Blood Bank Medical Officer.`,
          'Consult Blood Bank Medical Officer for Bombay (Oh) platelet transfusion.',
        ),
      ];
    case '23': // Oh-Ve
      return [
        makeMatch(
          '23',
          componentCode,
          'EXACT',
          `Bombay RhD-negative (Oh-Ve) ${compName} — anti-H antibodies prohibit O-Negative or standard ABO platelets. Consult Blood Bank Medical Officer.`,
          'Consult Blood Bank Medical Officer for Bombay (Oh) platelet transfusion.',
        ),
        makeMatch(
          '22',
          componentCode,
          'SAFE_ALTERNATIVE',
          `Bombay Oh+Ve ${compName} only with Medical Officer consultation and RhIG prophylaxis evaluation; NEVER use O-Negative.`,
          `Consult Blood Bank Medical Officer; ${rhNegNote}`,
        ),
      ];
  }
}

export function getCompatibleBloodGroups(
  recipientGroup: BloodGroupCode,
  componentCode: ComponentCode,
): CompatibilityMatch[] {
  if (recipientGroup === '-1') {
    return STANDARD_ABO_GROUPS.map((group) =>
      makeMatch(
        group,
        componentCode,
        'EXACT',
        'Wildcard search across standard ABO/Rh groups.',
        CROSSMATCH_NOTE,
      ),
    );
  }

  if (componentCode === '11') {
    return getWholeBloodCompatibleGroups(recipientGroup);
  }

  if (componentCode === '13') {
    return getPlasmaCompatibleGroups(recipientGroup);
  }

  if (isPlateletComponent(componentCode)) {
    return getPlateletCompatibleGroups(recipientGroup, componentCode);
  }

  // '12' PRBC, '28' SAGM PRBC, '29' Irradiated RBC, '30' Leukoreduced RBC
  return getRbcCompatibleGroups(recipientGroup, componentCode);
}

export function isCompatibleMatch(
  recipientGroup: BloodGroupCode,
  donorGroup: Exclude<BloodGroupCode, '-1'>,
  componentCode: ComponentCode,
): CompatibilityMatch | null {
  const matches = getCompatibleBloodGroups(recipientGroup, componentCode);
  return matches.find((match) => match.bloodGroupCode === donorGroup) ?? null;
}

export function getClinicalSafetyDisclaimer(
  recipientGroup: BloodGroupCode,
  componentCode: ComponentCode,
): string {
  const groupLabel = BLOOD_GROUP_LABELS[recipientGroup];
  const componentLabel = COMPONENT_LABELS[componentCode];

  if (recipientGroup === '22' || recipientGroup === '23') {
    return `CRITICAL BOMBAY (${groupLabel}) SAFETY ALERT: Bombay phenotype patients possess potent anti-H antibodies that cause acute intravascular hemolysis with Group O-Negative or any standard ABO blood. Issue confirmed Oh donor ${componentLabel} ONLY after Blood Bank Medical Officer approval and 37°C IAT cross-match.`;
  }

  if (isPlateletComponent(componentCode)) {
    const sdpNote =
      componentCode === '14'
        ? ' Single Donor Platelets (SDP/apheresis) may require an on-site replacement donor for screening at private centres.'
        : '';
    const rhNegNote =
      recipientGroup === '12' ||
      recipientGroup === '14' ||
      recipientGroup === '16' ||
      recipientGroup === '18'
        ? ' For RhD-negative recipients (especially females of childbearing potential), RhD-negative units are preferred or anti-D (RhIG) prophylaxis should be evaluated by the treating clinician.'
        : '';
    return `PLATELET CLINICAL ADVISORY (${groupLabel} ${componentLabel}): Store at 20–24°C with continuous gentle agitation (5-day shelf life — NEVER refrigerate in icebox). ABO-identical units preferred; out-of-group issue requires Medical Officer sign-off.${sdpNote}${rhNegNote}`;
  }

  if (componentCode === '13') {
    return `PLASMA (FFP) CLINICAL ADVISORY (${groupLabel}): FFP compatibility follows donor plasma antibody rules (reverse of RBCs — AB is universal plasma donor). Verify patient ABO group and allow 20–30 minutes for controlled 30–37°C thawing at the blood centre.`;
  }

  if (componentCode === '11') {
    return `WHOLE BLOOD CLINICAL ADVISORY (${groupLabel}): Whole Blood contains both red cells and antibody-rich plasma, requiring strict ABO-identical matching and mandatory pre-transfusion cross-match with patient EDTA/clotted sample.`;
  }

  if (recipientGroup === '16') {
    return `RARE O-NEGATIVE RBC ADVISORY (${componentLabel}): O-Ve recipients can ONLY receive O-Ve red cells. Bring patient sample tube and signed requisition immediately for mandatory major cross-match.`;
  }

  return `TRANSFUSION SAFETY NOTICE (${groupLabel} ${componentLabel}): Compatibilities shown are clinical discovery candidates only. Final issue requires patient blood sample verification and mandatory major cross-match by a licensed Blood Centre Medical Officer.`;
}
