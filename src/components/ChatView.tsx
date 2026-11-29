import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, RotateCcw, Square } from 'lucide-react';
import type { ChatMessage, Conversation } from '../features/chat/chat-service';
import type { ResearchAnalysisMode } from '../lib/ai/provider';
import type { ResearchDomain } from '../types/domain';
import { ChatComposer } from './ChatComposer';
import { GhostMark } from './GhostMark';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatViewProps {
  conversation: Conversation | null;
  draft: string;
  onDraftChange: (value: string) => void;
  mode: ResearchAnalysisMode;
  onModeChange: (mode: ResearchAnalysisMode) => void;
  domain: ResearchDomain;
  onDomainChange: (domain: ResearchDomain) => void;
  isGenerating: boolean;
  onSendMessage: (overridePrompt?: string) => void;
  onStopGeneration: () => void;
  onRegenerateMessage: (assistantMessageId: string) => void;
}

const STARTER_PROMPTS: ReadonlyArray<{
  label: string;
  prompt: string;
  domain: ResearchDomain;
  mode: ResearchAnalysisMode;
}> = [
  {
    label: 'Cache-oblivious transpose hypothesis',
    prompt:
      'Propose a falsifiable hypothesis comparing L1 cache misses of recursive cache-oblivious vs naive matrix transposition for N >= 4096.',
    domain: 'computer_science_algorithms',
    mode: 'propose_hypothesis',
  },
  {
    label: 'Critique quantum ZNE under correlated noise',
    prompt:
      'Critique the assumptions behind linear zero-noise extrapolation when superconducting qubits experience temporally correlated dephasing.',
    domain: 'physics_quantum',
    mode: 'critique_evidence',
  },
  {
    label: 'Design a reproducible benchmark protocol',
    prompt:
      'Design a deterministic, reproducible benchmark protocol to evaluate telemetry anomaly recall under replay drift.',
    domain: 'cybersecurity_defense',
    mode: 'design_experiment',
  },
];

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
  mode,
  onModeChange,
  domain,
  onDomainChange,
  isGenerating,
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

  useEffect(() => {
    if (isEmpty) {
      prevConvIdRef.current = convId;
      prevMsgCountRef.current = 0;
      return;
    }

    const switchedConversation = prevConvIdRef.current !== convId;
    const messageAppended = !switchedConversation && messages.length > prevMsgCountRef.current;

    if (switchedConversation) {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    } else if (messageAppended || isGenerating) {
      scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }

    prevConvIdRef.current = convId;
    prevMsgCountRef.current = messages.length;
  }, [convId, isEmpty, messages.length, isGenerating]);

  const handleSelectStarter = (item: (typeof STARTER_PROMPTS)[number]) => {
    onDomainChange(item.domain);
    onModeChange(item.mode);
    onSendMessage(item.prompt);
  };

  if (isEmpty && !isGenerating) {
    return (
      <div className="flex-1 min-h-0 flex flex-col justify-between overflow-y-auto">
        <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
          <div className="w-full max-w-3xl mx-auto text-center space-y-4">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-slate-100 dark:bg-[#1E222B] border border-slate-200/80 dark:border-slate-800">
              <GhostMark className="w-6 h-6" />
            </div>

            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-balance bg-gradient-to-r from-slate-900 via-slate-800 to-blue-700 dark:from-slate-50 dark:via-slate-200 dark:to-blue-300 bg-clip-text text-transparent leading-tight">
              Where should we begin?
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
              Explore questions, investigate hypotheses, and discover what is possible.
            </p>

            <div className="pt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-2xl mx-auto text-left">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleSelectStarter(item)}
                  className="min-h-[48px] p-3.5 rounded-2xl bg-slate-50 dark:bg-[#1A1D24] hover:bg-slate-100 dark:hover:bg-[#222733] border border-slate-200/80 dark:border-slate-800/90 transition-colors text-left cursor-pointer"
                >
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-snug">
                    {item.label}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="shrink-0 pt-2">
          <ChatComposer
            value={draft}
            onChange={onDraftChange}
            onSend={() => onSendMessage()}
            onStop={onStopGeneration}
            isGenerating={isGenerating}
            mode={mode}
            onModeChange={onModeChange}
            domain={domain}
            onDomainChange={onDomainChange}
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
                    <div
                      role="alert"
                      className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 px-4 py-3.5 text-sm text-rose-800 dark:text-rose-200 flex items-start gap-2.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="font-medium">Unable to complete request</p>
                        <p className="mt-0.5 text-rose-700 dark:text-rose-300/90 break-words">
                          {message.error}
                        </p>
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

          {isGenerating && (
            <div className="flex items-start gap-3 sm:gap-4" aria-live="polite" aria-busy="true">
              <div className="shrink-0 mt-0.5 w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1E222B] border border-slate-200/80 dark:border-slate-800 flex items-center justify-center">
                <GhostMark className="w-4 h-4 animate-pulse" />
              </div>
              <div className="flex-1 min-w-0 space-y-2.5 pt-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Analyzing through server AI provider...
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
        <ChatComposer
          value={draft}
          onChange={onDraftChange}
          onSend={() => onSendMessage()}
          onStop={onStopGeneration}
          isGenerating={isGenerating}
          mode={mode}
          onModeChange={onModeChange}
          domain={domain}
          onDomainChange={onDomainChange}
        />
      </div>
    </div>
  );
}
