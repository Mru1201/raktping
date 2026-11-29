import { describe, expect, it } from 'vitest';
import { parseVoiceRequest } from './parser';
import {
  buildSafetyReadbackScript,
  formatPhoneticBloodGroup,
  parseVerbalConfirmation,
  selectPreferredIndianVoice,
} from './phonetic';

describe('Phonetic Safety Read-Back & Multilingual Confirmation Engine', () => {
  it('formats all ABDM UHI BloodGroupCode values with Indian-context phonetics', () => {
    expect(formatPhoneticBloodGroup('11')).toBe('A as in Agra, Positive');
    expect(formatPhoneticBloodGroup('12')).toBe('A as in Agra, Negative');
    expect(formatPhoneticBloodGroup('13')).toBe('B as in Bangalore, Positive');
    expect(formatPhoneticBloodGroup('14')).toBe('B as in Bangalore, Negative');
    expect(formatPhoneticBloodGroup('15')).toBe('O as in Oscar, Positive');
    expect(formatPhoneticBloodGroup('16')).toBe('O as in Oscar, Negative');
    expect(formatPhoneticBloodGroup('17')).toBe('A-B as in Agra Bangalore, Positive');
    expect(formatPhoneticBloodGroup('18')).toBe('A-B as in Agra Bangalore, Negative');
    expect(formatPhoneticBloodGroup('22')).toBe('Rare Bombay O-H, Positive');
    expect(formatPhoneticBloodGroup('23')).toBe('Rare Bombay O-H, Negative');
    expect(formatPhoneticBloodGroup('-1')).toBe('All Blood Groups');
  });

  it('builds a clear TTS safety read-back script for explicit component & location', () => {
    const parsed = parseVoiceRequest(
      'Bhai jaldi do unit B positive SDP platelet chahiye Manipal ke paas',
    );
    const script = buildSafetyReadbackScript(parsed);

    expect(script.displayPhonetic).toBe('B as in Bangalore, Positive');
    expect(script.spokenText).toContain('2 units');
    expect(script.spokenText).toContain('B as in Bangalore, Positive');
    expect(script.spokenText).toContain('Single Donor Platelet (SDP)');
    expect(script.spokenText).toContain('Manipal');
    expect(script.spokenText).toContain(
      'Say Yes, Haan, or Sari to broadcast now, or say No to edit.',
    );
    expect(script.spokenText).not.toContain('defaulted to PRBC');
  });

  it('explicitly highlights defaulted PRBC in read-back when componentWasDefaulted is true', () => {
    const parsed = parseVoiceRequest('Bega ondu unit O minus blood beku Koramangala');
    const script = buildSafetyReadbackScript(parsed);

    expect(script.displayPhonetic).toBe('O as in Oscar, Negative');
    expect(script.spokenText).toContain('1 unit');
    expect(script.spokenText).toContain('defaulted to PRBC');
    expect(script.shortSummary).toContain('(defaulted)');
  });

  it('returns a clarification prompt when bloodGroupCode is null', () => {
    const parsed = parseVoiceRequest('need 2 units B blood');
    const script = buildSafetyReadbackScript(parsed);

    expect(script.spokenText).toMatch(/Positive or Negative/i);
    expect(script.spokenText).not.toContain('Say Yes, Haan, or Sari to broadcast now');
  });

  it('recognizes English verbal confirmation tokens', () => {
    expect(parseVerbalConfirmation('yes')).toBe('CONFIRM');
    expect(parseVerbalConfirmation('Yes go ahead')).toBe('CONFIRM');
    expect(parseVerbalConfirmation('okay broadcast')).toBe('CONFIRM');
    expect(parseVerbalConfirmation('correct')).toBe('CONFIRM');
  });

  it('recognizes Hindi & Hinglish verbal confirmation tokens (Latin and Devanagari)', () => {
    expect(parseVerbalConfirmation('haan')).toBe('CONFIRM');
    expect(parseVerbalConfirmation('ji haan bhejo')).toBe('CONFIRM');
    expect(parseVerbalConfirmation('theek hai')).toBe('CONFIRM');
    expect(parseVerbalConfirmation('हाँ सही')).toBe('CONFIRM');
  });

  it('recognizes Kannada & Kanglish verbal confirmation tokens (Latin and Kannada script)', () => {
    expect(parseVerbalConfirmation('sari')).toBe('CONFIRM');
    expect(parseVerbalConfirmation('haudu sari')).toBe('CONFIRM');
    expect(parseVerbalConfirmation('houdu')).toBe('CONFIRM');
    expect(parseVerbalConfirmation('ಹೌದು ಸರಿ')).toBe('CONFIRM');
  });

  it('recognizes Tamil & Tanglish verbal confirmation tokens (Latin and Tamil script)', () => {
    expect(parseVerbalConfirmation('aama')).toBe('CONFIRM');
    expect(parseVerbalConfirmation('aamam seri')).toBe('CONFIRM');
    expect(parseVerbalConfirmation('சரி ஆமா')).toBe('CONFIRM');
  });

  it('recognizes multilingual reject tokens cleanly', () => {
    expect(parseVerbalConfirmation('no')).toBe('REJECT');
    expect(parseVerbalConfirmation('cancel edit')).toBe('REJECT');
    expect(parseVerbalConfirmation('incorrect')).toBe('REJECT');
    expect(parseVerbalConfirmation('nahi galat')).toBe('REJECT');
    expect(parseVerbalConfirmation('beda illa')).toBe('REJECT');
    expect(parseVerbalConfirmation('vendam illai')).toBe('REJECT');
    expect(parseVerbalConfirmation('नहीं')).toBe('REJECT');
    expect(parseVerbalConfirmation('ಬೇಡ')).toBe('REJECT');
    expect(parseVerbalConfirmation('வேண்டாம்')).toBe('REJECT');
  });

  it('enforces Ambiguity Guardrail: mixed confirm + reject tokens return UNCLEAR', () => {
    expect(parseVerbalConfirmation('no wait yes')).toBe('UNCLEAR');
    expect(parseVerbalConfirmation('haan nahi')).toBe('UNCLEAR');
    expect(parseVerbalConfirmation('sari beda')).toBe('UNCLEAR');
    expect(parseVerbalConfirmation('yes cancel')).toBe('UNCLEAR');
  });

  it('returns UNCLEAR for empty or unrelated utterances', () => {
    expect(parseVerbalConfirmation('')).toBe('UNCLEAR');
    expect(parseVerbalConfirmation('   ')).toBe('UNCLEAR');
    expect(parseVerbalConfirmation('how far is the hospital')).toBe('UNCLEAR');
  });

  it('selects preferred Indian English voice (Google/Apple/Microsoft en-IN) over generic voices', () => {
    const voices = [
      { lang: 'en-US', name: 'Samantha' },
      { lang: 'en-IN', name: 'Generic Android TTS' },
      { lang: 'en-IN', name: 'Google English India' },
      { lang: 'en-GB', name: 'Daniel' },
    ];
    expect(selectPreferredIndianVoice(voices)).toBe(2);
  });

  it('falls back in order en-IN -> en-GB -> en-US -> any en -> -1 when empty', () => {
    expect(selectPreferredIndianVoice([])).toBe(-1);
    expect(
      selectPreferredIndianVoice([
        { lang: 'en-US', name: 'Alex' },
        { lang: 'en-GB', name: 'Daniel' },
      ]),
    ).toBe(1);
    expect(
      selectPreferredIndianVoice([
        { lang: 'hi-IN', name: 'Lekha' },
        { lang: 'en-US', name: 'Samantha' },
      ]),
    ).toBe(1);
    expect(selectPreferredIndianVoice([{ lang: 'en-AU', name: 'Karen' }])).toBe(0);
  });
});
