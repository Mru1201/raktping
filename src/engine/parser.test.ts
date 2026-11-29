import { describe, expect, it } from 'vitest';
import { BENGALURU_ADMIN_AREA, BENGALURU_DEFAULT_CENTER } from '../data/bengaluruBloodBanks';
import type { ComponentCode } from '../types/uhi';
import { buildUHISearchRequest, parseVoiceRequest } from './parser';

describe('Multilingual ABDM UHI v1 Voice Parser (src/engine/parser.ts)', () => {
  it('parses Kanglish emergency request with defaulted PRBC warning', () => {
    const res = parseVoiceRequest('Bega ondu unit O minus blood beku Koramangala');
    expect(res.bloodGroupCode).toBe('16');
    expect(res.componentCode).toBe('12');
    expect(res.componentWasDefaulted).toBe(true);
    expect(res.units).toBe(1);
    expect(res.urgency).toBe('CRITICAL_NOW');
    expect(res.detectedLanguage).toBe('code-switched');
    expect(res.locationHint).toBe('Koramangala');
    expect(res.needsClarification).toBe(false);
    expect(res.warnings).toContain(
      'Component not specified; defaulted to PRBC (code 12). Confirm if Whole Blood or Platelets needed.',
    );
  });

  it('parses Hinglish SDP platelet request and resolves Hindi "do" to 2 units', () => {
    const res = parseVoiceRequest(
      'Bhai jaldi do unit B positive SDP platelet chahiye Manipal ke paas',
    );
    expect(res.bloodGroupCode).toBe('13');
    expect(res.componentCode).toBe('14');
    expect(res.componentWasDefaulted).toBe(false);
    expect(res.units).toBe(2);
    expect(res.urgency).toBe('CRITICAL_NOW');
    expect(res.detectedLanguage).toBe('code-switched');
    expect(res.locationHint).toBe('Manipal');
    expect(res.needsClarification).toBe(false);
  });

  it('parses Tanglish AB negative FFP plasma request without matching A or B first', () => {
    const res = parseVoiceRequest('Udane oru unit AB negative FFP plasma venum St Johns');
    expect(res.bloodGroupCode).toBe('18');
    expect(res.componentCode).toBe('13');
    expect(res.componentWasDefaulted).toBe(false);
    expect(res.units).toBe(1);
    expect(res.urgency).toBe('CRITICAL_NOW');
    expect(res.detectedLanguage).toBe('code-switched');
    expect(res.locationHint).toBe('St Johns');
    expect(res.needsClarification).toBe(false);
  });

  it('handles Indian English STT misrecognition: "zero minus two bags packed red cells urgent"', () => {
    const res = parseVoiceRequest('zero minus two bags packed red cells urgent');
    expect(res.bloodGroupCode).toBe('16');
    expect(res.componentCode).toBe('12');
    expect(res.componentWasDefaulted).toBe(false);
    expect(res.units).toBe(2);
    expect(res.urgency).toBe('CRITICAL_NOW');
    expect(res.detectedLanguage).toBe('en-IN');
    expect(res.needsClarification).toBe(false);
  });

  it('handles Indian English STT misrecognition: "bee positive 3 units rdp"', () => {
    const res = parseVoiceRequest('bee positive 3 units rdp');
    expect(res.bloodGroupCode).toBe('13');
    expect(res.componentCode).toBe('23');
    expect(res.componentWasDefaulted).toBe(false);
    expect(res.units).toBe(3);
    expect(res.urgency).toBe('STANDARD');
    expect(res.needsClarification).toBe(false);
  });

  it('handles Indian English STT misrecognition: "a b plus plasma today" with URGENT_2H', () => {
    const res = parseVoiceRequest('a b plus plasma today');
    expect(res.bloodGroupCode).toBe('17');
    expect(res.componentCode).toBe('13');
    expect(res.units).toBe(1);
    expect(res.urgency).toBe('URGENT_2H');
    expect(res.needsClarification).toBe(false);
  });

  it('handles O-group STT aliases ("oh minus", "oh plus", "0 negative")', () => {
    expect(parseVoiceRequest('oh minus 2 units prbc').bloodGroupCode).toBe('16');
    expect(parseVoiceRequest('oh plus 1 unit whole blood').bloodGroupCode).toBe('15');
    expect(parseVoiceRequest('0 negative 1 bag prbc').bloodGroupCode).toBe('16');
  });

  it('parses Bombay blood groups ("Bombay positive" -> 22, "Bombay negative" -> 23)', () => {
    const pos = parseVoiceRequest('1 unit Bombay positive PRBC');
    expect(pos.bloodGroupCode).toBe('22');
    expect(pos.componentCode).toBe('12');
    expect(pos.needsClarification).toBe(false);

    const neg = parseVoiceRequest('Bombay negative');
    expect(neg.bloodGroupCode).toBe('23');
    expect(neg.needsClarification).toBe(false);

    expect(parseVoiceRequest('1 unit Oh+ PRBC').bloodGroupCode).toBe('22');
    expect(parseVoiceRequest('1 unit Oh- PRBC').bloodGroupCode).toBe('23');
  });

  it('parses native Kannada script emergency input', () => {
    const res = parseVoiceRequest('ತುರ್ತು ಎರಡು ಯೂನಿಟ್ ಬಿ ಪಾಸಿಟಿವ್ ಪ್ಲೇಟ್ಲೆಟ್ ಬೇಕು ಕೋರಮಂಗಲ');
    expect(res.bloodGroupCode).toBe('13');
    expect(res.componentCode).toBe('23');
    expect(res.units).toBe(2);
    expect(res.urgency).toBe('CRITICAL_NOW');
    expect(res.detectedLanguage).toBe('kn-IN');
    expect(res.locationHint).toBe('Koramangala');
  });

  it('parses native Hindi Devanagari script emergency input', () => {
    const res = parseVoiceRequest('अर्जेंट तीन यूनिट ओ नेगेटिव प्लाज्मा चाहिए');
    expect(res.bloodGroupCode).toBe('16');
    expect(res.componentCode).toBe('13');
    expect(res.units).toBe(3);
    expect(res.urgency).toBe('CRITICAL_NOW');
    expect(res.detectedLanguage).toBe('hi-IN');
  });

  it('parses native Tamil script emergency input', () => {
    const res = parseVoiceRequest('உடனே இரண்டு யூனிட் ஏபி பாசிட்டிவ் பிளேட்லெட் வேண்டும்');
    expect(res.bloodGroupCode).toBe('17');
    expect(res.componentCode).toBe('23');
    expect(res.units).toBe(2);
    expect(res.urgency).toBe('CRITICAL_NOW');
    expect(res.detectedLanguage).toBe('ta-IN');
  });

  it('resolves all 9 specialized ABDM UHI ComponentCode values accurately', () => {
    const cases: Array<[string, ComponentCode]> = [
      ['1 unit O+ whole blood', '11'],
      ['1 unit O+ prbc', '12'],
      ['1 unit AB+ fresh frozen plasma', '13'],
      ['1 unit B+ single donor platelet', '14'],
      ['2 units A+ platelet concentrate', '20'],
      ['4 units B+ random donor platelets', '23'],
      ['2 units O- sagm prbc', '28'],
      ['1 unit O- irradiated rbc', '29'],
      ['2 units B- leukoreduced rbc', '30'],
    ];

    for (const [phrase, expectedCode] of cases) {
      const parsed = parseVoiceRequest(phrase);
      expect(parsed.componentCode).toBe(expectedCode);
      expect(parsed.componentWasDefaulted).toBe(false);
    }
  });

  it('prevents Hindi "do" false positive on English auxiliary verb ("do you have A positive PRBC")', () => {
    const res = parseVoiceRequest('do you have A positive PRBC');
    expect(res.bloodGroupCode).toBe('11');
    expect(res.componentCode).toBe('12');
    expect(res.units).toBe(1);
    expect(res.needsClarification).toBe(false);
  });

  it('prevents English "be" from false-triggering B blood group without polarity', () => {
    const res = parseVoiceRequest('will it be ready soon 2 units O+ PRBC');
    expect(res.bloodGroupCode).toBe('15');
    expect(res.units).toBe(2);
  });

  it('enforces Missing Rh Polarity guardrail without guessing positive ("need 2 units B blood")', () => {
    const res = parseVoiceRequest('need 2 units B blood');
    expect(res.bloodGroupCode).toBeNull();
    expect(res.needsClarification).toBe(true);
    expect(res.warnings.some((w) => /Rh/i.test(w))).toBe(true);
  });

  it('flags noisy or non-medical transcripts with low confidence and needsClarification', () => {
    const res = parseVoiceRequest('uhhh hello testing mic check');
    expect(res.bloodGroupCode).toBeNull();
    expect(res.needsClarification).toBe(true);
    expect(res.confidence).toBeLessThan(0.4);
    expect(res.warnings.length).toBeGreaterThan(0);
  });

  it('handles empty or whitespace-only transcripts safely', () => {
    const res = parseVoiceRequest('   ');
    expect(res.bloodGroupCode).toBeNull();
    expect(res.needsClarification).toBe(true);
    expect(res.confidence).toBeLessThan(0.4);
  });

  it('triggers needsClarification when sttConfidence is low (0.35)', () => {
    const res = parseVoiceRequest('2 units O positive PRBC urgent', 0.35);
    expect(res.bloodGroupCode).toBe('15');
    expect(res.confidence).toBeLessThan(0.6);
    expect(res.needsClarification).toBe(true);
    expect(res.warnings.some((w) => /speech recognition confidence/i.test(w))).toBe(true);
  });

  it('clamps excessive unit requests (> 10) down to 10 with a clinical warning', () => {
    const res = parseVoiceRequest('25 units O positive PRBC');
    expect(res.units).toBe(10);
    expect(res.warnings).toContain(
      'Requested quantity exceeds single emergency dispatch cap (10 units); clamped to 10.',
    );
  });

  it('supports wildcard blood group queries ("all blood groups FFP" -> -1)', () => {
    const res = parseVoiceRequest('all blood groups FFP');
    expect(res.bloodGroupCode).toBe('-1');
    expect(res.componentCode).toBe('13');
    expect(res.needsClarification).toBe(false);
  });

  it('builds valid ABDM UHI v1 /search payload in GPS_RADIUS mode', () => {
    const parsed = parseVoiceRequest('2 units O negative SAGM PRBC urgent near Indiranagar');
    const req = buildUHISearchRequest(parsed, {
      location: {
        mode: 'GPS_RADIUS',
        lat: BENGALURU_DEFAULT_CENTER.lat,
        lng: BENGALURU_DEFAULT_CENTER.lng,
        radius_km: 8,
      },
      transactionId: 'txn-test-001',
      messageId: 'msg-test-001',
    });

    expect(req.context.domain).toBe('nic2008:86906');
    expect(req.context.core_version).toBe('0.7.1');
    expect(req.context.action).toBe('search');
    expect(req.context.city).toBe('std:080');
    expect(req.context.country).toBe('IND');
    expect(req.context.transaction_id).toBe('txn-test-001');
    expect(req.context.message_id).toBe('msg-test-001');
    expect(req.message.intent.fulfillment.type).toBe('BloodStock');
    expect(req.message.intent.item.descriptor.code).toBe('16');
    expect(req.message.intent.category.descriptor.code).toBe('28');
    expect(req.message.intent.fulfillment.start.location.gps).toBe('12.9716,77.5946');
    expect(req.message.intent.fulfillment.start.location.circle?.radius.value).toBe('8');
    expect(req.message.intent.fulfillment.start.location.circle?.radius.unit).toBe('km');
  });

  it('builds valid ABDM UHI v1 /search payload in STATE_DISTRICT mode with -1 fallback', () => {
    const parsed = parseVoiceRequest('need 2 units FFP urgent');
    expect(parsed.bloodGroupCode).toBeNull();

    const req = buildUHISearchRequest(parsed, {
      location: {
        mode: 'STATE_DISTRICT',
        state_code: BENGALURU_ADMIN_AREA.state_code,
        district_code: BENGALURU_ADMIN_AREA.district_code,
        state_name: BENGALURU_ADMIN_AREA.state_name,
        district_name: BENGALURU_ADMIN_AREA.district_name,
      },
    });

    expect(req.context.domain).toBe('nic2008:86906');
    expect(req.context.core_version).toBe('0.7.1');
    expect(req.message.intent.fulfillment.type).toBe('BloodStock');
    expect(req.message.intent.item.descriptor.code).toBe('-1');
    expect(req.message.intent.category.descriptor.code).toBe('13');
    expect(req.message.intent.fulfillment.start.location.state?.code).toBe('29');
    expect(req.message.intent.fulfillment.start.location.district?.code).toBe('572');
  });
});
