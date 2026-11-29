import {
  BLOOD_GROUP_LABELS,
  COMPONENT_LABELS,
  type BloodGroupCode,
  type ParsedVoiceRequest,
} from '../types/uhi';

export type VerbalConfirmationResult = 'CONFIRM' | 'REJECT' | 'UNCLEAR';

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
