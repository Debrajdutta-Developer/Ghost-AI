import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowUp, AudioLines, File, Image, LoaderCircle, Mic, Plus, Sparkles, Square, Video, X } from 'lucide-react';
import type { AIAttachment } from '../lib/ai/provider';

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: (attachments: AIAttachment[]) => void;
  onStop: () => void;
  isGenerating: boolean;
  onGenerateImage: (prompt: string) => void;
  isGeneratingImage: boolean;
  imageConfigured: boolean;
}

type AttachmentKind = 'image' | 'video' | 'file';

interface Attachment {
  id: string;
  file: File;
  kind: AttachmentKind;
  previewUrl?: string;
}

function getAttachmentKind(file: File): AttachmentKind {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  return 'file';
}

export function ChatComposer({
  value,
  onChange,
  onSend,
  onStop,
  isGenerating,
  onGenerateImage,
  isGeneratingImage,
  imageConfigured,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isPreparingAttachments, setIsPreparingAttachments] = useState(false);
  const [imageMode, setImageMode] = useState(false);

  const canSend = imageMode
    ? Boolean(value.trim()) && imageConfigured && !isGenerating && !isGeneratingImage && !isPreparingAttachments
    : (value.trim().length > 0 || attachments.length > 0) && !isGenerating && !isPreparingAttachments;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 180);
    el.style.height = `${Math.max(44, nextHeight)}px`;
  }, [value]);

  const attachmentsRef = useRef<Attachment[]>(attachments);
  attachmentsRef.current = attachments;

  useEffect(() => {
    return () => {
      attachmentsRef.current.forEach((attachment) => {
        if (attachment.previewUrl) URL.revokeObjectURL(attachment.previewUrl);
      });
    };
  }, []);

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const next = Array.from(files).map((file) => ({
      id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
      file,
      kind: getAttachmentKind(file),
      previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
    }));
    setAttachments((current) => [...current, ...next]);
    setAttachmentMenuOpen(false);
  };

  const removeAttachment = (id: string) => {
    setAttachments((current) => {
      const target = current.find((attachment) => attachment.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return current.filter((attachment) => attachment.id !== id);
    });
  };

  const readAttachment = async (attachment: Attachment): Promise<AIAttachment> => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error(`Unable to read ${attachment.file.name}.`));
      reader.readAsDataURL(attachment.file);
    });
    const comma = dataUrl.indexOf(',');
    if (comma < 0) throw new Error(`Invalid attachment data for ${attachment.file.name}.`);
    return {
      name: attachment.file.name,
      mimeType: attachment.file.type || 'application/octet-stream',
      size: attachment.file.size,
      data: dataUrl.slice(comma + 1),
    };
  };

  const sendWithAttachments = async () => {
    if (!canSend) return;
    if (imageMode) {
      onGenerateImage(value.trim());
      onChange('');
      setImageMode(false);
      return;
    }
    setIsPreparingAttachments(true);
    setVoiceError(null);
    try {
      const payload = await Promise.all(attachments.map(readAttachment));
      onSend(payload);
      attachments.forEach((attachment) => {
        if (attachment.previewUrl) URL.revokeObjectURL(attachment.previewUrl);
      });
      setAttachments([]);
    } catch (error) {
      setVoiceError(error instanceof Error ? error.message : 'Unable to prepare attachment.');
    } finally {
      setIsPreparingAttachments(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) void sendWithAttachments();
    }
  };

  const toggleVoice = async () => {
    setVoiceError(null);

    if (isRecording) {
      setIsRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Microphone is not available in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setIsRecording(true);
    } catch {
      setVoiceError('Microphone permission was denied or unavailable.');
    }
  };

  return (
    <div className="ghost-composer-wrap w-full max-w-4xl mx-auto px-3 sm:px-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="ghost-composer relative rounded-[32px] bg-[#f4f4f4] dark:bg-[#242424] border border-transparent shadow-none transition-colors focus-within:border-slate-300 dark:focus-within:border-[#454545]">
        {attachments.length > 0 && (
          <div className="flex gap-2 overflow-x-auto px-4 pt-3 pb-1">
            {attachments.map((attachment) => (
              <div
                key={attachment.id}
                className="relative shrink-0 flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-[#14171E] px-2 py-1.5"
              >
                {attachment.previewUrl ? (
                  <img
                    src={attachment.previewUrl}
                    alt=""
                    className="h-9 w-9 rounded-lg object-cover"
                  />
                ) : attachment.kind === 'video' ? (
                  <Video className="h-4 w-4 text-slate-500" aria-hidden="true" />
                ) : (
                  <File className="h-4 w-4 text-slate-500" aria-hidden="true" />
                )}
                <span className="max-w-[150px] truncate text-xs text-slate-700 dark:text-slate-300">
                  {attachment.file.name}
                </span>
                <button
                  type="button"
                  onClick={() => removeAttachment(attachment.id)}
                  aria-label={`Remove ${attachment.file.name}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}

        {imageMode && (
          <div className="px-5 pt-3 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Image creation mode</span>
            <button type="button" onClick={() => setImageMode(false)} className="ml-auto rounded-lg px-2 py-1 hover:bg-slate-200 dark:hover:bg-slate-700">Cancel</button>
          </div>
        )}
        <div className="px-5 pt-4 pb-1">
          <label htmlFor="ghost-chat-composer" className="sr-only">
            Ask GHOST AI
          </label>
          <textarea
            ref={textareaRef}
            id="ghost-chat-composer"
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            enterKeyHint="send"
            placeholder={imageMode ? 'Describe the image you want to create…' : 'Message GHOST AI'}
            aria-label={imageMode ? 'Describe an image to generate' : 'Ask GHOST AI anything'}
            className="w-full resize-none bg-transparent text-[16px] leading-6 text-slate-900 dark:text-slate-100 placeholder:text-[#8b8b8b] focus:outline-none max-h-[180px] overflow-y-auto"
          />
        </div>

        <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-1">
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <button
                type="button"
                onClick={() => setAttachmentMenuOpen((open) => !open)}
                aria-label="Add attachment"
                aria-expanded={attachmentMenuOpen}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-[#343434] transition-colors"
              >
                <Plus className="h-7 w-7" aria-hidden="true" />
              </button>

              {attachmentMenuOpen && (
                <div className="absolute bottom-12 left-0 z-20 w-52 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171A20] p-1.5 shadow-xl">
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Image className="h-4 w-4" aria-hidden="true" />
                    Image
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImageMode(true);
                      setAttachmentMenuOpen(false);
                    }}
                    disabled={!imageConfigured || attachments.length > 0}
                    title={!imageConfigured ? 'Image generation is not configured on the server.' : attachments.length > 0 ? 'Remove attachments before creating an image.' : 'Generate an image from your prompt.'}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Create image
                    <span className="ml-auto text-[10px] text-slate-400">Free quota</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Video className="h-4 w-4" aria-hidden="true" />
                    Video
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <File className="h-4 w-4" aria-hidden="true" />
                    File
                  </button>
                  <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
                  <button
                    type="button"
                    disabled
                    title="Google Drive integration is not configured yet."
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-400 dark:text-slate-500 cursor-not-allowed"
                  >
                    <span className="text-sm">☁️</span>
                    Google Drive
                    <span className="ml-auto text-[10px]">Soon</span>
                  </button>
                </div>
              )}
            </div>

            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.currentTarget.value = '';
              }}
            />
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.currentTarget.value = '';
              }}
            />
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.txt,.csv,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip"
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.currentTarget.value = '';
              }}
            />

            {voiceError && (
              <span role="alert" className="max-w-[180px] text-[11px] text-rose-600 dark:text-rose-400">
                {voiceError}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={isRecording ? 'Stop voice recording' : 'Start voice input'}
              className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full transition-colors ${isRecording ? 'bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'}`}
            >
              <Mic className="h-7 w-7" aria-hidden="true" />
            </button>

            {(isGenerating || isGeneratingImage) ? (
              <button
                type="button"
                onClick={onStop}
                aria-label={isGeneratingImage ? 'Image is being generated' : 'Stop generation'}
                disabled={isGeneratingImage}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors cursor-pointer"
              >
                {isGeneratingImage ? <LoaderCircle className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Square className="w-4 h-4 fill-current" aria-hidden="true" />}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => value.trim() || attachments.length ? void sendWithAttachments() : void toggleVoice()}
                disabled={isPreparingAttachments || (Boolean(value.trim() || attachments.length) && !canSend)}
                aria-label={imageMode ? "Generate image" : value.trim() || attachments.length ? "Send message" : "Start voice input"}
                className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-full bg-[#3478e5] text-white hover:bg-[#2868d2] disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {value.trim() ? <ArrowUp className="w-5 h-5" aria-hidden="true" /> : <AudioLines className="w-6 h-6" aria-hidden="true" />}
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="mt-2 text-center text-[11px] text-slate-500 dark:text-slate-400 px-2">
        GHOST AI separates unverified hypotheses from verified discoveries. Verify claims before accepting.
      </p>
    </div>
  );
}
