import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  DiscoveryStreamEvent,
  DiscoveryStreamHandle,
} from './adapters/DiscoveryAdapter';
import { MockUHIAdapter } from './adapters/MockUHIAdapter';
import { DiscoveryBroadcastStep } from './components/DiscoveryBroadcastStep';
import { HeaderBanner, type DispatchStepNumber } from './components/HeaderBanner';
import { PickupTokenStep } from './components/PickupTokenStep';
import { SafetyReadbackStep } from './components/SafetyReadbackStep';
import { VoiceCaptureStep } from './components/VoiceCaptureStep';
import {
  BENGALURU_BLOOD_BANKS,
  BENGALURU_DEFAULT_CENTER,
} from './data/bengaluruBloodBanks';
import {
  createSoftHoldToken,
  startBroadcastSession,
} from './engine/broadcastEngine';
import { buildUHISearchRequest, parseVoiceRequest } from './engine/parser';
import { useVoiceDispatch } from './hooks/useVoiceDispatch';
import type {
  BroadcastStatus,
  DiscoveredBankResult,
  ParsedVoiceRequest,
  SoftHoldToken,
  UHISearchLocation,
  UHISearchRequest,
} from './types/uhi';

type FlowPhase = 'CAPTURE' | 'VERIFY' | 'DISCOVERY_BROADCAST' | 'PICKUP_TOKEN';

const BANK_BEHAVIOR_MAP = Object.fromEntries(
  BENGALURU_BLOOD_BANKS.map((b) => [b.id, b.simulated_response_behavior]),
);

const HAS_LIVE_RELAY = Boolean(import.meta.env.VITE_RELAY_URL?.trim());

export function App() {
  const adapter = useMemo(() => new MockUHIAdapter(), []);
  const voice = useVoiceDispatch();

  const [phase, setPhase] = useState<FlowPhase>('CAPTURE');
  const [searchLocation, setSearchLocation] = useState<UHISearchLocation>({
    mode: 'GPS_RADIUS',
    lat: BENGALURU_DEFAULT_CENTER.lat,
    lng: BENGALURU_DEFAULT_CENTER.lng,
    radius_km: 15,
    label: BENGALURU_DEFAULT_CENTER.label,
  });

  const [parsedRequest, setParsedRequest] = useState<ParsedVoiceRequest | null>(null);
  const [activeSearchRequest, setActiveSearchRequest] = useState<UHISearchRequest | null>(null);
  const [discoveredBanks, setDiscoveredBanks] = useState<DiscoveredBankResult[]>([]);
  const [rawStreamEvents, setRawStreamEvents] = useState<DiscoveryStreamEvent[]>([]);
  const [streamWindowClosed, setStreamWindowClosed] = useState(false);
  const [broadcastRemainingSec, setBroadcastRemainingSec] = useState(60);
  const [broadcastTimedOut, setBroadcastTimedOut] = useState(false);
  const [softHoldToken, setSoftHoldToken] = useState<SoftHoldToken | null>(null);

  const streamHandleRef = useRef<DiscoveryStreamHandle | null>(null);
  const masterBroadcastRef = useRef<{ stop: () => void } | null>(null);
  const perBankSessionsRef = useRef<
    Map<string, { stop: () => void; confirmBankManually: (bankId: string) => void }>
  >(new Map());
  const broadcastedBankIdsRef = useRef<Set<string>>(new Set());
  const remainingSecRef = useRef<number>(60);

  const cleanupActivePipelines = useCallback(() => {
    streamHandleRef.current?.cancel();
    streamHandleRef.current = null;

    masterBroadcastRef.current?.stop();
    masterBroadcastRef.current = null;

    for (const session of perBankSessionsRef.current.values()) {
      session.stop();
    }
    perBankSessionsRef.current.clear();
    broadcastedBankIdsRef.current.clear();
  }, []);

  useEffect(() => {
    return () => {
      cleanupActivePipelines();
    };
  }, [cleanupActivePipelines]);

  const handleSubmitTranscript = useCallback(
    (
      transcript: string,
      confidence?: number,
      source: 'mic' | 'chip' | 'typed' = 'mic',
    ) => {
      voice.stopListening();
      voice.cancelSpeech();
      voice.recordSttDebug({
        raw: transcript,
        confidence: confidence ?? null,
        lang: voice.sttLanguage,
        source,
      });
      const parsed = parseVoiceRequest(transcript, confidence);
      setParsedRequest(parsed);
      setPhase('VERIFY');
    },
    [voice],
  );

  const handleStartVoiceCapture = useCallback(() => {
    voice.startCaptureListening((finalTranscript, confidence) => {
      handleSubmitTranscript(finalTranscript, confidence, 'mic');
    });
  }, [handleSubmitTranscript, voice]);

  const updateBankBroadcastStatus = useCallback(
    (bankId: string, status: BroadcastStatus, note: string) => {
      setDiscoveredBanks((prev) =>
        prev.map((b) =>
          b.bankId === bankId
            ? {
                ...b,
                broadcastStatus: status,
                statusNote: note,
              }
            : b,
        ),
      );
    },
    [],
  );

  const handleConfirmAndBroadcast = useCallback(() => {
    if (!parsedRequest || parsedRequest.bloodGroupCode === null) {
      return;
    }

    voice.stopListening();
    voice.cancelSpeech();
    cleanupActivePipelines();

    const uhiSearch = buildUHISearchRequest(parsedRequest, {
      location: searchLocation,
    });

    setActiveSearchRequest(uhiSearch);
    setDiscoveredBanks([]);
    setRawStreamEvents([]);
    setStreamWindowClosed(false);
    setBroadcastRemainingSec(60);
    setBroadcastTimedOut(false);
    remainingSecRef.current = 60;
    setPhase('DISCOVERY_BROADCAST');

    // Master 60-second emergency broadcast countdown timer
    masterBroadcastRef.current = startBroadcastSession({
      banks: [],
      bankBehaviors: {},
      durationSeconds: 60,
      onBankStatusChange: () => {},
      onTick: (rem) => {
        remainingSecRef.current = rem;
        setBroadcastRemainingSec(rem);
      },
      onComplete: () => {
        setBroadcastTimedOut(true);
        for (const session of perBankSessionsRef.current.values()) {
          session.stop();
        }
        perBankSessionsRef.current.clear();
      },
    });

    // Progressive ABDM UHI v1 /on_search stream (1.4s - 13.4s)
    streamHandleRef.current = adapter.searchStream({
      request: uhiSearch,
      requestedUnits: parsedRequest.units,
      includeCompatibleFallbacks: true,
      onResponse: (event) => {
        const bankResult = event.enrichedResult;

        setRawStreamEvents((prev) => [...prev, event]);
        setDiscoveredBanks((prev) => {
          if (prev.some((existing) => existing.bankId === bankResult.bankId)) {
            return prev;
          }
          return [...prev, bankResult];
        });

        // Immediately enroll newly arrived bank into Layer 2 parallel counter verification
        if (!broadcastedBankIdsRef.current.has(bankResult.bankId)) {
          broadcastedBankIdsRef.current.add(bankResult.bankId);
          const bankSession = startBroadcastSession({
            banks: [bankResult],
            bankBehaviors: BANK_BEHAVIOR_MAP,
            durationSeconds: Math.max(20, remainingSecRef.current),
            onBankStatusChange: updateBankBroadcastStatus,
            onTick: () => {},
            onComplete: () => {},
          });
          perBankSessionsRef.current.set(bankResult.bankId, bankSession);
        }
      },
      onWindowSoftClose: () => {
        setStreamWindowClosed(true);
      },
    });
  }, [
    adapter,
    cleanupActivePipelines,
    parsedRequest,
    searchLocation,
    updateBankBroadcastStatus,
    voice,
  ]);

  const handleConfirmBankManually = useCallback((bankId: string) => {
    const session = perBankSessionsRef.current.get(bankId);
    if (session) {
      session.confirmBankManually(bankId);
    }
  }, []);

  const handleLockSoftHold = useCallback(
    (bankResult: DiscoveredBankResult) => {
      if (!activeSearchRequest || !parsedRequest) {
        return;
      }

      cleanupActivePipelines();
      voice.stopListening();

      const unitsToHold = Math.min(
        parsedRequest.units,
        Math.max(1, bankResult.indicativeUnits),
      );
      const token = createSoftHoldToken({
        transactionId: activeSearchRequest.context.transaction_id,
        bank: bankResult,
        fixture: bankResult.bank,
        unitsHeld: unitsToHold,
      });

      setSoftHoldToken(token);
      setPhase('PICKUP_TOKEN');
      voice.speak(
        `Soft hold confirmed at ${bankResult.bankName}. 20-minute pickup token ${token.tokenId} ready.`,
        undefined,
        'en',
      );
    },
    [activeSearchRequest, cleanupActivePipelines, parsedRequest, voice],
  );

  const handleReset = useCallback(() => {
    cleanupActivePipelines();
    voice.stopListening();
    voice.cancelSpeech();
    voice.setVoiceError(null);
    setParsedRequest(null);
    setActiveSearchRequest(null);
    setDiscoveredBanks([]);
    setRawStreamEvents([]);
    setSoftHoldToken(null);
    setStreamWindowClosed(false);
    setBroadcastTimedOut(false);
    setPhase('CAPTURE');
  }, [cleanupActivePipelines, voice]);

  const currentStepNumber: DispatchStepNumber = useMemo(() => {
    if (phase === 'CAPTURE') return 1;
    if (phase === 'VERIFY') return 2;
    if (phase === 'PICKUP_TOKEN') return 4;
    return 3;
  }, [phase]);

  const broadcastElapsedSec = Math.max(0, 60 - broadcastRemainingSec);

  return (
    <div className="min-h-screen bg-[#E6ECF3] text-text-primary">
      <div className="max-w-[390px] mx-auto min-h-screen bg-surface text-text-primary sm:shadow-[0_20px_70px_rgba(15,23,42,0.10)] sm:border-x sm:border-border-subtle flex flex-col">
        <HeaderBanner
          currentStep={currentStepNumber}
          ttsEngine={voice.ttsEngine}
          ttsMuted={voice.ttsMuted}
          hasLiveRelay={HAS_LIVE_RELAY}
          onToggleMute={voice.toggleTtsMute}
          onReset={handleReset}
        />

        <main className="flex-1 flex flex-col">
          {phase === 'CAPTURE' && (
            <VoiceCaptureStep
              sttSupported={voice.sttSupported}
              sttLanguage={voice.sttLanguage}
              hasLiveRelay={HAS_LIVE_RELAY}
              onChangeSttLanguage={voice.setSttLanguage}
              isListening={voice.isListening}
              micLevel={voice.micLevel}
              interimTranscript={voice.interimTranscript}
              voiceError={voice.voiceError}
              lastSttDebug={voice.lastSttDebug}
              searchLocation={searchLocation}
              onChangeSearchLocation={setSearchLocation}
              onStartListening={handleStartVoiceCapture}
              onStopAndParseNow={voice.stopAndParseNow}
              onSubmitTranscript={handleSubmitTranscript}
            />
          )}

          {phase === 'VERIFY' && parsedRequest && (
            <SafetyReadbackStep
              parsed={parsedRequest}
              searchLocation={searchLocation}
              sttLanguage={voice.sttLanguage}
              ttsEngine={voice.ttsEngine}
              isListening={voice.isListening}
              isSpeaking={voice.isSpeaking}
              interimTranscript={voice.interimTranscript}
              sttSupported={voice.sttSupported}
              onUpdateParsed={setParsedRequest}
              onSpeakReadback={voice.speak}
              onStartConfirmListening={voice.startConfirmListening}
              onConfirmBroadcast={handleConfirmAndBroadcast}
              onBack={handleReset}
            />
          )}

          {phase === 'DISCOVERY_BROADCAST' && parsedRequest && activeSearchRequest && (
            <DiscoveryBroadcastStep
              parsed={parsedRequest}
              searchRequest={activeSearchRequest}
              discoveredBanks={discoveredBanks}
              rawStreamEvents={rawStreamEvents}
              streamWindowClosed={streamWindowClosed}
              broadcastRemainingSec={broadcastRemainingSec}
              broadcastElapsedSec={broadcastElapsedSec}
              broadcastTimedOut={broadcastTimedOut}
              hasLiveRelay={HAS_LIVE_RELAY}
              onConfirmBankManually={handleConfirmBankManually}
              onLockSoftHold={handleLockSoftHold}
            />
          )}

          {phase === 'PICKUP_TOKEN' && softHoldToken && (
            <PickupTokenStep
              token={softHoldToken}
              onStartNewRequest={handleReset}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
