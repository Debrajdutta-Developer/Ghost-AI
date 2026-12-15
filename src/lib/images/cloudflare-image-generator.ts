export interface ImageGenerator {
  generate(prompt: string, steps: number): Promise<Buffer>;
}

interface CloudflareImageGeneratorOptions {
  accountId?: string;
  apiToken?: string;
  fetcher?: typeof fetch;
}

export function createCloudflareImageGenerator(options: CloudflareImageGeneratorOptions): ImageGenerator | undefined {
  const accountId = options.accountId?.trim();
  const apiToken = options.apiToken?.trim();
  if (!accountId && !apiToken) return undefined;
  if (!accountId || !/^[a-f0-9]{32}$/i.test(accountId) || !apiToken) {
    throw new Error('Image generation credentials are incomplete or invalid.');
  }

  const fetcher = options.fetcher ?? fetch;
  return {
    async generate(prompt, steps) {
      const response = await fetcher(
        'https://api.cloudflare.com/client/v4/accounts/' + accountId + '/ai/run/@cf/black-forest-labs/flux-1-schnell',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + apiToken,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ prompt, steps }),
          signal: AbortSignal.timeout(90_000),
        },
      );
      if (!response.ok) throw new Error('image_provider_unavailable');
      const payload = await response.json() as { success?: boolean; result?: { image?: string } };
      if (payload.success === false || typeof payload.result?.image !== 'string') {
        throw new Error('image_provider_invalid_response');
      }
      const bytes = Buffer.from(payload.result.image, 'base64');
      if (bytes.length < 4 || bytes.length > 5 * 1024 * 1024 ||
          bytes.subarray(0, 3)[0] !== 0xff || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
        throw new Error('image_provider_invalid_image');
      }
      return bytes;
    },
  };
}
