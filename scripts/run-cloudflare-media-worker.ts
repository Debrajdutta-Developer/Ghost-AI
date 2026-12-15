import 'dotenv/config';
import { Pool } from 'pg';
import { createCloudflareImageGenerator } from '../src/lib/images/cloudflare-image-generator.ts';
import { parseMediaModelRegistry } from '../src/lib/media/media-model-registry.ts';
import { PostgresMediaWorkerRepository } from '../src/lib/media/postgres-media-worker-repository.ts';
import { createS3CompatibleMediaObjectStorageFromEnv } from '../src/lib/media/s3-compatible-media-object-storage.ts';
import { CloudflareImageQueueWorker } from '../src/lib/media/cloudflare-image-queue-worker.ts';

const databaseUrl = process.env.GHOST_MEDIA_DISPATCHER_DATABASE_URL?.trim();
if (!databaseUrl) throw new Error('GHOST_MEDIA_DISPATCHER_DATABASE_URL is required.');
const modelId = process.env.GHOST_MEDIA_CLOUDFLARE_MODEL_ID?.trim() || 'cloudflare.flux-1-schnell';
const models = parseMediaModelRegistry(process.env.GHOST_MEDIA_MODELS_JSON);
const model = models.getEnabled(modelId, 'image');
if (!model || model.provider !== 'cloudflare-workers-ai') {
  throw new Error('Cloudflare image model is not enabled in the commercially reviewed GHOST_MEDIA_MODELS_JSON registry.');
}
const generator = createCloudflareImageGenerator({
  accountId: process.env.GHOST_IMAGE_CLOUDFLARE_ACCOUNT_ID,
  apiToken: process.env.GHOST_IMAGE_CLOUDFLARE_API_TOKEN,
});
const storage = createS3CompatibleMediaObjectStorageFromEnv();
if (!generator || !storage) throw new Error('Cloudflare image provider and S3-compatible storage must both be configured.');

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: true },
  max: 2,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 10000,
  application_name: 'ghost-ai-cloudflare-image-worker',
});
const worker = new CloudflareImageQueueWorker({
  workerId: process.env.GHOST_MEDIA_CLOUDFLARE_WORKER_ID?.trim() || 'cloudflare-image-1',
  modelId,
  repository: new PostgresMediaWorkerRepository(pool),
  generator,
  storage,
});

let stopping = false;
const stop = () => { stopping = true; };
process.once('SIGTERM', stop);
process.once('SIGINT', stop);

try {
  process.stdout.write('GHOST AI Cloudflare image queue worker started.\n');
  while (!stopping) {
    try {
      const processed = await worker.runOnce();
      if (!processed) await new Promise((resolve) => setTimeout(resolve, 2000));
    } catch {
      process.stderr.write('Media worker cycle failed; retrying after backoff.\n');
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
} finally {
  await pool.end();
  process.stdout.write('GHOST AI Cloudflare image queue worker stopped.\n');
}
