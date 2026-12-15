export type MediaType = 'image' | 'video' | 'music';

export type MediaJobStatus =
  | 'queued'
  | 'claimed'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'expired';

export type MediaOutputRetention = 'temporary' | 'library';

export interface MediaGenerationRequest {
  mediaType: MediaType;
  prompt: string;
  modelId: string;
  idempotencyKey: string;
  retention: MediaOutputRetention;
  options?: {
    width?: number;
    height?: number;
    durationSeconds?: number;
    aspectRatio?: string;
    seed?: number;
  };
}

export interface MediaJobRecord {
  id: string;
  userId: string;
  mediaType: MediaType;
  prompt: string;
  modelId: string;
  status: MediaJobStatus;
  retention: MediaOutputRetention;
  idempotencyKey: string;
  attempt: number;
  maxAttempts: number;
  workerId?: string;
  leaseExpiresAt?: string;
  outputObjectKey?: string;
  outputMimeType?: string;
  errorCode?: string;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
}

export interface MediaWorkerCapability {
  workerId: string;
  mediaTypes: readonly MediaType[];
  modelIds: readonly string[];
  maxConcurrentJobs: number;
  heartbeatAt: string;
}

export interface MediaModelDescriptor {
  id: string;
  mediaType: MediaType;
  provider: string;
  revision: string;
  commercialUseAllowed: boolean;
  licenseId: string;
  licenseEvidenceUrl: string;
  enabled: boolean;
}

export type MediaRequestValidation =
  | { valid: true; value: MediaGenerationRequest }
  | { valid: false; reason: string };

const MAX_PROMPT_LENGTH: Record<MediaType, number> = {
  image: 4_000,
  video: 2_000,
  music: 4_000,
};

const MAX_DURATION_SECONDS: Record<MediaType, number> = {
  image: 0,
  video: 20,
  music: 180,
};

export function validateMediaGenerationRequest(input: unknown): MediaRequestValidation {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, reason: 'invalid_request' };
  }

  const value = input as Record<string, unknown>;
  const mediaType = value.mediaType;
  if (mediaType !== 'image' && mediaType !== 'video' && mediaType !== 'music') {
    return { valid: false, reason: 'unsupported_media_type' };
  }

  if (typeof value.prompt !== 'string' || !value.prompt.trim() ||
      value.prompt.trim().length > MAX_PROMPT_LENGTH[mediaType]) {
    return { valid: false, reason: 'invalid_prompt' };
  }

  if (typeof value.modelId !== 'string' || !/^[a-z0-9][a-z0-9._/-]{1,127}$/i.test(value.modelId)) {
    return { valid: false, reason: 'invalid_model_id' };
  }

  if (typeof value.idempotencyKey !== 'string' ||
      !/^[a-zA-Z0-9._:-]{16,128}$/.test(value.idempotencyKey)) {
    return { valid: false, reason: 'invalid_idempotency_key' };
  }

  if (value.retention !== 'temporary' && value.retention !== 'library') {
    return { valid: false, reason: 'invalid_retention' };
  }

  const options = value.options;
  if (options !== undefined && (!options || typeof options !== 'object' || Array.isArray(options))) {
    return { valid: false, reason: 'invalid_options' };
  }

  const normalizedOptions = options as MediaGenerationRequest['options'];
  if (normalizedOptions?.durationSeconds !== undefined) {
    const duration = normalizedOptions.durationSeconds;
    if (mediaType === 'image' || typeof duration !== 'number' ||
        !Number.isInteger(duration) || duration < 1 ||
        duration > MAX_DURATION_SECONDS[mediaType]) {
      return { valid: false, reason: 'invalid_duration' };
    }
  }

  for (const dimension of ['width', 'height'] as const) {
    const size = normalizedOptions?.[dimension];
    if (size !== undefined && (typeof size !== 'number' || !Number.isInteger(size) || size < 256 || size > 2048)) {
      return { valid: false, reason: 'invalid_dimensions' };
    }
  }

  return {
    valid: true,
    value: {
      mediaType,
      prompt: value.prompt.trim(),
      modelId: value.modelId,
      idempotencyKey: value.idempotencyKey,
      retention: value.retention,
      ...(normalizedOptions ? { options: normalizedOptions } : {}),
    },
  };
}

const ALLOWED_TRANSITIONS: Record<MediaJobStatus, readonly MediaJobStatus[]> = {
  queued: ['claimed', 'cancelled', 'expired'],
  claimed: ['running', 'queued', 'cancelled', 'expired'],
  running: ['succeeded', 'failed', 'queued', 'cancelled', 'expired'],
  succeeded: [],
  failed: [],
  cancelled: [],
  expired: [],
};

export function canTransitionMediaJob(from: MediaJobStatus, to: MediaJobStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}
