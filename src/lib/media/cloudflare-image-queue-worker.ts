import type { ImageGenerator } from '../images/cloudflare-image-generator.ts';
import type { MediaObjectStorage } from './s3-compatible-media-object-storage.ts';
import type { MediaWorkerRepository } from './postgres-media-worker-repository.ts';

export interface CloudflareImageQueueWorkerOptions {
  workerId: string;
  modelId: string;
  repository: MediaWorkerRepository;
  generator: ImageGenerator;
  storage: MediaObjectStorage;
  fetcher?: typeof fetch;
}

export class CloudflareImageQueueWorker {
  private readonly fetcher: typeof fetch;

  constructor(private readonly options: CloudflareImageQueueWorkerOptions) {
    this.fetcher = options.fetcher ?? fetch;
  }

  async runOnce(): Promise<boolean> {
    const job = await this.options.repository.claimNext({
      workerId: this.options.workerId,
      mediaTypes: ['image'],
      modelIds: [this.options.modelId],
      maxConcurrentJobs: 1,
    });
    if (!job) return false;

    const started = await this.options.repository.start(job.id, this.options.workerId);
    if (!started) return true;

    try {
      const bytes = await this.options.generator.generate(job.prompt, 4);
      const signed = this.options.storage.createUploadUrl({
        jobId: job.id,
        mediaType: 'image',
        retention: job.retention,
        mimeType: 'image/jpeg',
      });
      const uploaded = await this.fetcher(signed.url, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg' },
        body: new Uint8Array(bytes),
        signal: AbortSignal.timeout(60_000),
      });
      if (!uploaded.ok) throw new Error('media_object_upload_failed');
      const completed = await this.options.repository.complete(job.id, this.options.workerId, {
        objectKey: signed.objectKey,
        mimeType: 'image/jpeg',
        sizeBytes: bytes.byteLength,
      });
      if (!completed) throw new Error('media_job_completion_rejected');
    } catch {
      await this.options.repository.fail(job.id, this.options.workerId, 'image_generation_failed', true)
        .catch(() => null);
    }
    return true;
  }
}
