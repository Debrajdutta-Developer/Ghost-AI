import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, GraduationCap, Image as ImageIcon, Pencil, RotateCcw, Square } from 'lucide-react';
import type { ChatMessage, Conversation } from '../features/chat/chat-service';
import type { AIAttachment } from '../lib/ai/provider';
import { getNeonBearerToken } from '../cloud-mesh/client/neon-auth-client';
import { ChatComposer } from './ChatComposer';
import { GhostMark } from './GhostMark';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatViewProps {
  conversation: Conversation | null;
  draft: string;
  onDraftChange: (value: string) => void;
  isGenerating: boolean;
  localModelProgress: string;
  onSendMessage: (overridePrompt?: string, attachments?: AIAttachment[]) => void;
  onStopGeneration: () => void;
  onRegenerateMessage: (assistantMessageId: string) => void;
}

function AssistantMessageActions({
  message,
  isGenerating,
  onRegenerate,
}: {
  message: ChatMessage;
  isGenerating: boolean;
  onRegenerate: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const text = message.content || message.error || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable.
    }
  };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-1">
      {message.content && (
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy response"
          className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      )}
      <button
        type="button"
        disabled={isGenerating}
        onClick={onRegenerate}
        aria-label="Regenerate response"
        className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/70 disabled:opacity-40 transition-colors cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Regenerate</span>
      </button>
    </div>
  );
}

export function ChatView({
  conversation,
  draft,
  onDraftChange,
  isGenerating,
  localModelProgress,
  onSendMessage,
  onStopGeneration,
  onRegenerateMessage,
}: ChatViewProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null);
  const prevConvIdRef = useRef<string | null>(null);
  const prevMsgCountRef = useRef<number>(0);
  const messages = conversation?.messages ?? [];
  const isEmpty = messages.length === 0;
  const convId = conversation?.id ?? null;
  const [imageConfigured, setImageConfigured] = useState(false);
  const [mediaImageModelId, setMediaImageModelId] = useState<string | null>(null);
  const [imageGenerating, setImageGenerating] = useState(false);
  const [imageError, setImageError] = useState('');
  const [generatedImages, setGeneratedImages] = useState<Array<{ id: string; prompt: string; url: string; filename: string }>>([]);
  const generatedImageUrlsRef = useRef<string[]>([]);
  const currentConversationIdRef = useRef<string | null>(convId);
  currentConversationIdRef.current = convId;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const token = await getNeonBearerToken();
        const headers = { 'x-ghost-session': token };
        const [imageResponse, mediaResponse] = await Promise.all([
          fetch('/api/images/status', { headers }),
          fetch('/api/media/models', { headers }),
        ]);
        const imagePayload = imageResponse.ok
          ? await imageResponse.json() as { configured?: boolean }
          : {};
        const mediaPayload = mediaResponse.ok
          ? await mediaResponse.json() as { models?: Array<{ id: string; mediaType: string }> }
          : {};
        const imageModel = mediaPayload.models?.find((model) => model.mediaType === 'image');
        if (!cancelled) {
          setMediaImageModelId(imageModel?.id ?? null);
          setImageConfigured(Boolean(imagePayload.configured || imageModel));
        }
      } catch {
        if (!cancelled) {
          setMediaImageModelId(null);
          setImageConfigured(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    generatedImageUrlsRef.current.splice(0).forEach((url) => URL.revokeObjectURL(url));
    setGeneratedImages([]);
    setImageError('');
  }, [convId]);

  useEffect(() => () => {
    generatedImageUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const generateImage = async (prompt: string) => {
    if (!imageConfigured || imageGenerating || !prompt.trim()) return;
    setImageGenerating(true);
    setImageError('');
    try {
      const token = await getNeonBearerToken();
      const headers = { 'Content-Type': 'application/json', 'x-ghost-session': token };

      if (mediaImageModelId) {
        const queued = await fetch('/api/media/jobs', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            mediaType: 'image',
            prompt: prompt.trim(),
            modelId: mediaImageModelId,
            idempotencyKey: crypto.randomUUID(),
            retention: 'library',
            options: { width: 1024, height: 1024 },
          }),
        });
        const queuedPayload = await queued.json() as { error?: string; job?: { id: string } };
        if (queued.ok && queuedPayload.job) {
          let completed: { downloadUrl?: string; job?: { status?: string; errorCode?: string } } | null = null;
          for (let attempt = 0; attempt < 120; attempt += 1) {
            await new Promise((resolve) => window.setTimeout(resolve, 2000));
            const statusResponse = await fetch('/api/media/jobs/' + queuedPayload.job.id, {
              headers: { 'x-ghost-session': token },
            });
            if (!statusResponse.ok) throw new Error('The media job was accepted, but its status could not be checked.');
            const statusPayload = await statusResponse.json() as { downloadUrl?: string; job?: { status?: string; errorCode?: string } };
            if (statusPayload.job?.status === 'succeeded' && statusPayload.downloadUrl) {
              completed = statusPayload;
              break;
            }
            if (statusPayload.job?.status === 'failed' || statusPayload.job?.status === 'cancelled' || statusPayload.job?.status === 'expired') {
              throw new Error('Image generation failed: ' + (statusPayload.job.errorCode || statusPayload.job.status));
            }
          }
          if (!completed?.downloadUrl) throw new Error('The image is still queued or generating. Check the Media Library shortly.');
          if (currentConversationIdRef.current !== convId) return;
          setGeneratedImages((current) => [...current, {
            id: queuedPayload.job!.id,
            prompt: prompt.trim(),
            url: completed!.downloadUrl!,
            filename: 'ghost-ai-' + queuedPayload.job!.id + '.jpg',
          }]);
          return;
        }
        if (queued.status !== 503 && queued.status !== 404) {
          throw new Error(queuedPayload.error || 'Media job submission failed.');
        }
      }

      const response = await fetch('/api/images/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt: prompt.trim(), steps: 4 }),
      });
      const payload = await response.json() as { error?: string; file?: { id: string; filename: string } };
      if (!response.ok || !payload.file) {
        const reason = payload.error === 'image_generation_not_configured'
          ? 'Image generation is not configured on the server. Configure a reviewed model, worker and object storage.'
          : payload.error === 'library_quota_exceeded'
            ? 'Your Library storage quota is full. Delete an old file before generating another image.'
            : 'Image generation failed. The provider may be unavailable or its quota may be exhausted.';
        throw new Error(reason);
      }
      const imageResponse = await fetch('/api/library/' + payload.file.id + '/content', { headers: { 'x-ghost-session': token } });
      if (!imageResponse.ok) throw new Error('The image was generated and saved, but its preview could not be loaded. Open Library to access it.');
      const url = URL.createObjectURL(await imageResponse.blob());
      if (currentConversationIdRef.current !== convId) {
        URL.revokeObjectURL(url);
        return;
      }
      generatedImageUrlsRef.current.push(url);
      setGeneratedImages((current) => [...current, { id: payload.file!.id, prompt: prompt.trim(), url, filename: payload.file!.filename }]);
    } catch (error) {
      setImageError(error instanceof Error ? error.message : 'Image generation failed.');
    } finally {
      setImageGenerating(false);
    }
  };

  const renderGeneratedImages = () => generatedImages.length > 0 ? (
    <section className="space-y-4" aria-label="Generated images">
      {generatedImages.map((image) => (
        <div key={image.id} className="space-y-3">
          <div className="flex justify-end"><div className="max-w-[88%] sm:max-w-[78%] rounded-3xl bg-slate-100 dark:bg-[#232834] px-4 sm:px-5 py-3 text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">{image.prompt}</div></div>
          <article className="flex items-start gap-3 sm:gap-4 min-w-0">
          <div className="shrink-0 mt-0.5 w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1E222B] border border-slate-200/80 dark:border-slate-800 flex items-center justify-center"><GhostMark className="w-4 h-4" /></div>
          <div className="flex-1 min-w-0 space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">GHOST AI · Image generated · Saved to Library</p>
            <img src={image.url} alt={'Generated image for: ' + image.prompt} className="max-w-full h-auto rounded-2xl border border-slate-200 dark:border-slate-800" />
            <a href={image.url} download={image.filename} className="inline-flex min-h-9 items-center rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800">Download image</a>
          </div>
        </article>
        </div>
      ))}
    </section>
  ) : null;

  useEffect(() => {
    if (isEmpty) {
      prevConvIdRef.current = convId;
      prevMsgCountRef.current = 0;
      return;
    }

    const switchedConversation = prevConvIdRef.current !== convId;
    const messageAppended = !switchedConversation && messages.length > prevMsgCountRef.current;

    if (switchedConversation) {
      if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
    } else if (messageAppended || isGenerating) {
      scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }

    prevConvIdRef.current = convId;
    prevMsgCountRef.current = messages.length;
  }, [convId, isEmpty, messages.length, isGenerating]);

  if (isEmpty && !isGenerating && !imageGenerating && generatedImages.length === 0 && !imageError) {
    return (
      <div className="ghost-chat-empty flex-1 min-h-0 flex flex-col justify-between overflow-y-auto bg-white dark:bg-[#111111]">
        <div className="flex-1 flex flex-col justify-end sm:justify-center px-5 sm:px-8 pb-8 sm:pb-12">
          <div className="w-full max-w-3xl mx-auto space-y-7">
            <div className="ghost-shortcuts grid gap-1">
              <button type="button" onClick={() => onDraftChange('Teach me a new concept step by step.')} className="ghost-shortcut">
                <GraduationCap className="h-8 w-8" aria-hidden="true" />
                <span>Learn something</span>
              </button>
              <button type="button" onClick={() => onDraftChange('Help me research and plan an image concept.')} className="ghost-shortcut">
                <ImageIcon className="h-8 w-8" aria-hidden="true" />
                <span>Create an image</span>
              </button>
              <button type="button" onClick={() => onDraftChange('Help me write or edit the following: ')} className="ghost-shortcut">
                <Pencil className="h-8 w-8" aria-hidden="true" />
                <span>Write or edit</span>
              </button>
            </div>
          </div>
        </div>

        <div className="shrink-0 pt-2">
          <p className="mx-5 mb-2 text-center text-[11px] text-slate-500 dark:text-slate-400">Local model: Qwen2.5-Coder 1.5B · first use downloads model weights to this browser.</p>
          {!imageConfigured && <p className="mx-5 mb-2 text-center text-[11px] text-slate-500 dark:text-slate-400">Image creation is unavailable until the server has Cloudflare Workers AI credentials and Library storage configured.</p>}
          <ChatComposer
            value={draft}
            onChange={onDraftChange}
            onSend={(attachments) => onSendMessage(undefined, attachments)}
            onStop={onStopGeneration}
            isGenerating={isGenerating}
            onGenerateImage={generateImage}
            isGeneratingImage={imageGenerating}
            imageConfigured={imageConfigured}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div ref={scrollContainerRef} className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 pt-5 pb-6">
        <div className="w-full max-w-3xl mx-auto space-y-8">
          {messages.map((message) =>
            message.role === 'user' ? (
              <div key={message.id} className="flex justify-end">
                <div className="max-w-[88%] sm:max-w-[78%] rounded-3xl bg-slate-100 dark:bg-[#232834] px-4 sm:px-5 py-3 text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">
                  {message.content}
                </div>
              </div>
            ) : (
              <article key={message.id} className="flex items-start gap-3 sm:gap-4 min-w-0">
                <div className="shrink-0 mt-0.5 w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1E222B] border border-slate-200/80 dark:border-slate-800 flex items-center justify-center">
                  <GhostMark className="w-4 h-4" />
                </div>

                <div className="flex-1 min-w-0">
                  {(message.provider || message.model || message.epistemicLabel) && (
                    <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-300">GHOST AI</span>
                      {message.epistemicLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{message.epistemicLabel.replace(/_/g, ' ').toLowerCase()}</span>
                        </>
                      )}
                      {message.model && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px]">{message.model}</span>
                        </>
                      )}
                    </div>
                  )}

                  {message.error ? (
                    <div role="alert" className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 px-4 py-3.5 text-sm text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="font-medium">Unable to complete request</p>
                        <p className="mt-0.5 text-rose-700 dark:text-rose-300/90 break-words">{message.error}</p>
                      </div>
                    </div>
                  ) : message.aborted ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400 italic">
                      Generation stopped before a response completed.
                    </p>
                  ) : (
                    <MarkdownRenderer content={message.content} />
                  )}

                  <AssistantMessageActions
                    message={message}
                    isGenerating={isGenerating}
                    onRegenerate={() => onRegenerateMessage(message.id)}
                  />
                </div>
              </article>
            ),
          )}

          {renderGeneratedImages()}
          {imageError && <p role="alert" className="ml-11 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">{imageError}</p>}

          {imageGenerating && (
            <div className="flex items-start gap-3 sm:gap-4" aria-live="polite" aria-busy="true">
              <div className="shrink-0 mt-0.5 w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1E222B] border border-slate-200/80 dark:border-slate-800 flex items-center justify-center"><ImageIcon className="w-4 h-4 animate-pulse" /></div>
              <div className="flex-1 min-w-0 space-y-2 pt-1"><p className="text-xs font-medium text-slate-600 dark:text-slate-300">Creating your image with FLUX.1 Schnell…</p><div className="h-2.5 max-w-md w-4/5 rounded-full bg-slate-200 dark:bg-slate-800 animate-pulse" /></div>
            </div>
          )}

          {isGenerating && (
            <div className="flex items-start gap-3 sm:gap-4" aria-live="polite" aria-busy="true">
              <div className="shrink-0 mt-0.5 w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1E222B] border border-slate-200/80 dark:border-slate-800 flex items-center justify-center">
                <GhostMark className="w-4 h-4 animate-pulse" />
              </div>
              <div className="flex-1 min-w-0 space-y-2.5 pt-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {localModelProgress.toLowerCase().includes('load') || localModelProgress.toLowerCase().includes('prepar') ? localModelProgress : 'Generating on this device…'}
                  </span>
                  <button
                    type="button"
                    onClick={onStopGeneration}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                </div>
                <div className="space-y-2 max-w-md">
                  <div className="h-2.5 w-4/5 rounded-full bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
                  <div className="h-2.5 w-3/5 rounded-full bg-slate-200/70 dark:bg-slate-800/80 animate-pulse" />
                </div>
              </div>
            </div>
          )}

          <div ref={scrollAnchorRef} />
        </div>
      </div>

      <div className="shrink-0 bg-gradient-to-t from-white via-white/95 to-transparent dark:from-[#13151A] dark:via-[#13151A]/95 pt-3">
        {!imageConfigured && <p className="mx-5 mb-2 text-center text-[11px] text-slate-500 dark:text-slate-400">Image creation is unavailable until the server has Cloudflare Workers AI credentials and Library storage configured.</p>}
        <ChatComposer
          value={draft}
          onChange={onDraftChange}
          onSend={(attachments) => onSendMessage(undefined, attachments)}
          onStop={onStopGeneration}
          isGenerating={isGenerating}
          onGenerateImage={generateImage}
          isGeneratingImage={imageGenerating}
          imageConfigured={imageConfigured}
        />
      </div>
    </div>
  );
}
