import { useState, type FormEvent } from 'react';
import { EpistemicLabel } from './EpistemicLabel';
import type { CreateHypothesisInput } from '../features/hypotheses/hypothesis-service';
import type { Hypothesis, HypothesisStatus } from '../types/domain';

interface HypothesesPanelProps {
  taskId: string;
  hypotheses: Hypothesis[];
  onAddHypothesis: (input: CreateHypothesisInput) => void;
  onTransitionHypothesis: (hypothesisId: string, nextStatus: HypothesisStatus) => void;
}

const STATUS_LABELS: Record<HypothesisStatus, string> = {
  draft: 'Draft',
  proposed: 'Proposed',
  under_test: 'Under Test',
  corroborated: 'Corroborated',
  refuted: 'Refuted',
  inconclusive: 'Inconclusive',
  retracted: 'Retracted',
};

export function HypothesesPanel({
  taskId,
  hypotheses,
  onAddHypothesis,
  onTransitionHypothesis,
}: HypothesesPanelProps) {
  const [statement, setStatement] = useState('');
  const [falsificationCriteria, setFalsificationCriteria] = useState('');
  const [confidence, setConfidence] = useState('0.50');
  const [limitation, setLimitation] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      onAddHypothesis({
        taskId,
        statement,
        falsificationCriteria,
        confidence: Number.parseFloat(confidence),
        limitations: limitation.trim() ? [limitation.trim()] : [],
      });
      setStatement('');
      setFalsificationCriteria('');
      setConfidence('0.50');
      setLimitation('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid hypothesis input.');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200/80 dark:border-slate-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Hypotheses
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Hypotheses are falsifiable explanations strictly separated from factual evidence and
              discoveries.
            </p>
          </div>
          <EpistemicLabel epistemicClass="HYPOTHESIS" />
        </div>

        {hypotheses.length === 0 ? (
          <p className="pt-4 text-sm text-slate-500 dark:text-slate-400">
            No hypotheses recorded for this task yet. Propose one below with falsification criteria.
          </p>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800 mt-2">
            {hypotheses.map((hyp) => (
              <article key={hyp.id} className="py-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{hyp.id}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Status: {STATUS_LABELS[hyp.status]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Confidence: {(hyp.confidence * 100).toFixed(0)}%
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      Supporting: {hyp.supportingEvidenceIds.length}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-rose-700 dark:text-rose-400">
                      Contradicting: {hyp.contradictingEvidenceIds.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {hyp.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => onTransitionHypothesis(hyp.id, 'proposed')}
                        className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#232834] hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
                      >
                        Propose
                      </button>
                    )}
                    {hyp.status === 'proposed' && (
                      <button
                        type="button"
                        onClick={() => onTransitionHypothesis(hyp.id, 'under_test')}
                        className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 rounded-xl cursor-pointer"
                      >
                        Begin Testing
                      </button>
                    )}
                    {hyp.status === 'under_test' && (
                      <button
                        type="button"
                        onClick={() => onTransitionHypothesis(hyp.id, 'refuted')}
                        className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/60 rounded-xl cursor-pointer"
                      >
                        Mark Refuted
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                  {hyp.statement}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-400">
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Falsification criteria: </span>
                    {hyp.falsificationCriteria}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Limitations: </span>
                    {hyp.limitations.join(' · ')}
                  </div>
                </div>

                {hyp.verificationId && (
                  <p className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                    Linked Verification: {hyp.verificationId}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
          Propose New Hypothesis
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3.5 text-sm text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-xl"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="hyp-statement" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Hypothesis statement
            </label>
            <textarea
              id="hyp-statement"
              rows={2}
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              placeholder="State a concrete, testable claim (minimum 10 characters)"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#13151A] focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="hyp-falsification"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Falsification criteria
            </label>
            <input
              id="hyp-falsification"
              type="text"
              value={falsificationCriteria}
              onChange={(e) => setFalsificationCriteria(e.target.value)}
              placeholder="Define the exact condition that would refute this hypothesis"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#13151A] focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="hyp-confidence"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Initial confidence (0.00–1.00)
              </label>
              <input
                id="hyp-confidence"
                type="number"
                step="0.01"
                min="0"
                max="1"
                value={confidence}
                onChange={(e) => setConfidence(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-[#13151A] focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="hyp-limitation"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Primary limitation or boundary condition
              </label>
              <input
                id="hyp-limitation"
                type="text"
                value={limitation}
                onChange={(e) => setLimitation(e.target.value)}
                placeholder="e.g., Valid only for finite-dimensional regimes"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#13151A] focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-xl transition-colors cursor-pointer"
            >
              Add Hypothesis
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
