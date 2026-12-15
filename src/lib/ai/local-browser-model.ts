/**
 * Browser-local GHOST AI inference using WebLLM + prebuilt Qwen2.5-Coder weights.
 * Model execution stays on the visitor's device; no AI inference API key is used.
 */
type LocalChatRole = 'system' | 'user' | 'assistant';
type LocalChatMessage = { role: LocalChatRole; content: string };
type LocalChunk = { choices?: Array<{ delta?: { content?: string } }> };
type LocalEngine = {
  chat: { completions: { create: (options: Record<string, unknown>) => Promise<AsyncIterable<LocalChunk>> } };
  interruptGenerate?: () => void | Promise<void>;
};
type WebLLMModule = {
  CreateMLCEngine: (
    modelId: string,
    options: { initProgressCallback?: (report: { text?: string }) => void },
  ) => Promise<LocalEngine>;
};

export const LOCAL_MODEL_ID = 'Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC';
let enginePromise: Promise<LocalEngine> | null = null;

async function getEngine(onProgress?: (message: string) => void): Promise<LocalEngine> {
  if (!('gpu' in navigator)) {
    throw new Error('This browser does not expose WebGPU. Try an up-to-date Chrome browser on a WebGPU-compatible device.');
  }
  if (!enginePromise) {
    enginePromise = (async () => {
      // WebLLM is loaded on demand so the main app bundle stays small.
      // @ts-ignore - WebLLM is intentionally loaded from its official ESM CDN.
      const webllm = await import(/* @vite-ignore */ 'https://esm.run/@mlc-ai/web-llm') as WebLLMModule;
      return webllm.CreateMLCEngine(LOCAL_MODEL_ID, {
        initProgressCallback: (report) => onProgress?.(report.text || 'Preparing local model…'),
      });
    })().catch((error) => {
      enginePromise = null;
      throw error;
    });
  }
  onProgress?.('Loading local model…');
  return enginePromise;
}

export async function generateLocalBrowserReply(input: {
  prompt: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
  onToken?: (token: string) => void;
}): Promise<string> {
  if (input.signal?.aborted) throw new DOMException('Generation cancelled.', 'AbortError');
  const engine = await getEngine(input.onProgress);
  if (input.signal?.aborted) throw new DOMException('Generation cancelled.', 'AbortError');

  const messages: LocalChatMessage[] = [
    {
      role: 'system',
      content: [
        'You are GHOST AI, a helpful general assistant and practical coding tutor.',
        'You can explain concepts, write and review HTML, CSS, JavaScript, TypeScript, React and Python, and help plan responsive website and UI implementations.',
        'Give complete, runnable examples when asked. Explain limitations honestly. Do not claim you edited files, ran code, accessed the internet, or deployed a website unless a tool actually did so.',
        'You have no live web access in this local mode. Clearly say when current information needs checking.',
      ].join(' '),
    },
    ...input.history.slice(-8).map((message) => ({ role: message.role, content: message.content.slice(0, 5000) })),
    { role: 'user', content: input.prompt.slice(0, 10000) },
  ];

  const abort = () => { void engine.interruptGenerate?.(); };
  input.signal?.addEventListener('abort', abort, { once: true });
  try {
    const stream = await engine.chat.completions.create({
      messages,
      stream: true,
      temperature: 0.65,
      max_tokens: 900,
    });
    let output = '';
    for await (const chunk of stream) {
      if (input.signal?.aborted) throw new DOMException('Generation cancelled.', 'AbortError');
      const token = chunk.choices?.[0]?.delta?.content;
      if (typeof token === 'string' && token) {
        output += token;
        input.onToken?.(token);
      }
    }
    if (!output.trim()) throw new Error('The local model returned an empty response. Try again with a shorter prompt.');
    return output;
  } finally {
    input.signal?.removeEventListener('abort', abort);
  }
}
