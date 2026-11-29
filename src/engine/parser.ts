import {
  BLOOD_GROUP_LABELS,
  COMPONENT_LABELS,
  UHI_CORE_VERSION,
  UHI_DOMAIN,
  UHI_FULFILLMENT_TYPE,
  type BloodGroupCode,
  type ComponentCode,
  type ParsedVoiceRequest,
  type SupportedLanguage,
  type UHISearchLocation,
  type UHISearchRequest,
  type UrgencyLevel,
} from '../types/uhi';

const B_START = '(?<![\\p{L}\\p{M}\\p{N}])';
const B_END = '(?![\\p{L}\\p{M}\\p{N}])';

const POS_WORDS =
  '(?:positive|postive|pos|plus|ಪಾಸಿಟಿವ್|पॉजिटिव|पाजिटिव|பாசிட்டிவ்)';
const NEG_WORDS =
  '(?:negative|negetive|negitive|neg|minus|ನೆಗೆಟಿವ್|नेगेटिव|நெகட்டிவ்)';

// Polarity suffixes allowed right after a blood group token (with optional whitespace/hyphen)
const POS_SUFFIX = `(?:\\s*\\+\\s*ve${B_END}|\\s*\\+(?=\\s|$|[.,;!?])|\\s*-?\\s*${POS_WORDS}${B_END})`;
const NEG_SUFFIX = `(?:\\s*-\\s*ve${B_END}|\\s*-(?=\\s|$|[.,;!?])|\\s*-?\\s*${NEG_WORDS}${B_END})`;

const FILLER_TOKENS = new Set([
  'uh',
  'uhh',
  'uhhh',
  'um',
  'umm',
  'hmm',
  'hello',
  'hi',
  'hey',
  'testing',
  'test',
  'mic',
  'microphone',
  'check',
  'checking',
  'please',
  'sir',
  'madam',
  'maam',
  'namaskara',
  'namaste',
  'vanakkam',
]);

const MEDICAL_CONTEXT_RE = new RegExp(
  `${B_START}(?:blood|unit|units|bag|bags|bottle|bottles|packet|packets|pouch|prbc|rbc|wb|whole|packed|ffp|plasma|sdp|rdp|platelet|platelets|apheresis|sagm|irradiated|leukoreduced|leucoreduced|leukofiltered|transfusion|donor|group|rakta|raktha|khoon|raththam|ರಕ್ತ|ಯೂನಿಟ್|ಪ್ಲೇಟ್ಲೆಟ್|ಪ್ಲಾಸ್ಮಾ|रक्त|खून|यूनिट|प्लेटलेट|प्लाज्मा|இரத்தம்|யூனிட்|பிளேட்லெட்|பிளாஸ்மா)${B_END}`,
  'iu',
);

const KANNADA_SCRIPT_RE = /[\u0C80-\u0CFF]/u;
const DEVANAGARI_SCRIPT_RE = /[\u0900-\u097F]/u;
const TAMIL_SCRIPT_RE = /[\u0B80-\u0BFF]/u;

const KANGLISH_VOCAB_RE = new RegExp(
  `${B_START}(?:bega|turtu|ondu|ondhu|eradu|yeradu|mooru|muru|naalku|nalku|aidu|aidhu|beku|ivattu|hatra|hathra|yella|rakta|raktha|ಆಸ್ಪತ್ರೆ|ಬೇಕು|ತುರ್ತು|ಬೇಗ|ಒಂದು|ಎರಡು|ಮೂರು|ನಾಲ್ಕು|ಇವತ್ತು)${B_END}`,
  'iu',
);

const HINGLISH_VOCAB_RE = new RegExp(
  `${B_START}(?:bhai|jaldi|turant|abhi|ek|teen|chaar|paanch|panch|chahiye|mujhe|hamein|hume|ke|paas|mein|khoon|aaj|sabhi|अर्जेंट|तुरंत|जल्दी|अभी|चाहिए|यूनिट|एक|दो|तीन|चार|आज)${B_END}`,
  'iu',
);

const TANGLISH_VOCAB_RE = new RegExp(
  `${B_START}(?:udane|oru|onnu|rendu|irandu|moonu|moondru|naalu|anju|venum|vendum|avasaram|innaiku|raththam|kitta|உடனே|அவசரம்|தீவிர|வேண்டும்|ஒரு|இரண்டு|மூன்று|நான்கு|இன்று)${B_END}`,
  'iu',
);

const HINGLISH_DO_CUES = new Set([
  'bhai',
  'jaldi',
  'turant',
  'mujhe',
  'chahiye',
  'de',
  'dedo',
  'abhi',
  'hamein',
  'hume',
]);

const DO_FOLLOW_NOUNS = new Set([
  'unit',
  'units',
  'bag',
  'bags',
  'bottle',
  'bottles',
  'packet',
  'packets',
  'pouch',
  'pouches',
  'blood',
  'khoon',
  'rakta',
  'prbc',
  'platelet',
  'platelets',
  'sdp',
  'rdp',
  'ffp',
  'plasma',
]);

const QUANTITY_NOUN_PATTERN =
  '(?:units?|bags?|bottles?|packets?|pouches?|packs?|ಯೂನಿಟ್|ಯುನಿಟ್|ಬ್ಯಾಗ್|यूनिट|बैग|बोतल|யூனிட்|பாக்கெட்|பைகள்|பை)';

const NON_UNIT_FOLLOW_PATTERN =
  '(?:hours?|hrs?|h|minutes?|mins?|seconds?|secs?|stage|block|cross|main|phase|sector|road|rd|feet|ft|km|am|pm|st|nd|th)';

const WORD_NUMBERS: ReadonlyArray<readonly [string, number]> = [
  ['twenty', 20],
  ['fifteen', 15],
  ['twelve', 12],
  ['eleven', 11],
  ['ten', 10],
  ['nine', 9],
  ['eight', 8],
  ['seven', 7],
  ['six', 6],
  ['five', 5],
  ['four', 4],
  ['three', 3],
  ['two', 2],
  ['single', 1],
  ['one', 1],
  // Kannada / Kanglish
  ['hattu', 10],
  ['ombattu', 9],
  ['entu', 8],
  ['elu', 7],
  ['aidhu', 5],
  ['aidu', 5],
  ['naalku', 4],
  ['nalku', 4],
  ['mooru', 3],
  ['muru', 3],
  ['yeradu', 2],
  ['eradu', 2],
  ['ondhu', 1],
  ['ondu', 1],
  ['ಒಂದು', 1],
  ['ಎರಡು', 2],
  ['ಮೂರು', 3],
  ['ನಾಲ್ಕು', 4],
  ['ಐದು', 5],
  // Hindi / Hinglish (excluding Latin "do" which uses strict context check)
  ['das', 10],
  ['nau', 9],
  ['aath', 8],
  ['saat', 7],
  ['chhah', 6],
  ['cheh', 6],
  ['paanch', 5],
  ['panch', 5],
  ['chaar', 4],
  ['char', 4],
  ['teen', 3],
  ['ek', 1],
  ['एक', 1],
  ['दो', 2],
  ['तीन', 3],
  ['चार', 4],
  ['पांच', 5],
  ['पाँच', 5],
  // Tamil / Tanglish
  ['pathu', 10],
  ['onbathu', 9],
  ['ettu', 8],
  ['ezhu', 7],
  ['aaru', 6],
  ['ainthu', 5],
  ['anju', 5],
  ['naangu', 4],
  ['naalu', 4],
  ['moondru', 3],
  ['moonu', 3],
  ['irandu', 2],
  ['rendu', 2],
  ['onnu', 1],
  ['oru', 1],
  ['ஒரு', 1],
  ['இரண்டு', 2],
  ['ரெண்டு', 2],
  ['மூன்று', 3],
  ['நான்கு', 4],
  ['ஐந்து', 5],
];

const COMPONENT_RULES: ReadonlyArray<{ code: ComponentCode; pattern: RegExp }> = [
  {
    code: '14',
    pattern: new RegExp(
      `${B_START}(?:single\\s+donor\\s+platelets?|sdp|apheresis(?:\\s+platelets?)?|jumbo\\s+(?:pack|platelets?)|ಎಸ್‌?ಡಿಪಿ|एसडीपी|எஸ்டிபி)${B_END}`,
      'iu',
    ),
  },
  {
    code: '20',
    pattern: new RegExp(`${B_START}platelets?\\s+concentrate${B_END}`, 'iu'),
  },
  {
    code: '23',
    pattern: new RegExp(
      `${B_START}(?:random\\s+donor\\s+platelets?|rdp|platelets?|ಪ್ಲೇಟ್‌?ಲೆಟ್(?:ಸ್)?|प्लेटलेट(?:्स)?|பிளேட்லெட்(?:ஸ்)?|தட்டணுக்கள்)${B_END}`,
      'iu',
    ),
  },
  {
    code: '28',
    pattern: new RegExp(`${B_START}sagm(?:\\s+(?:prbc|rbc))?${B_END}`, 'iu'),
  },
  {
    code: '29',
    pattern: new RegExp(`${B_START}irradiated(?:\\s+(?:prbc|rbc|red\\s+cells?|blood))?${B_END}`, 'iu'),
  },
  {
    code: '30',
    pattern: new RegExp(
      `${B_START}(?:leukoreduced|leucoreduced|leuko\\s+reduced|leuco\\s+reduced|leukofiltered|leucofiltered|ld[-\\s]+prbc)${B_END}`,
      'iu',
    ),
  },
  {
    code: '13',
    pattern: new RegExp(
      `${B_START}(?:fresh\\s+frozen\\s+plasma|ffp|plasma|ಪ್ಲಾಸ್ಮ[ಾ]?|प्ला[ज्ज़]्मा|பிளாஸ்மா)${B_END}`,
      'iu',
    ),
  },
  {
    code: '12',
    pattern: new RegExp(
      `${B_START}(?:prbc|p\\.r\\.b\\.c\\.?|packed\\s+red(?:\\s+blood)?(?:\\s+cells?)?|packed\\s+cells?|rbc|red\\s+blood\\s+cells?|red\\s+cells?)${B_END}`,
      'iu',
    ),
  },
  {
    code: '11',
    pattern: new RegExp(`${B_START}(?:whole\\s+blood|full\\s+blood|wb)${B_END}`, 'iu'),
  },
];

const BENGALURU_LOCATIONS: ReadonlyArray<{ canonical: string; pattern: RegExp }> = [
  { canonical: 'New Thippasandra', pattern: new RegExp(`${B_START}new\\s+thippasandra${B_END}`, 'iu') },
  { canonical: 'Thippasandra', pattern: new RegExp(`${B_START}thippasandra${B_END}`, 'iu') },
  { canonical: 'Old Airport Road', pattern: new RegExp(`${B_START}old\\s+airport\\s+(?:road|rd)${B_END}`, 'iu') },
  { canonical: 'Kempegowda Nagar', pattern: new RegExp(`${B_START}(?:kempegowda\\s+nagar|kg\\s+nagar)${B_END}`, 'iu') },
  { canonical: 'Race Course Road', pattern: new RegExp(`${B_START}race\\s*course(?:\\s+(?:road|rd))?${B_END}`, 'iu') },
  { canonical: 'Electronic City', pattern: new RegExp(`${B_START}electronics?\\s+city${B_END}`, 'iu') },
  { canonical: 'KR Market', pattern: new RegExp(`${B_START}(?:k\\.?\\s*r\\.?\\s*market|city\\s+market|kalasipalya)${B_END}`, 'iu') },
  { canonical: 'MG Road', pattern: new RegExp(`${B_START}m\\.?\\s*g\\.?\\s*(?:road|rd)${B_END}`, 'iu') },
  { canonical: 'St Johns', pattern: new RegExp(`${B_START}(?:st\\.?|saint)\\s*john'?s?${B_END}`, 'iu') },
  { canonical: 'Manipal', pattern: new RegExp(`${B_START}manipal(?:\\s+hospital)?${B_END}`, 'iu') },
  { canonical: 'Victoria', pattern: new RegExp(`${B_START}(?:victoria(?:\\s+hospital)?|bmcri)${B_END}`, 'iu') },
  { canonical: 'Narayana', pattern: new RegExp(`${B_START}narayana(?:\\s+(?:health|hrudayalaya))?${B_END}`, 'iu') },
  { canonical: 'Bowring', pattern: new RegExp(`${B_START}(?:bowring|lady\\s+curzon)${B_END}`, 'iu') },
  { canonical: 'Rashtrotthana', pattern: new RegExp(`${B_START}rashtrotthana${B_END}`, 'iu') },
  { canonical: 'TTK', pattern: new RegExp(`${B_START}(?:ttk|bmst)${B_END}`, 'iu') },
  { canonical: 'Koramangala', pattern: new RegExp(`${B_START}(?:koramangala|kormangala|koramangla|ಕೋರಮಂಗಲ)${B_END}`, 'iu') },
  { canonical: 'Indiranagar', pattern: new RegExp(`${B_START}(?:indira\\s*nagar|ಇಂದಿರಾನಗರ)${B_END}`, 'iu') },
  { canonical: 'Whitefield', pattern: new RegExp(`${B_START}(?:white\\s*field|ವೈಟ್‌?ಫೀಲ್ಡ್)${B_END}`, 'iu') },
  { canonical: 'Jayanagar', pattern: new RegExp(`${B_START}(?:jaya\\s*nagar|ಜಯನಗರ)${B_END}`, 'iu') },
  { canonical: 'Malleswaram', pattern: new RegExp(`${B_START}(?:mallesh?waram|ಮಲ್ಲೇಶ್ವರಂ)${B_END}`, 'iu') },
  { canonical: 'Shivajinagar', pattern: new RegExp(`${B_START}(?:shivaji\\s*nagar|ಶಿವಾಜಿನಗರ)${B_END}`, 'iu') },
  { canonical: 'Bommasandra', pattern: new RegExp(`${B_START}(?:bommasandra|ಬೊಮ್ಮಸಂದ್ರ)${B_END}`, 'iu') },
  { canonical: 'Marathahalli', pattern: new RegExp(`${B_START}maratha?halli${B_END}`, 'iu') },
  { canonical: 'Hebbal', pattern: new RegExp(`${B_START}(?:hebbal|ಹೆಬ್ಬಾಳ)${B_END}`, 'iu') },
  { canonical: 'Yelahanka', pattern: new RegExp(`${B_START}(?:yelahanka|ಯಲಹಂಕ)${B_END}`, 'iu') },
  { canonical: 'HSR', pattern: new RegExp(`${B_START}hsr(?:\\s+layout)?${B_END}`, 'iu') },
  { canonical: 'BTM', pattern: new RegExp(`${B_START}btm(?:\\s+layout)?${B_END}`, 'iu') },
  { canonical: 'HAL', pattern: new RegExp(`${B_START}hal${B_END}`, 'iu') },
];

const CRITICAL_URGENCY_RE = new RegExp(
  `${B_START}(?:emergency|urgently|urgent|immediately|immediate|right\\s+now|now|stat|asap|accident|trauma|bleeding|ha?emorrhage|icu|ot|surgery|operation|critical|turant|jaldi|abhi|bega|turtu|udane|avasaram|ತುರ್ತು|ಬೇಗ|ತಕ್ಷಣ|अर्जेंट|तुरंत|जल्दी|अभी|தீவிர|அவசரம்|உடனே)${B_END}`,
  'iu',
);

const URGENT_2H_RE = new RegExp(
  `${B_START}(?:within\\s+2\\s+hours?|2\\s+hours?|two\\s+hours?|today|soon|evening|tonight|ivattu|aaj|innaiku|ಇವತ್ತು|आज|இன்று)${B_END}`,
  'iu',
);

function normalizeTranscriptText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[–—−]/gu, '-')
    .replace(/[’‘]/gu, "'")
    .replace(/\ba\.b\.?(?=\s|$|[+-])/giu, 'ab')
    .replace(/\s+/gu, ' ');
}

function parseBloodGroup(normalized: string): {
  code: BloodGroupCode | null;
  missingRhPolarity: boolean;
} {
  // 1. Bombay phenotype FIRST ('22' Oh+Ve, '23' Oh-Ve)
  const hasBombayCue = new RegExp(`${B_START}(?:bombay|hh)${B_END}`, 'iu').test(normalized);
  if (
    new RegExp(`${B_START}(?:bombay|hh)(?:\\s+oh)?${POS_SUFFIX}`, 'iu').test(normalized) ||
    new RegExp(`${B_START}oh\\s*\\+(?:\\s*ve${B_END}|(?=\\s|$|[.,;!?]))`, 'iu').test(normalized) ||
    new RegExp(`${B_START}oh\\s+positive${B_END}`, 'iu').test(normalized)
  ) {
    return { code: '22', missingRhPolarity: false };
  }

  if (
    new RegExp(`${B_START}(?:bombay|hh)(?:\\s+oh)?${NEG_SUFFIX}`, 'iu').test(normalized) ||
    new RegExp(`${B_START}oh\\s*-(?:\\s*ve${B_END}|(?=\\s|$|[.,;!?]))`, 'iu').test(normalized) ||
    (hasBombayCue && new RegExp(`${B_START}oh\\s+${NEG_WORDS}${B_END}`, 'iu').test(normalized))
  ) {
    return { code: '23', missingRhPolarity: false };
  }

  if (hasBombayCue) {
    return { code: null, missingRhPolarity: true };
  }

  // 2. AB group BEFORE A or B ('17' AB+Ve, '18' AB-Ve)
  const abBase = '(?:ab|a\\s+b|ಎಬಿ|एबी|ஏபி)';
  if (new RegExp(`${B_START}${abBase}${POS_SUFFIX}`, 'iu').test(normalized)) {
    return { code: '17', missingRhPolarity: false };
  }
  if (new RegExp(`${B_START}${abBase}${NEG_SUFFIX}`, 'iu').test(normalized)) {
    return { code: '18', missingRhPolarity: false };
  }

  // 3. O group aliases: o, oh, zero, 0 ('15' O+Ve, '16' O-Ve)
  const oBase = '(?:o|oh|zero|0|ಓ|ಒ|ओ|ஓ|ஒ)';
  if (new RegExp(`${B_START}${oBase}${POS_SUFFIX}`, 'iu').test(normalized)) {
    return { code: '15', missingRhPolarity: false };
  }
  if (new RegExp(`${B_START}${oBase}${NEG_SUFFIX}`, 'iu').test(normalized)) {
    return { code: '16', missingRhPolarity: false };
  }

  // 4. B group aliases: b, be, bee, bi ONLY when paired with polarity ('13' B+Ve, '14' B-Ve)
  const bStrictWordPolarityPos = `(?:be|bee|bi)\\s+${POS_WORDS}${B_END}`;
  const bStrictWordPolarityNeg = `(?:be|bee|bi)\\s+${NEG_WORDS}${B_END}`;
  const bSymbolOrWordBase = '(?:b|ಬಿ|बी|பி)';
  if (
    new RegExp(`${B_START}(?:${bSymbolOrWordBase}${POS_SUFFIX}|${bStrictWordPolarityPos})`, 'iu').test(
      normalized,
    )
  ) {
    return { code: '13', missingRhPolarity: false };
  }
  if (
    new RegExp(`${B_START}(?:${bSymbolOrWordBase}${NEG_SUFFIX}|${bStrictWordPolarityNeg})`, 'iu').test(
      normalized,
    )
  ) {
    return { code: '14', missingRhPolarity: false };
  }

  // 5. A group ('11' A+Ve, '12' A-Ve)
  const aBase = '(?:a|ಎ|ए|ஏ)';
  if (new RegExp(`${B_START}${aBase}${POS_SUFFIX}`, 'iu').test(normalized)) {
    return { code: '11', missingRhPolarity: false };
  }
  if (new RegExp(`${B_START}${aBase}${NEG_SUFFIX}`, 'iu').test(normalized)) {
    return { code: '12', missingRhPolarity: false };
  }

  // 6. Wildcard ('-1')
  if (
    new RegExp(
      `${B_START}(?:all\\s+blood(?:\\s+groups?)?|any\\s+blood(?:\\s+groups?)?|all\\s+groups?|yella(?:\\s+(?:blood|groups?|rakta|raktha))?|sabhi(?:\\s+(?:blood|groups?|khoon|rakta))?)${B_END}`,
      'iu',
    ).test(normalized)
  ) {
    return { code: '-1', missingRhPolarity: false };
  }

  // 7. Missing Rh Polarity Guardrail (bare A, B, AB, O next to blood/unit/component context)
  const contextNoun =
    '(?:blood|group|units?|bags?|prbc|rbc|wb|ffp|plasma|sdp|rdp|platelets?|rakta|raktha|khoon|raththam)';
  const bareNonArticleGroup = '(?:ab|b|o)';
  const hasBareGroupNearContext =
    new RegExp(
      `${B_START}(?:${contextNoun}\\s+${bareNonArticleGroup}|${bareNonArticleGroup}\\s+${contextNoun})${B_END}`,
      'iu',
    ).test(normalized) ||
    // For letter 'A', avoid indefinite article "a unit" / "a bag" — match "units A blood", "A blood", "blood group A", "A PRBC"
    new RegExp(
      `${B_START}(?:(?:units?|bags?|group)\\s+a|a\\s+(?:blood|group|prbc|rbc|ffp|plasma|sdp|rdp|platelets?))${B_END}`,
      'iu',
    ).test(normalized);

  if (hasBareGroupNearContext) {
    return { code: null, missingRhPolarity: true };
  }

  return { code: null, missingRhPolarity: false };
}

function parseComponent(normalized: string): {
  componentCode: ComponentCode;
  componentWasDefaulted: boolean;
} {
  for (const rule of COMPONENT_RULES) {
    if (rule.pattern.test(normalized)) {
      return { componentCode: rule.code, componentWasDefaulted: false };
    }
  }
  return { componentCode: '12', componentWasDefaulted: true };
}

function parseUnits(normalized: string): { units: number; wasClamped: boolean; explicit: boolean } {
  let rawQty: number | null = null;

  // 1. Arabic digits followed directly by a quantity noun (e.g., "25 units", "2 bags")
  const digitWithNoun = normalized.match(
    new RegExp(`${B_START}(\\d{1,3})\\s*${QUANTITY_NOUN_PATTERN}${B_END}`, 'iu'),
  );
  if (digitWithNoun) {
    const parsedInt = Number.parseInt(digitWithNoun[1], 10);
    if (parsedInt >= 1) {
      rawQty = parsedInt;
    }
  }

  // 2. Multilingual number words (non-"do")
  if (rawQty === null) {
    for (const [word, val] of WORD_NUMBERS) {
      const wordRe = new RegExp(
        `${B_START}${word}(?!\\s+${NON_UNIT_FOLLOW_PATTERN}${B_END})${B_END}`,
        'iu',
      );
      if (wordRe.test(normalized)) {
        rawQty = val;
        break;
      }
    }
  }

  // 3. Strict Hinglish "do" (= 2) guardrail
  if (rawQty === null) {
    const cleanTokens = normalized
      .replace(/[.,;!?()]/gu, ' ')
      .trim()
      .split(/\s+/u);
    for (let i = 0; i < cleanTokens.length; i += 1) {
      if (cleanTokens[i] === 'do') {
        const prev = i > 0 ? cleanTokens[i - 1] : '';
        const next = i + 1 < cleanTokens.length ? cleanTokens[i + 1] : '';
        if (next === 'you' || next === 'we' || next === 'they' || next === 'i' || next === 'not') {
          continue;
        }
        if (DO_FOLLOW_NOUNS.has(next) || HINGLISH_DO_CUES.has(prev)) {
          rawQty = 2;
          break;
        }
      }
    }
  }

  // 4. Standalone Arabic digits >= 1 before blood/medical context (excluding "0 negative", "2 hours", "3rd stage")
  if (rawQty === null) {
    const standaloneDigit = normalized.match(
      new RegExp(
        `${B_START}([1-9]\\d?)(?!\\s*(?:${NON_UNIT_FOLLOW_PATTERN}|\\+|-|positive|negative|plus|minus)${B_END})\\s+(?:bombay|hh|ab|o|oh|b|a|prbc|sdp|rdp|ffp|platelets?|plasma|whole|blood)${B_END}`,
        'iu',
      ),
    );
    if (standaloneDigit) {
      rawQty = Number.parseInt(standaloneDigit[1], 10);
    }
  }

  if (rawQty === null) {
    return { units: 1, wasClamped: false, explicit: false };
  }

  if (rawQty > 10) {
    return { units: 10, wasClamped: true, explicit: true };
  }

  return { units: Math.max(1, rawQty), wasClamped: false, explicit: true };
}

function detectUrgency(normalized: string): UrgencyLevel {
  if (CRITICAL_URGENCY_RE.test(normalized)) {
    return 'CRITICAL_NOW';
  }
  if (URGENT_2H_RE.test(normalized)) {
    return 'URGENT_2H';
  }
  return 'STANDARD';
}

function detectLanguage(normalized: string): SupportedLanguage {
  const hasKannadaScript = KANNADA_SCRIPT_RE.test(normalized);
  const hasDevanagariScript = DEVANAGARI_SCRIPT_RE.test(normalized);
  const hasTamilScript = TAMIL_SCRIPT_RE.test(normalized);

  // Multi-letter English words excluding pure blood-group symbols (ab, oh)
  const latinWords = normalized.match(/\b[a-z]{2,}\b/gu) ?? [];
  const hasEnglishWords = latinWords.some((w) => w !== 'ab' && w !== 'oh');

  if (hasKannadaScript) {
    return hasEnglishWords ? 'code-switched' : 'kn-IN';
  }
  if (hasDevanagariScript) {
    return hasEnglishWords ? 'code-switched' : 'hi-IN';
  }
  if (hasTamilScript) {
    return hasEnglishWords ? 'code-switched' : 'ta-IN';
  }

  const hasKanglish = KANGLISH_VOCAB_RE.test(normalized);
  const hasHinglish =
    HINGLISH_VOCAB_RE.test(normalized) ||
    /\b(?:bhai|jaldi|turant|mujhe|chahiye)\s+do\b/iu.test(normalized);
  const hasTanglish = TANGLISH_VOCAB_RE.test(normalized);

  if (hasKanglish || hasHinglish || hasTanglish) {
    return hasEnglishWords ? 'code-switched' : hasKanglish ? 'kn-IN' : hasHinglish ? 'hi-IN' : 'ta-IN';
  }

  return 'en-IN';
}

function extractLocationHint(normalized: string): string | null {
  for (const loc of BENGALURU_LOCATIONS) {
    if (loc.pattern.test(normalized)) {
      return loc.canonical;
    }
  }
  return null;
}

export function parseVoiceRequest(
  rawTranscript: string,
  sttConfidence?: number,
): ParsedVoiceRequest {
  const normalizedTranscript = normalizeTranscriptText(rawTranscript);
  const warnings: string[] = [];

  const rawTokens = normalizedTranscript
    .replace(/[.,;!?()]/gu, ' ')
    .trim()
    .split(/\s+/u)
    .filter((t) => t.length > 0);
  const meaningfulTokens = rawTokens.filter((t) => !FILLER_TOKENS.has(t));

  const { code: bloodGroupCode, missingRhPolarity } = parseBloodGroup(normalizedTranscript);
  const { componentCode, componentWasDefaulted } = parseComponent(normalizedTranscript);
  const hasMedicalSignal =
    bloodGroupCode !== null ||
    missingRhPolarity ||
    !componentWasDefaulted ||
    MEDICAL_CONTEXT_RE.test(normalizedTranscript);

  // 1. Empty / Very Short / Noisy Non-Medical Input Guardrail
  if (
    normalizedTranscript.length === 0 ||
    (meaningfulTokens.length < 2 && bloodGroupCode === null && componentWasDefaulted) ||
    !hasMedicalSignal
  ) {
    warnings.push(
      'No recognizable emergency blood request detected. Please state blood group (Positive/Negative), component, and units.',
    );
    const emptyConfidence = normalizedTranscript.length === 0 ? 0.05 : 0.15;
    return {
      rawTranscript,
      normalizedTranscript,
      bloodGroupCode: null,
      componentCode: '12',
      componentWasDefaulted: true,
      units: 1,
      urgency: 'STANDARD',
      detectedLanguage: detectLanguage(normalizedTranscript),
      locationHint: extractLocationHint(normalizedTranscript),
      confidence: emptyConfidence,
      needsClarification: true,
      warnings,
    };
  }

  // 2. Blood Group & Rh Guardrails
  if (missingRhPolarity) {
    warnings.push(
      'Blood group stated without Rh polarity (Positive/Negative). Never guessing Rh in emergency dispatch — please confirm Positive (+Ve) or Negative (-Ve).',
    );
  } else if (bloodGroupCode === null) {
    warnings.push(
      'Blood group not specified. Please confirm patient blood group and Rh factor (Positive/Negative).',
    );
  }

  // 3. Component Defaulting Guardrail
  if (componentWasDefaulted) {
    warnings.push(
      'Component not specified; defaulted to PRBC (code 12). Confirm if Whole Blood or Platelets needed.',
    );
  }

  // 4. Units & Clamping Guardrail
  const { units, wasClamped, explicit: explicitUnits } = parseUnits(normalizedTranscript);
  if (wasClamped) {
    warnings.push(
      'Requested quantity exceeds single emergency dispatch cap (10 units); clamped to 10.',
    );
  }

  // 5. Urgency, Language, Location Hint
  const urgency = detectUrgency(normalizedTranscript);
  const detectedLanguage = detectLanguage(normalizedTranscript);
  const locationHint = extractLocationHint(normalizedTranscript);

  // 6. Deterministic Confidence Calculation
  let parserConfidence = 0;
  if (bloodGroupCode !== null) {
    parserConfidence += 0.55;
  } else if (missingRhPolarity) {
    parserConfidence += 0.25;
  } else {
    parserConfidence += 0.2;
  }

  parserConfidence += componentWasDefaulted ? 0.14 : 0.25;
  parserConfidence += explicitUnits ? 0.1 : 0.05;
  parserConfidence += locationHint !== null || urgency !== 'STANDARD' ? 0.1 : 0.05;

  if (wasClamped) {
    parserConfidence -= 0.08;
  }

  parserConfidence = Math.min(0.99, Math.max(0.05, parserConfidence));

  let finalConfidence = parserConfidence;
  if (sttConfidence !== undefined && Number.isFinite(sttConfidence)) {
    const clampedStt = Math.min(1, Math.max(0, sttConfidence));
    finalConfidence =
      0.65 * Math.min(parserConfidence, clampedStt) +
      0.35 * Math.max(parserConfidence, clampedStt);
    if (clampedStt < 0.6) {
      warnings.push(
        `Low speech recognition confidence (${Math.round(clampedStt * 100)}%); please verify blood group and quantity.`,
      );
    }
  }

  const confidence = Math.round(finalConfidence * 100) / 100;
  const needsClarification = bloodGroupCode === null || confidence < 0.6;

  return {
    rawTranscript,
    normalizedTranscript,
    bloodGroupCode,
    componentCode,
    componentWasDefaulted,
    units,
    urgency,
    detectedLanguage,
    locationHint,
    confidence,
    needsClarification,
    warnings,
  };
}

function generateUHIId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function buildUHISearchRequest(
  parsed: ParsedVoiceRequest,
  options: {
    location: UHISearchLocation;
    transactionId?: string;
    messageId?: string;
  },
): UHISearchRequest {
  const bloodGroupCode: BloodGroupCode = parsed.bloodGroupCode ?? '-1';
  const componentCode: ComponentCode = parsed.componentCode;

  const startLocation =
    options.location.mode === 'GPS_RADIUS'
      ? {
          gps: options.location.gps ?? `${options.location.lat},${options.location.lng}`,
          circle: {
            radius: {
              type: 'CONSTANT' as const,
              value: String(options.location.radius_km),
              unit: 'km' as const,
            },
          },
        }
      : {
          state: {
            code: options.location.state_code,
            ...(options.location.state_name ? { name: options.location.state_name } : {}),
          },
          district: {
            code: options.location.district_code,
            ...(options.location.district_name ? { name: options.location.district_name } : {}),
          },
        };

  return {
    context: {
      domain: UHI_DOMAIN,
      country: 'IND',
      city: 'std:080',
      action: 'search',
      core_version: UHI_CORE_VERSION,
      consumer_id: 'raktping-eua.abdm.gov.in',
      consumer_uri: 'https://raktping.local/uhi/v1',
      transaction_id: options.transactionId ?? generateUHIId('txn'),
      message_id: options.messageId ?? generateUHIId('msg'),
      timestamp: new Date().toISOString(),
      ttl: 'PT30S',
    },
    message: {
      intent: {
        item: {
          descriptor: {
            code: bloodGroupCode,
            name: BLOOD_GROUP_LABELS[bloodGroupCode],
          },
        },
        category: {
          descriptor: {
            code: componentCode,
            name: COMPONENT_LABELS[componentCode],
          },
        },
        fulfillment: {
          type: UHI_FULFILLMENT_TYPE,
          start: {
            location: startLocation,
          },
          tags: {
            units_requested: String(parsed.units),
            urgency: parsed.urgency,
            location_mode: options.location.mode,
          },
        },
      },
    },
  };
}
