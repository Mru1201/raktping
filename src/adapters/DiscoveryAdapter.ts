import type {
  DiscoveredBankResult,
  UHIOnSearchResponse,
  UHISearchRequest,
} from '../types/uhi';

export interface DiscoveryStreamEvent {
  transactionId: string;
  rawOnSearch: UHIOnSearchResponse;
  enrichedResult: DiscoveredBankResult;
  elapsedMs: number;
}

export interface DiscoverySearchOptions {
  request: UHISearchRequest;
  requestedUnits: number;
  includeCompatibleFallbacks?: boolean;
  onResponse: (event: DiscoveryStreamEvent) => void;
  onWindowSoftClose?: (summary: {
    transactionId: string;
    totalResponses: number;
    elapsedMs: number;
  }) => void;
}

export interface DiscoveryStreamHandle {
  transactionId: string;
  cancel: () => void;
}

export interface DiscoveryAdapter {
  readonly adapterId: string;
  readonly isSimulated: boolean;
  readonly displayLabel: string;
  searchStream(options: DiscoverySearchOptions): DiscoveryStreamHandle;
}
