import type { EpistemicClass } from '../types/domain';

interface EpistemicLabelProps {
  epistemicClass: EpistemicClass;
}

const STYLES: Record<EpistemicClass, { text: string; color: string; symbol: string }> = {
  FACT: { text: 'Fact', color: 'text-slate-700', symbol: '■' },
  HYPOTHESIS: { text: 'Hypothesis', color: 'text-amber-700', symbol: '◇' },
  EXPERIMENT: { text: 'Experiment', color: 'text-blue-700', symbol: '△' },
  VERIFICATION: { text: 'Verification', color: 'text-teal-700', symbol: '◎' },
  DISCOVERY: { text: 'Verified Discovery', color: 'text-emerald-700', symbol: '●' },
};

/**
 * Unboxed typographic epistemic marker (zero-pill discipline, never color-only).
 */
export function EpistemicLabel({ epistemicClass }: EpistemicLabelProps) {
  const cfg = STYLES[epistemicClass];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium tracking-tight ${cfg.color}`}>
      <span aria-hidden="true" className="text-[10px]">
        {cfg.symbol}
      </span>
      <span>{cfg.text}</span>
    </span>
  );
}
