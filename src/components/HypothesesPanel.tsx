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
    <div className="space-y-8">
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Hypotheses</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hypotheses are falsifiable explanations strictly separated from factual evidence and
              discoveries.
            </p>
          </div>
          <EpistemicLabel epistemicClass="HYPOTHESIS" />
        </div>

        {hypotheses.length === 0 ? (
          <p className="pt-4 text-sm text-slate-500">
            No hypotheses recorded for this task yet. Propose one below with falsification criteria.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 mt-2">
            {hypotheses.map((hyp) => (
              <article key={hyp.id} className="py-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono tabular-nums text-slate-700">{hyp.id}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-800">
                      Status: {STATUS_LABELS[hyp.status]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Confidence: {(hyp.confidence * 100).toFixed(0)}%
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-emerald-700">
                      Supporting: {hyp.supportingEvidenceIds.length}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-rose-700">
                      Contradicting: {hyp.contradictingEvidenceIds.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {hyp.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => onTransitionHypothesis(hyp.id, 'proposed')}
                        className="px-3 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                      >
                        Propose
                      </button>
                    )}
                    {hyp.status === 'proposed' && (
                      <button
                        type="button"
                        onClick={() => onTransitionHypothesis(hyp.id, 'under_test')}
                        className="px-3 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                      >
                        Begin Testing
                      </button>
                    )}
                    {hyp.status === 'under_test' && (
                      <button
                        type="button"
                        onClick={() => onTransitionHypothesis(hyp.id, 'refuted')}
                        className="px-3 py-1 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md cursor-pointer"
                      >
                        Mark Refuted
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-sm font-medium text-slate-900 leading-relaxed">{hyp.statement}</p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-600">
                  <div>
                    <span className="font-semibold text-slate-800">Falsification criteria: </span>
                    {hyp.falsificationCriteria}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">Limitations: </span>
                    {hyp.limitations.join(' · ')}
                  </div>
                </div>

                {hyp.verificationId && (
                  <p className="text-xs font-mono text-emerald-700">
                    Linked Verification: {hyp.verificationId}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <h3 className="text-base font-semibold text-slate-900 mb-4">Propose New Hypothesis</h3>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div role="alert" className="p-3 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-md">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="hyp-statement" className="block text-xs font-medium text-slate-700 mb-1">
              Hypothesis statement
            </label>
            <textarea
              id="hyp-statement"
              rows={2}
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              placeholder="State a concrete, testable claim (minimum 10 characters)"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="hyp-falsification"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Falsification criteria
            </label>
            <input
              id="hyp-falsification"
              type="text"
              value={falsificationCriteria}
              onChange={(e) => setFalsificationCriteria(e.target.value)}
              placeholder="Define the exact condition that would refute this hypothesis"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="hyp-confidence"
                className="block text-xs font-medium text-slate-700 mb-1"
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
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="hyp-limitation"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Primary limitation or boundary condition
              </label>
              <input
                id="hyp-limitation"
                type="text"
                value={limitation}
                onChange={(e) => setLimitation(e.target.value)}
                placeholder="e.g., Valid only for finite-dimensional regimes"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
            >
              Add Hypothesis
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
