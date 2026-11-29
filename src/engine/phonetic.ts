import {
  BLOOD_GROUP_LABELS,
  COMPONENT_LABELS,
  type BloodGroupCode,
  type ComponentCode,
  type ParsedVoiceRequest,
} from '../types/uhi';

export type VerbalConfirmationResult = 'CONFIRM' | 'REJECT' | 'UNCLEAR';

export type TTSLanguageKey = 'en' | 'hi' | 'kn' | 'ta';
export type UILocaleCode = 'en-IN' | 'kn-IN' | 'hi-IN' | 'ta-IN';

export interface LocalizedSpokenReadback {
  text: string;
  ttsLang: TTSLanguageKey;
  isNativeScript: boolean;
}

export interface SafetyReadbackScript {
  spokenText: string;
  displayPhonetic: string;
  confirmPrompt: string;
  shortSummary: string;
}

const PHONETIC_BLOOD_GROUP_MAP: Record<BloodGroupCode, string> = {
  '11': 'A as in Agra, Positive',
  '12': 'A as in Agra, Negative',
  '13': 'B as in Bangalore, Positive',
  '14': 'B as in Bangalore, Negative',
  '15': 'O as in Oscar, Positive',
  '16': 'O as in Oscar, Negative',
  '17': 'A-B as in Agra Bangalore, Positive',
  '18': 'A-B as in Agra Bangalore, Negative',
  '22': 'Rare Bombay O-H, Positive',
  '23': 'Rare Bombay O-H, Negative',
  '-1': 'All Blood Groups',
};

const STANDARD_CONFIRM_PROMPT =
  'Say Yes, Haan, or Sari to broadcast now, or say No to edit.';

const CLARIFICATION_PROMPT =
  'Please state the blood group with Positive or Negative, for example O Negative PRBC.';

const B_START = '(?<![\\p{L}\\p{M}\\p{N}])';
const B_END = '(?![\\p{L}\\p{M}\\p{N}])';

const CONFIRM_RE = new RegExp(
  `${B_START}(?:yes|yeah|yep|confirm|correct|ok|okay|go\\s+ahead|broadcast|proceed|right|haan|han|ha|ji\\s+haan|ji|sahi|theek\\s+hai|theek|bhejo|sari|haudu|houdu|howdu|aama|aamam|ama|seri|हां|हाँ|जी|सही|ಹೌದು|ಸರಿ|சரி|ஆமா|ஆமாம்)${B_END}`,
  'iu',
);

const REJECT_RE = new RegExp(
  `${B_START}(?:no|nope|wrong|cancel|edit|change|stop|wait|incorrect|nahi|nahin|na|galat|mat|ruko|beda|illa|tappu|vendam|illai|thappu|नहीं|गलत|ಬೇಡ|ಇಲ್ಲ|ತಪ್ಪು|வேண்டாம்|இல்லை)${B_END}`,
  'iu',
);

const PREFERRED_INDIAN_VOICE_NAME_RE =
  /(?:google|microsoft|apple|rishi|veena|isha|sangeeta|neerja|prabhat|natural|siri)/i;

export function formatPhoneticBloodGroup(code: BloodGroupCode): string {
  return PHONETIC_BLOOD_GROUP_MAP[code];
}

export function buildSafetyReadbackScript(parsed: ParsedVoiceRequest): SafetyReadbackScript {
  if (parsed.bloodGroupCode === null) {
    return {
      spokenText: `Safety check paused: blood group or Rh Positive Negative factor is missing. ${CLARIFICATION_PROMPT}`,
      displayPhonetic: 'Blood Group & Rh Factor Required',
      confirmPrompt: CLARIFICATION_PROMPT,
      shortSummary: 'Clarification needed: Blood group & Positive/Negative Rh factor',
    };
  }

  const displayPhonetic = formatPhoneticBloodGroup(parsed.bloodGroupCode);
  const unitText = parsed.units === 1 ? '1 unit' : `${parsed.units} units`;
  const componentName = COMPONENT_LABELS[parsed.componentCode];
  const componentClause = parsed.componentWasDefaulted
    ? `defaulted to ${componentName} (packed red cells — say No if you need Whole Blood or Platelets)`
    : componentName;
  const locationClause = parsed.locationHint ? ` near ${parsed.locationHint}` : '';

  const spokenText = `Confirming ${unitText} of ${displayPhonetic}, ${componentClause}${locationClause}. ${STANDARD_CONFIRM_PROMPT}`;
  const shortSummary = `${unitText} · ${BLOOD_GROUP_LABELS[parsed.bloodGroupCode]} · ${componentName}${
    parsed.componentWasDefaulted ? ' (defaulted)' : ''
  }${parsed.locationHint ? ` · ${parsed.locationHint}` : ''}`;

  return {
    spokenText,
    displayPhonetic,
    confirmPrompt: STANDARD_CONFIRM_PROMPT,
    shortSummary,
  };
}

export function parseVerbalConfirmation(rawTranscript: string): VerbalConfirmationResult {
  const normalized = rawTranscript.trim().toLowerCase().replace(/\s+/gu, ' ');
  if (normalized.length === 0) {
    return 'UNCLEAR';
  }

  const hasConfirm = CONFIRM_RE.test(normalized);
  const hasReject = REJECT_RE.test(normalized);

  // Ambiguity Guardrail: never dispatch if both confirm and reject cues appear, or neither
  if ((hasConfirm && hasReject) || (!hasConfirm && !hasReject)) {
    return 'UNCLEAR';
  }

  return hasConfirm ? 'CONFIRM' : 'REJECT';
}

export function selectPreferredIndianVoice(
  voices: ReadonlyArray<{ lang: string; name: string }>,
): number {
  if (voices.length === 0) {
    return -1;
  }

  const normalizedLangs = voices.map((v) => v.lang.trim().toLowerCase().replace(/_/g, '-'));

  // 1a. Preferred high-clarity en-IN voice (Google / Apple / Microsoft Indian English)
  const preferredEnInIndex = voices.findIndex(
    (v, idx) =>
      (normalizedLangs[idx] === 'en-in' || normalizedLangs[idx].startsWith('en-in-')) &&
      PREFERRED_INDIAN_VOICE_NAME_RE.test(v.name),
  );
  if (preferredEnInIndex !== -1) {
    return preferredEnInIndex;
  }

  // 1b. Any en-IN voice
  const anyEnInIndex = normalizedLangs.findIndex(
    (lang) => lang === 'en-in' || lang.startsWith('en-in-'),
  );
  if (anyEnInIndex !== -1) {
    return anyEnInIndex;
  }

  // 2. Fallback to en-GB
  const enGbIndex = normalizedLangs.findIndex(
    (lang) => lang === 'en-gb' || lang.startsWith('en-gb-'),
  );
  if (enGbIndex !== -1) {
    return enGbIndex;
  }

  // 3. Fallback to en-US
  const enUsIndex = normalizedLangs.findIndex(
    (lang) => lang === 'en-us' || lang.startsWith('en-us-'),
  );
  if (enUsIndex !== -1) {
    return enUsIndex;
  }

  // 4. Fallback to any English voice
  return normalizedLangs.findIndex((lang) => lang === 'en' || lang.startsWith('en-'));
}


const HI_BLOOD_GROUP_MAP: Record<BloodGroupCode, string> = {
  '11': 'ए पॉज़िटिव',
  '12': 'ए नेगेटिव',
  '13': 'बी पॉज़िटिव',
  '14': 'बी नेगेटिव',
  '15': 'ओ पॉज़िटिव',
  '16': 'ओ नेगेटिव',
  '17': 'ए-बी पॉज़िटिव',
  '18': 'ए-बी नेगेटिव',
  '22': 'रेयर बॉम्बे ओ-एच पॉज़िटिव',
  '23': 'रेयर बॉम्बे ओ-एच नेगेटिव',
  '-1': 'सभी ब्लड ग्रुप',
};

const HI_COMPONENT_MAP: Record<ComponentCode, string> = {
  '11': 'होल ब्लड',
  '12': 'पीआरबीसी (पैक्ड रेड सेल्स)',
  '13': 'एफएफपी (प्लाज़्मा)',
  '14': 'सिंगल डोनर प्लेटलेट (एसडीपी)',
  '20': 'प्लेटलेट कॉन्सेंट्रेट',
  '23': 'रैंडम डोनर प्लेटलेट्स (आरडीपी)',
  '28': 'सैगम पीआरबीसी',
  '29': 'इरैडिएटेड आरबीसी',
  '30': 'ल्यूकोरिड्यूस्ड आरबीसी',
};

const KN_BLOOD_GROUP_MAP: Record<BloodGroupCode, string> = {
  '11': 'ಎ ಪಾಸಿಟಿವ್',
  '12': 'ಎ ನೆಗೆಟಿವ್',
  '13': 'ಬಿ ಪಾಸಿಟಿವ್',
  '14': 'ಬಿ ನೆಗೆಟಿವ್',
  '15': 'ಒ ಪಾಸಿಟಿವ್',
  '16': 'ಒ ನೆಗೆಟಿವ್',
  '17': 'ಎ-ಬಿ ಪಾಸಿಟಿವ್',
  '18': 'ಎ-ಬಿ ನೆಗೆಟಿವ್',
  '22': 'ಅಪರೂಪದ ಬಾಂಬೆ ಒ-ಎಚ್ ಪಾಸಿಟಿವ್',
  '23': 'ಅಪರೂಪದ ಬಾಂಬೆ ಒ-ಎಚ್ ನೆಗೆಟಿವ್',
  '-1': 'ಎಲ್ಲಾ ರಕ್ತ ಗುಂಪುಗಳು',
};

const KN_COMPONENT_MAP: Record<ComponentCode, string> = {
  '11': 'ಸಂಪೂರ್ಣ ರಕ್ತ (ಹೋಲ್ ಬ್ಲಡ್)',
  '12': 'ಪಿಆರ್‌ಬಿಸಿ (ಪ್ಯಾಕ್ಡ್ ಕೆಂಪು ರಕ್ತ ಕಣಗಳು)',
  '13': 'ಎಫ್‌ಎಫ್‌ಪಿ (ಪ್ಲಾಸ್ಮಾ)',
  '14': 'ಸಿಂಗಲ್ ಡೋನರ್ ಪ್ಲೇಟ್‌ಲೆಟ್ (ಎಸ್‌ಡಿಪಿ)',
  '20': 'ಪ್ಲೇಟ್‌ಲೆಟ್ ಕಾನ್ಸೆಂಟ್ರೇಟ್',
  '23': 'ರ್ಯಾಂಡಮ್ ಡೋನರ್ ಪ್ಲೇಟ್‌ಲೆಟ್ಸ್ (ಆರ್‌ಡಿಪಿ)',
  '28': 'ಸ್ಯಾಗಮ್ ಪಿಆರ್‌ಬಿಸಿ',
  '29': 'ಇರೇಡಿಯೇಟೆಡ್ ಆರ್‌ಬಿಸಿ',
  '30': 'ಲ್ಯೂಕೊರೆಡ್ಯೂಸ್ಡ್ ಆರ್‌ಬಿಸಿ',
};

const TA_BLOOD_GROUP_MAP: Record<BloodGroupCode, string> = {
  '11': 'ஏ பாசிட்டிவ்',
  '12': 'ஏ நெகட்டிவ்',
  '13': 'பி பாசிட்டிவ்',
  '14': 'பி நெகட்டிவ்',
  '15': 'ஓ பாசிட்டிவ்',
  '16': 'ஓ நெகட்டிவ்',
  '17': 'ஏ-பி பாசிட்டிவ்',
  '18': 'ஏ-பி நெகட்டிவ்',
  '22': 'அரிய பாம்பே ஓ-எச் பாசிட்டிவ்',
  '23': 'அரிய பாம்பே ஓ-எச் நெகட்டிவ்',
  '-1': 'அனைத்து இரத்த வகைகளும்',
};

const TA_COMPONENT_MAP: Record<ComponentCode, string> = {
  '11': 'முழு இரத்தம் (ஹோல் பிளட்)',
  '12': 'பிஆர்பிசி (சிவப்பணு)',
  '13': 'எஃப்எஃப்பி (பிளாஸ்மா)',
  '14': 'சிங்கிள் டோனர் பிளேட்லெட் (எஸ்டிபி)',
  '20': 'பிளேட்லெட் செறிவு',
  '23': 'ரேண்டம் டோனர் பிளேட்லெட்ஸ் (ஆர்டிபி)',
  '28': 'சாகம் பிஆர்பிசி',
  '29': 'இர்ரேடியேட்டட் ஆர்பிசி',
  '30': 'லியூகோரெடியூஸ்டு ஆர்பிசி',
};

function resolveEffectiveLocale(
  parsed: ParsedVoiceRequest,
  uiLang: UILocaleCode,
): UILocaleCode {
  if (uiLang !== 'en-IN') {
    return uiLang;
  }
  if (
    parsed.detectedLanguage === 'hi-IN' ||
    parsed.detectedLanguage === 'kn-IN' ||
    parsed.detectedLanguage === 'ta-IN'
  ) {
    return parsed.detectedLanguage;
  }
  return 'en-IN';
}

export function getLocalizedSpokenReadback(
  parsed: ParsedVoiceRequest,
  uiLang: UILocaleCode,
): LocalizedSpokenReadback {
  const effectiveLocale = resolveEffectiveLocale(parsed, uiLang);

  if (effectiveLocale === 'hi-IN') {
    if (parsed.bloodGroupCode === null) {
      return {
        text: 'सुरक्षा जांच रुकी है: कृपया ब्लड ग्रुप और पॉज़िटिव या नेगेटिव स्पष्ट रूप से बताएं, जैसे ओ नेगेटिव पीआरबीसी।',
        ttsLang: 'hi',
        isNativeScript: true,
      };
    }
    const unitLabel = parsed.units === 1 ? '1 यूनिट' : `${parsed.units} यूनिट`;
    const groupLabel = HI_BLOOD_GROUP_MAP[parsed.bloodGroupCode];
    const componentLabel = HI_COMPONENT_MAP[parsed.componentCode];
    const locationClause = parsed.locationHint ? ` ${parsed.locationHint} के पास` : '';
    return {
      text: `पुष्टि: ${unitLabel} ${groupLabel}, ${componentLabel}${locationClause}। कृपया पुष्टि करने के लिए हां बोलें, या बदलने के लिए नहीं बोलें।`,
      ttsLang: 'hi',
      isNativeScript: true,
    };
  }

  if (effectiveLocale === 'kn-IN') {
    if (parsed.bloodGroupCode === null) {
      return {
        text: 'ಸುರಕ್ಷತಾ ಪರಿಶೀಲನೆ ವಿರಾಮವಾಗಿದೆ: ದಯವಿಟ್ಟು ರಕ್ತದ ಗುಂಪು ಮತ್ತು ಪಾಸಿಟಿವ್ ಅಥವಾ ನೆಗೆಟಿವ್ ಅನ್ನು ಸ್ಪಷ್ಟವಾಗಿ ಹೇಳಿ.',
        ttsLang: 'kn',
        isNativeScript: true,
      };
    }
    const unitLabel = parsed.units === 1 ? '1 ಯೂನಿಟ್' : `${parsed.units} ಯೂನಿಟ್`;
    const groupLabel = KN_BLOOD_GROUP_MAP[parsed.bloodGroupCode];
    const componentLabel = KN_COMPONENT_MAP[parsed.componentCode];
    const locationClause = parsed.locationHint ? ` ${parsed.locationHint} ಹತ್ತಿರ` : '';
    return {
      text: `ದೃಢೀಕರಣ: ${unitLabel} ${groupLabel}, ${componentLabel}${locationClause}. ದೃಢೀಕರಿಸಲು ಹೌದು ಅಥವಾ ಸರಿ ಎಂದು ಹೇಳಿ, ಬದಲಾಯಿಸಲು ಬೇಡ ಎಂದು ಹೇಳಿ.`,
      ttsLang: 'kn',
      isNativeScript: true,
    };
  }

  if (effectiveLocale === 'ta-IN') {
    if (parsed.bloodGroupCode === null) {
      return {
        text: 'பாதுகாப்பு சரிபார்ப்பு நிறுத்தப்பட்டது: இரத்த வகை மற்றும் பாசிட்டிவ் அல்லது நெகட்டிவ் என்பதைத் தெளிவாகக் கூறவும்.',
        ttsLang: 'ta',
        isNativeScript: true,
      };
    }
    const unitLabel = parsed.units === 1 ? '1 யூனிட்' : `${parsed.units} யூனிட்`;
    const groupLabel = TA_BLOOD_GROUP_MAP[parsed.bloodGroupCode];
    const componentLabel = TA_COMPONENT_MAP[parsed.componentCode];
    const locationClause = parsed.locationHint ? ` ${parsed.locationHint} அருகில்` : '';
    return {
      text: `உறுதிப்படுத்தல்: ${unitLabel} ${groupLabel}, ${componentLabel}${locationClause}. உறுதிப்படுத்த ஆம் அல்லது சரி என்று சொல்லுங்கள், மாற்ற வேண்டாம் என்று சொல்லுங்கள்.`,
      ttsLang: 'ta',
      isNativeScript: true,
    };
  }

  return {
    text: buildSafetyReadbackScript(parsed).spokenText,
    ttsLang: 'en',
    isNativeScript: false,
  };
}
