export interface SampleVoiceChip {
  id: string;
  languageBadge: string;
  label: string;
  transcript: string;
  demoHighlight: string;
}

export const SAMPLE_VOICE_CHIPS: readonly SampleVoiceChip[] = [
  {
    id: 'kanglish-o-neg',
    languageBadge: 'Kanglish',
    label: '1u O-Ve • Koramangala',
    transcript: 'Bega ondu unit O minus blood beku Koramangala',
    demoHighlight: 'O-Ve + Kanglish + PRBC default guardrail',
  },
  {
    id: 'hinglish-b-pos-sdp',
    languageBadge: 'Hinglish',
    label: '2u B+Ve SDP • Manipal',
    transcript: 'Bhai jaldi do unit B positive SDP platelet chahiye Manipal ke paas',
    demoHighlight: '2 units B+Ve SDP • Platelet expiry boost + SDP advisory',
  },
  {
    id: 'tanglish-ab-neg-ffp',
    languageBadge: 'Tanglish',
    label: '1u AB-Ve FFP • St Johns',
    transcript: 'Udane oru unit AB negative FFP plasma venum St Johns',
    demoHighlight: 'AB-Ve FFP • Reversed Plasma compatibility',
  },
  {
    id: 'english-stt-repair',
    languageBadge: 'English',
    label: '2u O-Ve RBC • STT Repair',
    transcript: 'Zero minus two bags packed red cells urgent',
    demoHighlight: "STT repair ('zero minus' → O-Ve) • Critical Now",
  },
] as const;
