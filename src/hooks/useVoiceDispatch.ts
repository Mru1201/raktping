import { useCallback, useEffect, useRef, useState } from 'react';
import {
  parseVerbalConfirmation,
  selectPreferredIndianVoice,
  type VerbalConfirmationResult,
} from '../engine/phonetic';

export type SttLanguageOption = 'en-IN' | 'kn-IN' | 'hi-IN' | 'ta-IN';

interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
  readonly confidence: number;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as WindowWithSpeech;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function isTtsAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function useVoiceDispatch() {
  const [sttSupported] = useState<boolean>(() => getSpeechRecognitionCtor() !== null);
  const [ttsSupported] = useState<boolean>(() => isTtsAvailable());
  const [sttLanguage, setSttLanguage] = useState<SttLanguageOption>('en-IN');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const confirmDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ttsMutedRef = useRef(ttsMuted);
  const sttLanguageRef = useRef(sttLanguage);
  const speechSeqRef = useRef(0);

  ttsMutedRef.current = ttsMuted;
  sttLanguageRef.current = sttLanguage;

  const stopListening = useCallback(() => {
    if (confirmDebounceRef.current !== null) {
      clearTimeout(confirmDebounceRef.current);
      confirmDebounceRef.current = null;
    }
    if (recognitionRef.current !== null) {
      const current = recognitionRef.current;
      recognitionRef.current = null;
      current.onresult = null;
      current.onerror = null;
      current.onend = null;
      try {
        current.abort();
      } catch {
        // Ignore abort errors on already-stopped instances
      }
    }
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  const cancelSpeech = useCallback(() => {
    speechSeqRef.current += 1;
    if (speechFallbackTimerRef.current !== null) {
      clearTimeout(speechFallbackTimerRef.current);
      speechFallbackTimerRef.current = null;
    }
    if (isTtsAvailable()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors in headless browsers
      }
    }
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    (text: string, onEnd?: () => void) => {
      // Half-Duplex Guardrail: always abort active mic BEFORE speaking to prevent echo loop
      stopListening();

      if (!ttsSupported || ttsMutedRef.current) {
        setIsSpeaking(false);
        onEnd?.();
        return;
      }

      cancelSpeech();
      const currentSeq = speechSeqRef.current;
      let finished = false;

      const finishOnce = (shouldInvokeCallback: boolean) => {
        if (finished || speechSeqRef.current !== currentSeq) {
          return;
        }
        finished = true;
        if (speechFallbackTimerRef.current !== null) {
          clearTimeout(speechFallbackTimerRef.current);
          speechFallbackTimerRef.current = null;
        }
        setIsSpeaking(false);
        if (shouldInvokeCallback) {
          onEnd?.();
        }
      };

      try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'en-IN';
        utterance.rate = 1.0;

        const voices = window.speechSynthesis.getVoices();
        const preferredIdx = selectPreferredIndianVoice(voices);
        if (preferredIdx >= 0 && voices[preferredIdx]) {
          utterance.voice = voices[preferredIdx];
          utterance.lang = voices[preferredIdx].lang;
        }

        utterance.onend = () => finishOnce(true);
        utterance.onerror = () => finishOnce(true);

        setIsSpeaking(true);
        window.speechSynthesis.speak(utterance);

        // Safety fallback for headless browsers where speechSynthesis.onend may not fire
        const maxDurationMs = Math.min(12_000, Math.max(3500, text.length * 70));
        speechFallbackTimerRef.current = setTimeout(() => {
          finishOnce(true);
        }, maxDurationMs);
      } catch {
        finishOnce(true);
      }
    },
    [cancelSpeech, stopListening, ttsSupported],
  );

  const startCaptureListening = useCallback(
    (onFinalTranscript: (transcript: string, confidence?: number) => void) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceError(
          'Live microphone STT unavailable in this browser — tap any Sample Voice Chip or type below.',
        );
        return;
      }

      cancelSpeech();
      stopListening();
      setVoiceError(null);

      try {
        const recognition = new Ctor();
        recognition.lang = sttLanguageRef.current;
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        let deliveredFinal = false;

        recognition.onresult = (event) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const res = event.results[i];
            const alt = res[0];
            if (!alt) continue;
            if (res.isFinal) {
              deliveredFinal = true;
              const finalText = alt.transcript.trim();
              const conf =
                typeof alt.confidence === 'number' && alt.confidence > 0
                  ? alt.confidence
                  : undefined;
              stopListening();
              if (finalText.length > 0) {
                onFinalTranscript(finalText, conf);
              }
              return;
            }
            interim += alt.transcript;
          }
          setInterimTranscript(interim.trim());
        };

        recognition.onerror = (event) => {
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setVoiceError('Microphone permission denied — use a Sample Voice Chip or type below.');
          } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
            setVoiceError('Voice capture interrupted — tap mic again or use a Sample Voice Chip.');
          }
          setIsListening(false);
          setInterimTranscript('');
        };

        recognition.onend = () => {
          if (!deliveredFinal) {
            setIsListening(false);
          }
        };

        recognitionRef.current = recognition;
        setIsListening(true);
        recognition.start();
      } catch {
        setIsListening(false);
        setVoiceError('Could not start microphone — tap any Sample Voice Chip below.');
      }
    },
    [cancelSpeech, stopListening],
  );

  const startConfirmListening = useCallback(
    (onDecision: (decision: VerbalConfirmationResult, raw: string) => void) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        return;
      }

      stopListening();
      setVoiceError(null);

      // 250ms post-TTS debounce so speaker tail echo never re-triggers mic
      confirmDebounceRef.current = setTimeout(() => {
        confirmDebounceRef.current = null;
        try {
          const recognition = new Ctor();
          recognition.lang = sttLanguageRef.current;
          recognition.continuous = false;
          recognition.interimResults = true;
          recognition.maxAlternatives = 1;

          recognition.onresult = (event) => {
            let interim = '';
            for (let i = event.resultIndex; i < event.results.length; i += 1) {
              const res = event.results[i];
              const alt = res[0];
              if (!alt) continue;
              if (res.isFinal) {
                const raw = alt.transcript.trim();
                stopListening();
                if (raw.length > 0) {
                  onDecision(parseVerbalConfirmation(raw), raw);
                }
                return;
              }
              interim += alt.transcript;
            }
            setInterimTranscript(interim.trim());
          };

          recognition.onerror = () => {
            setIsListening(false);
            setInterimTranscript('');
          };

          recognition.onend = () => {
            setIsListening(false);
          };

          recognitionRef.current = recognition;
          setIsListening(true);
          recognition.start();
        } catch {
          setIsListening(false);
        }
      }, 250);
    },
    [stopListening],
  );

  const toggleTtsMute = useCallback(() => {
    setTtsMuted((prev) => {
      const next = !prev;
      if (next) {
        cancelSpeech();
      }
      return next;
    });
  }, [cancelSpeech]);

  useEffect(() => {
    return () => {
      stopListening();
      cancelSpeech();
    };
  }, [cancelSpeech, stopListening]);

  return {
    sttSupported,
    ttsSupported,
    sttLanguage,
    setSttLanguage,
    isListening,
    isSpeaking,
    ttsMuted,
    toggleTtsMute,
    interimTranscript,
    voiceError,
    setVoiceError,
    speak,
    cancelSpeech,
    startCaptureListening,
    startConfirmListening,
    stopListening,
  };
}
