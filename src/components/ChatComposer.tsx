import { useEffect, useRef, type KeyboardEvent } from 'react';
import { ArrowUp, Square } from 'lucide-react';
import { ANALYSIS_MODE_LABELS } from '../features/chat/chat-service';
import type { ResearchAnalysisMode } from '../lib/ai/provider';
import { RESEARCH_DOMAIN_LABELS, type ResearchDomain } from '../types/domain';

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  isGenerating: boolean;
  mode: ResearchAnalysisMode;
  onModeChange: (mode: ResearchAnalysisMode) => void;
  domain: ResearchDomain;
  onDomainChange: (domain: ResearchDomain) => void;
}

export function ChatComposer({
  value,
  onChange,
  onSend,
  onStop,
  isGenerating,
  mode,
  onModeChange,
  domain,
  onDomainChange,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const canSend = value.trim().length > 0 && !isGenerating;

  // Auto-resize multiline textarea smoothly up to 180px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 180);
    el.style.height = `${Math.max(44, nextHeight)}px`;
  }, [value]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) {
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) {
        onSend();
      }
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-3 sm:px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="rounded-[26px] bg-slate-100/95 dark:bg-[#1E222B] border border-slate-200/90 dark:border-slate-800 shadow-[0_2px_16px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.28)] transition-shadow focus-within:border-blue-500/50 dark:focus-within:border-blue-400/50 focus-within:ring-2 focus-within:ring-blue-500/15 dark:focus-within:ring-blue-400/20">
        <div className="px-4 pt-3 pb-1">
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
            placeholder="Ask GHOST AI anything..."
            aria-label="Ask GHOST AI anything"
            className="w-full resize-none bg-transparent text-[15px] leading-6 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none max-h-[180px] overflow-y-auto"
          />
        </div>

        <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
          <div className="flex flex-1 items-center gap-1.5 min-w-0">
            <label htmlFor="composer-mode-select" className="sr-only">
              Reasoning mode
            </label>
            <select
              id="composer-mode-select"
              value={mode}
              disabled={isGenerating}
              onChange={(e) => onModeChange(e.target.value as ResearchAnalysisMode)}
              className="flex-1 sm:flex-none min-w-0 min-h-[38px] sm:max-w-[175px] truncate px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-xl bg-white/85 dark:bg-[#14171E] text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none cursor-pointer disabled:opacity-50"
            >
              {(Object.keys(ANALYSIS_MODE_LABELS) as ResearchAnalysisMode[]).map((key) => (
                <option key={key} value={key}>
                  {ANALYSIS_MODE_LABELS[key]}
                </option>
              ))}
            </select>

            <label htmlFor="composer-domain-select" className="sr-only">
              Research domain
            </label>
            <select
              id="composer-domain-select"
              value={domain}
              disabled={isGenerating}
              onChange={(e) => onDomainChange(e.target.value as ResearchDomain)}
              className="flex-1 sm:flex-none min-w-0 min-h-[38px] sm:max-w-[210px] truncate px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-xl bg-white/85 dark:bg-[#14171E] text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none cursor-pointer disabled:opacity-50"
            >
              {(Object.keys(RESEARCH_DOMAIN_LABELS) as ResearchDomain[]).map((key) => (
                <option key={key} value={key}>
                  {RESEARCH_DOMAIN_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div className="shrink-0">
            {isGenerating ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generation"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSend}
                disabled={!canSend}
                aria-label="Send message"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-blue-600 dark:bg-blue-500 text-white hover:bg-blue-700 dark:hover:bg-blue-400 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ArrowUp className="w-5 h-5" aria-hidden="true" />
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
