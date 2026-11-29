import { describe, expect, it } from 'vitest';
import { parseVoiceRequest } from './parser';
import {
  buildSafetyReadbackScript,
  formatPhoneticBloodGroup,
  getLocalizedSpokenReadback,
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

  it('emits localized Devanagari read-back for hi-IN and detected Hindi', () => {
    const parsed = parseVoiceRequest('दो यूनिट बी पॉजिटिव एसडीपी प्लेटलेट चाहिए मणिपाल');
    const explicit = getLocalizedSpokenReadback(parsed, 'hi-IN');
    const autoDetected = getLocalizedSpokenReadback(parsed, 'en-IN');

    expect(explicit.ttsLang).toBe('hi');
    expect(explicit.isNativeScript).toBe(true);
    expect(explicit.text).toContain('2 यूनिट');
    expect(explicit.text).toContain('बी पॉज़िटिव');
    expect(explicit.text).toContain('कृपया पुष्टि करने के लिए हां बोलें, या बदलने के लिए नहीं बोलें।');
    expect(autoDetected).toEqual(explicit);
  });

  it('emits localized Kannada read-back for kn-IN', () => {
    const parsed = parseVoiceRequest('Bega ondu unit O minus blood beku Koramangala');
    const localized = getLocalizedSpokenReadback(parsed, 'kn-IN');

    expect(localized.ttsLang).toBe('kn');
    expect(localized.isNativeScript).toBe(true);
    expect(localized.text).toContain('1 ಯೂನಿಟ್');
    expect(localized.text).toContain('ಒ ನೆಗೆಟಿವ್');
    expect(localized.text).toContain('ದೃಢೀಕರಿಸಲು ಹೌದು ಅಥವಾ ಸರಿ ಎಂದು ಹೇಳಿ, ಬದಲಾಯಿಸಲು ಬೇಡ ಎಂದು ಹೇಳಿ.');
  });

  it('emits localized Tamil read-back for ta-IN', () => {
    const parsed = parseVoiceRequest('Udane oru unit AB negative FFP plasma venum St Johns');
    const localized = getLocalizedSpokenReadback(parsed, 'ta-IN');

    expect(localized.ttsLang).toBe('ta');
    expect(localized.isNativeScript).toBe(true);
    expect(localized.text).toContain('1 யூனிட்');
    expect(localized.text).toContain('ஏ-பி நெகட்டிவ்');
    expect(localized.text).toContain('உறுதிப்படுத்த ஆம் அல்லது சரி என்று சொல்லுங்கள், மாற்ற வேண்டாம் என்று சொல்லுங்கள்.');
  });

  it('falls back to English phonetic read-back for en-IN / code-switched requests and handles null group safely', () => {
    const codeSwitched = parseVoiceRequest('Bhai jaldi do unit B positive SDP platelet chahiye');
    const enReadback = getLocalizedSpokenReadback(codeSwitched, 'en-IN');
    expect(enReadback.ttsLang).toBe('en');
    expect(enReadback.isNativeScript).toBe(false);
    expect(enReadback.text).toBe(buildSafetyReadbackScript(codeSwitched).spokenText);

    const missingGroup = parseVoiceRequest('need blood urgent');
    expect(getLocalizedSpokenReadback(missingGroup, 'hi-IN').text).toContain('ब्लड ग्रुप');
    expect(getLocalizedSpokenReadback(missingGroup, 'kn-IN').text).toContain('ರಕ್ತದ ಗುಂಪು');
    expect(getLocalizedSpokenReadback(missingGroup, 'ta-IN').text).toContain('இரத்த வகை');
  });
});
