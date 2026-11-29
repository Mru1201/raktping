import { describe, expect, it } from 'vitest';
import { ALL_COMPONENT_CODES } from '../types/uhi';
import {
  getClinicalSafetyDisclaimer,
  getCompatibleBloodGroups,
  isCompatibleMatch,
} from './compatibility';

describe('Component-Aware Clinical Blood Compatibility Engine', () => {
  it('restricts O-Negative (16) PRBC strictly to O-Negative (16) ONLY', () => {
    const matches = getCompatibleBloodGroups('16', '12');
    expect(matches).toHaveLength(1);
    expect(matches[0].bloodGroupCode).toBe('16');
    expect(matches[0].tier).toBe('EXACT');
  });

  it('applies tiered RBC rules across PRBC (12) and specialized RBCs (28, 29, 30)', () => {
    for (const rbcCode of ['12', '28', '29', '30'] as const) {
      const aPos = getCompatibleBloodGroups('11', rbcCode);
      expect(aPos.map((m) => [m.bloodGroupCode, m.tier])).toEqual([
        ['11', 'EXACT'],
        ['12', 'SAFE_ALTERNATIVE'],
        ['15', 'SAFE_ALTERNATIVE'],
        ['16', 'EMERGENCY_UNIVERSAL'],
      ]);

      const bNeg = getCompatibleBloodGroups('14', rbcCode);
      expect(bNeg.map((m) => [m.bloodGroupCode, m.tier])).toEqual([
        ['14', 'EXACT'],
        ['16', 'EMERGENCY_UNIVERSAL'],
      ]);
    }
  });

  it('handles AB+Ve (17) and AB-Ve (18) PRBC compatibility without including Bombay groups', () => {
    const abPosCodes = getCompatibleBloodGroups('17', '12').map((m) => m.bloodGroupCode);
    expect(abPosCodes).toEqual(['17', '18', '11', '12', '13', '14', '15', '16']);
    expect(abPosCodes).not.toContain('22');
    expect(abPosCodes).not.toContain('23');

    const abNeg = getCompatibleBloodGroups('18', '12');
    expect(abNeg.map((m) => [m.bloodGroupCode, m.tier])).toEqual([
      ['18', 'EXACT'],
      ['12', 'SAFE_ALTERNATIVE'],
      ['14', 'SAFE_ALTERNATIVE'],
      ['16', 'EMERGENCY_UNIVERSAL'],
    ]);
  });

  it('CRITICAL: Bombay (22 Oh+Ve, 23 Oh-Ve) NEVER includes O-Negative (16) across ANY component', () => {
    for (const componentCode of ALL_COMPONENT_CODES) {
      const ohPosMatches = getCompatibleBloodGroups('22', componentCode);
      const ohNegMatches = getCompatibleBloodGroups('23', componentCode);

      for (const m of [...ohPosMatches, ...ohNegMatches]) {
        expect(m.bloodGroupCode).not.toBe('16');
        expect(['22', '23']).toContain(m.bloodGroupCode);
      }
    }
  });

  it('enforces Oh+Ve -> [22, 23] and Oh-Ve -> [23] for RBC components with anti-H rationale', () => {
    const ohPosRbc = getCompatibleBloodGroups('22', '12');
    expect(ohPosRbc.map((m) => [m.bloodGroupCode, m.tier])).toEqual([
      ['22', 'EXACT'],
      ['23', 'SAFE_ALTERNATIVE'],
    ]);
    expect(ohPosRbc[0].clinicalRationale).toMatch(/anti-H/i);

    const ohNegRbc = getCompatibleBloodGroups('23', '12');
    expect(ohNegRbc.map((m) => m.bloodGroupCode)).toEqual(['23']);
    expect(ohNegRbc[0].clinicalRationale).toMatch(/anti-H/i);
  });

  it('enforces strict ABO-identical matching on Whole Blood (11) and rejects cross-ABO O-Negative', () => {
    const aPosWb = getCompatibleBloodGroups('11', '11');
    expect(aPosWb.map((m) => [m.bloodGroupCode, m.tier])).toEqual([
      ['11', 'EXACT'],
      ['12', 'SAFE_ALTERNATIVE'],
    ]);
    expect(aPosWb.map((m) => m.bloodGroupCode)).not.toContain('16');

    const aNegWb = getCompatibleBloodGroups('12', '11');
    expect(aNegWb.map((m) => m.bloodGroupCode)).toEqual(['12']);
  });

  it('reverses RBC rules for FFP (13): AB+Ve (17) only accepts AB (17, 18) and rejects O-Negative (16)', () => {
    const abPosFfp = getCompatibleBloodGroups('17', '13');
    expect(abPosFfp.map((m) => [m.bloodGroupCode, m.tier])).toEqual([
      ['17', 'EXACT'],
      ['18', 'SAFE_ALTERNATIVE'],
    ]);
    expect(abPosFfp.map((m) => m.bloodGroupCode)).not.toContain('16');
    expect(abPosFfp.map((m) => m.bloodGroupCode)).not.toContain('11');
  });

  it('reverses RBC rules for FFP (13): O+Ve (15) accepts universal AB (17, 18) and A/B/O plasma', () => {
    const oPosFfp = getCompatibleBloodGroups('15', '13');
    const codes = oPosFfp.map((m) => m.bloodGroupCode);
    expect(oPosFfp[0]).toMatchObject({ bloodGroupCode: '15', tier: 'EXACT' });
    expect(codes).toContain('17');
    expect(codes).toContain('18');
    expect(
      oPosFfp.filter((m) => m.tier === 'EMERGENCY_UNIVERSAL').map((m) => m.bloodGroupCode),
    ).toEqual(['17', '18']);
  });

  it('applies reverse FFP rules for A-Ve (12) and B+Ve (13)', () => {
    const aNegFfp = getCompatibleBloodGroups('12', '13');
    expect(aNegFfp.map((m) => [m.bloodGroupCode, m.tier])).toEqual([
      ['12', 'EXACT'],
      ['11', 'SAFE_ALTERNATIVE'],
      ['17', 'EMERGENCY_UNIVERSAL'],
      ['18', 'EMERGENCY_UNIVERSAL'],
    ]);

    const bPosFfp = getCompatibleBloodGroups('13', '13');
    expect(bPosFfp.map((m) => [m.bloodGroupCode, m.tier])).toEqual([
      ['13', 'EXACT'],
      ['14', 'SAFE_ALTERNATIVE'],
      ['17', 'EMERGENCY_UNIVERSAL'],
      ['18', 'EMERGENCY_UNIVERSAL'],
    ]);
  });

  it('handles Platelet compatibility (14 SDP, 20 PC, 23 RDP) with plasma-compatible AB fallback', () => {
    for (const pltCode of ['14', '20', '23'] as const) {
      const bPosPlt = getCompatibleBloodGroups('13', pltCode);
      expect(bPosPlt.map((m) => [m.bloodGroupCode, m.tier])).toEqual([
        ['13', 'EXACT'],
        ['14', 'SAFE_ALTERNATIVE'],
        ['17', 'EMERGENCY_UNIVERSAL'],
        ['18', 'EMERGENCY_UNIVERSAL'],
      ]);
      expect(bPosPlt[2].clinicalRationale).toMatch(/Medical Officer/i);
    }
  });

  it('includes RhD-negative / RhIG prophylaxis note on Rh-negative platelet requests', () => {
    const aNegSdp = getCompatibleBloodGroups('12', '14');
    expect(aNegSdp[0].bloodGroupCode).toBe('12');
    expect(aNegSdp[0].clinicalRationale).toMatch(/RhIG|RhD-negative/i);
  });

  it('returns all 8 standard ABO groups (11-18) as EXACT for wildcard (-1)', () => {
    const wildcard = getCompatibleBloodGroups('-1', '12');
    expect(wildcard.map((m) => m.bloodGroupCode)).toEqual([
      '11',
      '12',
      '13',
      '14',
      '15',
      '16',
      '17',
      '18',
    ]);
    expect(wildcard.every((m) => m.tier === 'EXACT')).toBe(true);
    expect(wildcard[0].clinicalRationale).toBe('Wildcard search across standard ABO/Rh groups.');
  });

  it('evaluates individual donor-recipient pairs accurately via isCompatibleMatch', () => {
    expect(isCompatibleMatch('11', '16', '12')?.tier).toBe('EMERGENCY_UNIVERSAL');
    expect(isCompatibleMatch('17', '16', '13')).toBeNull(); // O-Ve plasma NOT safe for AB+Ve!
    expect(isCompatibleMatch('15', '17', '13')?.tier).toBe('EMERGENCY_UNIVERSAL'); // AB+Ve plasma safe for O+Ve!
    expect(isCompatibleMatch('22', '16', '12')).toBeNull(); // O-Ve RBC NEVER safe for Bombay!
    expect(isCompatibleMatch('11', '16', '11')).toBeNull(); // O-Ve Whole Blood NOT safe for A+Ve!
  });

  it('generates targeted clinical safety disclaimers for Bombay, SDP platelets, FFP, and O-Negative', () => {
    expect(getClinicalSafetyDisclaimer('22', '12')).toMatch(/anti-H/i);
    expect(getClinicalSafetyDisclaimer('14', '14')).toMatch(/20–24°C|agitation/i);
    expect(getClinicalSafetyDisclaimer('14', '14')).toMatch(/RhIG/i);
    expect(getClinicalSafetyDisclaimer('17', '13')).toMatch(/reverse of RBC/i);
    expect(getClinicalSafetyDisclaimer('16', '12')).toMatch(/ONLY receive O-Ve/i);
  });
});
