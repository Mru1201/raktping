import { useCallback, useEffect, useRef, useState } from 'react';
import {
  parseVerbalConfirmation,
  selectPreferredIndianVoice,
  type TTSLanguageKey,
  type VerbalConfirmationResult,
} from '../engine/phonetic';

export type SttLanguageOption = 'en-IN' | 'kn-IN' | 'hi-IN' | 'ta-IN';
export type TtsEngineKind = 'piper' | 'browser';

export interface SttDebugInfo {
  raw: string;
  confidence: number | null;
  lang: string;
  source: 'mic' | 'chip' | 'typed';
}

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
  webkitAudioContext?: typeof AudioContext;
}

const PIPER_LANG_TO_BCP47: Record<TTSLanguageKey, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  kn: 'kn-IN',
  ta: 'ta-IN',
};

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as WindowWithSpeech;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function isBrowserTtsAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function useVoiceDispatch() {
  const [sttSupported] = useState<boolean>(() => getSpeechRecognitionCtor() !== null);
  const [browserTtsSupported] = useState<boolean>(() => isBrowserTtsAvailable());
  const [ttsEngine, setTtsEngine] = useState<TtsEngineKind>('browser');
  const [availablePiperVoices, setAvailablePiperVoices] = useState<Record<string, string>>({});
  const [sttLanguage, setSttLanguage] = useState<SttLanguageOption>('en-IN');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [lastSttDebug, setLastSttDebug] = useState<SttDebugInfo | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const confirmDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captureFinalizeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ttsMutedRef = useRef(ttsMuted);
  const sttLanguageRef = useRef(sttLanguage);
  const ttsEngineRef = useRef<TtsEngineKind>(ttsEngine);
  const nativePiperLangsRef = useRef<Set<string>>(new Set());
  const speechSeqRef = useRef(0);

  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);

  // Mic amplitude meter refs
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);

  // Capture accumulator refs for pause-tolerant continuous STT & Stop-and-Parse
  const captureBufferRef = useRef<{
    text: string;
    confidence: number | undefined;
    callback: ((transcript: string, confidence?: number) => void) | null;
    delivered: boolean;
  }>({
    text: '',
    confidence: undefined,
    callback: null,
    delivered: false,
  });

  ttsMutedRef.current = ttsMuted;
  sttLanguageRef.current = sttLanguage;
  ttsEngineRef.current = ttsEngine;

  // Probe Piper Neural TTS sidecar once on mount
  useEffect(() => {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') {
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);

    fetch('/api/tts/healthz', { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          status?: string;
          engine?: string;
          voice_map?: Record<string, string>;
          native_voices?: string[];
        };
      })
      .then((data) => {
        if (cancelled || !data || data.engine !== 'piper-onnx') {
          return;
        }
        setTtsEngine('piper');
        if (data.voice_map && typeof data.voice_map === 'object') {
          setAvailablePiperVoices(data.voice_map);
        }
        if (Array.isArray(data.native_voices)) {
          nativePiperLangsRef.current = new Set(data.native_voices);
        }
      })
      .catch(() => {
        // Silently stay on browser Web Speech synthesis fallback
      })
      .finally(() => {
        clearTimeout(timeout);
      });

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  const stopMicMeter = useCallback(() => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (micStreamRef.current !== null) {
      for (const track of micStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      micStreamRef.current = null;
    }
    if (audioCtxRef.current !== null) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // Ignore AudioContext close errors
      }
      audioCtxRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const startMicMeter = useCallback(() => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      return;
    }

    const win = window as WindowWithSpeech;
    const AudioCtx = window.AudioContext ?? win.webkitAudioContext;
    if (!AudioCtx) {
      return;
    }

    void navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        // If user already stopped listening before permission resolved, release stream immediately
        if (recognitionRef.current === null) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }

        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        micStreamRef.current = stream;
        audioCtxRef.current = ctx;

        const tick = () => {
          if (micStreamRef.current === null) {
            setMicLevel(0);
            return;
          }
          analyser.getByteTimeDomainData(dataArray);
          let sumSquares = 0;
          for (let i = 0; i < dataArray.length; i += 1) {
            const centered = (dataArray[i] - 128) / 128;
            sumSquares += centered * centered;
          }
          const rms = Math.sqrt(sumSquares / dataArray.length);
          const scaled = Math.min(1, Math.max(0, rms * 3.4));
          setMicLevel(Number(scaled.toFixed(2)));
          meterRafRef.current = requestAnimationFrame(tick);
        };

        meterRafRef.current = requestAnimationFrame(tick);
      })
      .catch(() => {
        setMicLevel(0);
      });
  }, []);

  const stopListening = useCallback(() => {
    if (confirmDebounceRef.current !== null) {
      clearTimeout(confirmDebounceRef.current);
      confirmDebounceRef.current = null;
    }
    if (captureFinalizeTimerRef.current !== null) {
      clearTimeout(captureFinalizeTimerRef.current);
      captureFinalizeTimerRef.current = null;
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
    stopMicMeter();
    setIsListening(false);
    setInterimTranscript('');
  }, [stopMicMeter]);

  const cancelSpeech = useCallback(() => {
    speechSeqRef.current += 1;
    if (speechFallbackTimerRef.current !== null) {
      clearTimeout(speechFallbackTimerRef.current);
      speechFallbackTimerRef.current = null;
    }
    if (fetchAbortRef.current !== null) {
      fetchAbortRef.current.abort();
      fetchAbortRef.current = null;
    }
    if (activeAudioRef.current !== null) {
      try {
        activeAudioRef.current.onended = null;
        activeAudioRef.current.onerror = null;
        activeAudioRef.current.pause();
        activeAudioRef.current.src = '';
      } catch {
        // Ignore audio element cleanup errors
      }
      activeAudioRef.current = null;
    }
    if (isBrowserTtsAvailable()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors in headless browsers
      }
    }
    setIsSpeaking(false);
  }, []);

  const speakViaBrowser = useCallback(
    (
      text: string,
      preferredLang: string,
      currentSeq: number,
      finishOnce: (invokeCb: boolean) => void,
    ) => {
      if (!browserTtsSupported) {
        finishOnce(true);
        return;
      }

      try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = preferredLang;
        utterance.rate = 1.0;

        const voices = window.speechSynthesis.getVoices();
        const langPrefix = preferredLang.toLowerCase().split('-')[0];
        const regionalIdx =
          langPrefix !== 'en'
            ? voices.findIndex((v) =>
                v.lang.trim().toLowerCase().replace(/_/g, '-').startsWith(langPrefix),
              )
            : -1;

        if (regionalIdx >= 0 && voices[regionalIdx]) {
          utterance.voice = voices[regionalIdx];
          utterance.lang = voices[regionalIdx].lang;
        } else {
          const preferredIdx = selectPreferredIndianVoice(voices);
          if (preferredIdx >= 0 && voices[preferredIdx]) {
            utterance.voice = voices[preferredIdx];
            utterance.lang = voices[preferredIdx].lang;
          }
        }

        utterance.onend = () => {
          if (speechSeqRef.current === currentSeq) {
            finishOnce(true);
          }
        };
        utterance.onerror = () => {
          if (speechSeqRef.current === currentSeq) {
            finishOnce(true);
          }
        };

        setIsSpeaking(true);
        window.speechSynthesis.speak(utterance);

        const maxDurationMs = Math.min(12_000, Math.max(3500, text.length * 70));
        speechFallbackTimerRef.current = setTimeout(() => {
          finishOnce(true);
        }, maxDurationMs);
      } catch {
        finishOnce(true);
      }
    },
    [browserTtsSupported],
  );

  const speak = useCallback(
    (
      text: string,
      onEnd?: () => void,
      langKey: TTSLanguageKey = 'en',
      englishFallbackText?: string,
    ) => {
      // Half-Duplex Guardrail: always stop mic & meter BEFORE speaking to prevent echo loop
      stopListening();

      if (ttsMutedRef.current) {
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

      const targetBcp47 = PIPER_LANG_TO_BCP47[langKey] ?? 'en-IN';
      const usePiper = ttsEngineRef.current === 'piper' && typeof Audio !== 'undefined';

      if (!usePiper) {
        speakViaBrowser(text, targetBcp47, currentSeq, finishOnce);
        return;
      }

      // If regional native script was requested, check whether Piper has a native ONNX model for it
      let piperLang: TTSLanguageKey = langKey;
      let piperText = text;
      if (langKey !== 'en' && !nativePiperLangsRef.current.has(langKey)) {
        // Check if browser has a regional voice for that language; otherwise use neural Piper EN with English phonetic fallback
        const browserVoices = isBrowserTtsAvailable() ? window.speechSynthesis.getVoices() : [];
        const hasNativeBrowserRegional = browserVoices.some((v) =>
          v.lang.trim().toLowerCase().startsWith(langKey),
        );
        if (hasNativeBrowserRegional) {
          speakViaBrowser(text, targetBcp47, currentSeq, finishOnce);
          return;
        }
        piperLang = 'en';
        piperText = englishFallbackText ?? text;
      }

      const playBlobUrl = (blobUrl: string) => {
        if (speechSeqRef.current !== currentSeq) {
          return;
        }
        const audio = new Audio(blobUrl);
        activeAudioRef.current = audio;

        audio.onended = () => finishOnce(true);
        audio.onerror = () => {
          activeAudioRef.current = null;
          speakViaBrowser(piperText, PIPER_LANG_TO_BCP47[piperLang], currentSeq, finishOnce);
        };

        speechFallbackTimerRef.current = setTimeout(() => {
          finishOnce(true);
        }, 15_000);

        void audio.play().catch(() => {
          activeAudioRef.current = null;
          speakViaBrowser(piperText, PIPER_LANG_TO_BCP47[piperLang], currentSeq, finishOnce);
        });
      };

      const cacheKey = `${piperLang}:${piperText}`;
      const cachedUrl = audioCacheRef.current.get(cacheKey);
      if (cachedUrl) {
        setIsSpeaking(true);
        playBlobUrl(cachedUrl);
        return;
      }

      const controller = new AbortController();
      fetchAbortRef.current = controller;
      const fetchTimeout = setTimeout(() => controller.abort(), 4000);

      setIsSpeaking(true);
      void fetch('/api/tts/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: piperText, lang: piperLang }),
        signal: controller.signal,
      })
        .then(async (res) => {
          if (!res.ok) {
            throw new Error(`TTS HTTP ${res.status}`);
          }
          return await res.blob();
        })
        .then((blob) => {
          clearTimeout(fetchTimeout);
          fetchAbortRef.current = null;
          if (speechSeqRef.current !== currentSeq) {
            return;
          }
          const blobUrl = URL.createObjectURL(blob);
          audioCacheRef.current.set(cacheKey, blobUrl);
          playBlobUrl(blobUrl);
        })
        .catch(() => {
          clearTimeout(fetchTimeout);
          fetchAbortRef.current = null;
          if (speechSeqRef.current !== currentSeq) {
            return;
          }
          speakViaBrowser(piperText, PIPER_LANG_TO_BCP47[piperLang], currentSeq, finishOnce);
        });
    },
    [cancelSpeech, speakViaBrowser, stopListening],
  );

  const finalizeCaptureTranscript = useCallback(
    (rawText?: string, overrideConfidence?: number) => {
      const buf = captureBufferRef.current;
      if (buf.delivered) {
        return;
      }
      const text = (rawText ?? buf.text).trim();
      const conf = overrideConfidence ?? buf.confidence;
      const cb = buf.callback;

      buf.delivered = true;
      buf.text = '';
      buf.callback = null;
      stopListening();

      if (text.length > 0 && cb) {
        setLastSttDebug({
          raw: text,
          confidence: conf ?? null,
          lang: sttLanguageRef.current,
          source: 'mic',
        });
        cb(text, conf);
      }
    },
    [stopListening],
  );

  const stopAndParseNow = useCallback(() => {
    finalizeCaptureTranscript();
  }, [finalizeCaptureTranscript]);

  const startCaptureListening = useCallback(
    (onFinalTranscript: (transcript: string, confidence?: number) => void) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceError(
          'Live microphone STT unavailable in this browser — tap any Quick Sample Request or type below.',
        );
        return;
      }

      cancelSpeech();
      stopListening();
      setVoiceError(null);

      captureBufferRef.current = {
        text: '',
        confidence: undefined,
        callback: onFinalTranscript,
        delivered: false,
      };

      try {
        const recognition = new Ctor();
        recognition.lang = sttLanguageRef.current;
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event) => {
          const finalParts: string[] = [];
          const interimParts: string[] = [];
          let latestConfidence: number | undefined = captureBufferRef.current.confidence;

          for (let i = 0; i < event.results.length; i += 1) {
            const res = event.results[i];
            const alt = res[0];
            if (!alt) continue;
            if (typeof alt.confidence === 'number' && alt.confidence > 0) {
              latestConfidence = alt.confidence;
            }
            if (res.isFinal) {
              finalParts.push(alt.transcript.trim());
            } else {
              interimParts.push(alt.transcript.trim());
            }
          }

          const combined = [...finalParts, ...interimParts].filter(Boolean).join(' ').trim();
          captureBufferRef.current.text = combined;
          captureBufferRef.current.confidence = latestConfidence;
          setInterimTranscript(combined);

          if (captureFinalizeTimerRef.current !== null) {
            clearTimeout(captureFinalizeTimerRef.current);
          }

          if (combined.length > 0) {
            // 2.0-second post-speech silence tolerance for code-switched Indian speech
            captureFinalizeTimerRef.current = setTimeout(() => {
              finalizeCaptureTranscript();
            }, 2000);
          }
        };

        recognition.onerror = (event) => {
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setVoiceError(
              'Microphone permission denied — use a Quick Sample Request or type below.',
            );
            stopListening();
          } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
            setVoiceError('Voice capture interrupted — tap mic again or use a Quick Sample.');
            stopListening();
          }
        };

        recognition.onend = () => {
          if (!captureBufferRef.current.delivered) {
            if (captureBufferRef.current.text.trim().length > 0) {
              finalizeCaptureTranscript();
            } else {
              stopMicMeter();
              setIsListening(false);
            }
          }
        };

        recognitionRef.current = recognition;
        setIsListening(true);
        recognition.start();
        startMicMeter();
      } catch {
        stopMicMeter();
        setIsListening(false);
        setVoiceError('Could not start microphone — tap any Quick Sample Request below.');
      }
    },
    [cancelSpeech, finalizeCaptureTranscript, startMicMeter, stopListening, stopMicMeter],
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
                  setLastSttDebug({
                    raw,
                    confidence:
                      typeof alt.confidence === 'number' && alt.confidence > 0
                        ? alt.confidence
                        : null,
                    lang: sttLanguageRef.current,
                    source: 'mic',
                  });
                  onDecision(parseVerbalConfirmation(raw), raw);
                }
                return;
              }
              interim += alt.transcript;
            }
            setInterimTranscript(interim.trim());
          };

          recognition.onerror = () => {
            stopMicMeter();
            setIsListening(false);
            setInterimTranscript('');
          };

          recognition.onend = () => {
            stopMicMeter();
            setIsListening(false);
          };

          recognitionRef.current = recognition;
          setIsListening(true);
          recognition.start();
        } catch {
          stopMicMeter();
          setIsListening(false);
        }
      }, 250);
    },
    [stopListening, stopMicMeter],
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

  const recordSttDebug = useCallback((info: SttDebugInfo) => {
    setLastSttDebug(info);
  }, []);

  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      stopListening();
      cancelSpeech();
      for (const blobUrl of cache.values()) {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // Ignore URL revoke errors
        }
      }
      cache.clear();
    };
  }, [cancelSpeech, stopListening]);

  return {
    sttSupported,
    ttsSupported: browserTtsSupported || ttsEngine === 'piper',
    ttsEngine,
    availablePiperVoices,
    sttLanguage,
    setSttLanguage,
    isListening,
    isSpeaking,
    ttsMuted,
    toggleTtsMute,
    interimTranscript,
    voiceError,
    setVoiceError,
    micLevel,
    lastSttDebug,
    recordSttDebug,
    speak,
    cancelSpeech,
    startCaptureListening,
    stopAndParseNow,
    startConfirmListening,
    stopListening,
  };
}
