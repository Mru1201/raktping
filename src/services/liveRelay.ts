export interface LiveConfig {
  bolna_live: boolean;
  sarvam_stt: boolean;
}

export interface BolnaCallPayload {
  request_id: string;
  bank_id: string;
  bank_name: string;
  units: number;
  blood_group: string;
  component: string;
  recipient_phone?: string;
}

export interface BolnaCallResponse {
  live: boolean;
  request_id?: string;
  status?: string;
  error?: string;
}

export type BolnaHoldStatus = 'PENDING' | 'RINGING' | 'CONFIRMED' | 'OUT_OF_STOCK' | 'ERROR';

export interface BolnaStatusResponse {
  status: BolnaHoldStatus | string;
  bank_id?: string;
  bank_name?: string;
  token?: string | null;
}

export interface SarvamSttResponse {
  transcript: string;
  language_code?: string;
  provider?: string;
}

export async function fetchLiveConfig(): Promise<LiveConfig> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return { bolna_live: false, sarvam_stt: false };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch('/api/live/config', { signal: controller.signal });
    if (!res.ok) {
      return { bolna_live: false, sarvam_stt: false };
    }
    const data = (await res.json()) as Partial<LiveConfig>;
    return {
      bolna_live: Boolean(data.bolna_live),
      sarvam_stt: Boolean(data.sarvam_stt),
    };
  } catch {
    return { bolna_live: false, sarvam_stt: false };
  } finally {
    clearTimeout(timeout);
  }
}

export async function transcribeAudioWithSarvam(
  audioBlob: Blob,
  languageCode = 'unknown',
  mode = 'translate',
): Promise<SarvamSttResponse> {
  const form = new FormData();
  form.append('file', audioBlob, 'recording.webm');
  form.append('language_code', languageCode);
  form.append('mode', mode);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);

  try {
    const res = await fetch('/api/stt', {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`STT HTTP ${res.status}`);
    }
    return (await res.json()) as SarvamSttResponse;
  } finally {
    clearTimeout(timeout);
  }
}

export async function triggerBolnaCounterCall(
  payload: BolnaCallPayload,
): Promise<BolnaCallResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch('/api/bolna/call', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { live: false, error: `HTTP ${res.status}` };
    }
    return (await res.json()) as BolnaCallResponse;
  } catch (err) {
    return {
      live: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function pollBolnaCallStatus(
  requestId: string,
): Promise<BolnaStatusResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6_000);
  try {
    const res = await fetch(`/api/bolna/status/${encodeURIComponent(requestId)}`, {
      signal: controller.signal,
    });
    if (!res.ok) {
      return { status: 'PENDING' };
    }
    return (await res.json()) as BolnaStatusResponse;
  } catch {
    return { status: 'PENDING' };
  } finally {
    clearTimeout(timeout);
  }
}
