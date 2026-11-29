import { useState, type FormEvent } from 'react';
import { EpistemicLabel } from './EpistemicLabel';
import type { CreateEvidenceInput } from '../features/evidence/evidence-service';
import type {
  Evidence,
  EvidenceRelationship,
  EvidenceReliability,
  Hypothesis,
} from '../types/domain';

interface EvidencePanelProps {
  taskId: string;
  hypotheses: Hypothesis[];
  evidenceList: Evidence[];
  onAddEvidence: (input: CreateEvidenceInput) => void;
}

const RELATIONSHIP_STYLES: Record<EvidenceRelationship, { label: string; color: string }> = {
  supporting: { label: 'Supporting', color: 'text-emerald-700 dark:text-emerald-400' },
  contradicting: { label: 'Contradicting', color: 'text-rose-700 dark:text-rose-400' },
  neutral: { label: 'Neutral baseline', color: 'text-slate-600 dark:text-slate-400' },
};

export function EvidencePanel({
  taskId,
  hypotheses,
  evidenceList,
  onAddEvidence,
}: EvidencePanelProps) {
  const [source, setSource] = useState('');
  const [claim, setClaim] = useState('');
  const [reliability, setReliability] = useState<EvidenceReliability>('high');
  const [relationship, setRelationship] = useState<EvidenceRelationship>('supporting');
  const [hypothesisId, setHypothesisId] = useState<string>(hypotheses[0]?.id ?? '');
  const [limitation, setLimitation] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      onAddEvidence({
        taskId,
        hypothesisId: relationship === 'neutral' ? undefined : hypothesisId || undefined,
        source,
        claim,
        reliability,
        relationship,
        limitations: limitation.trim() ? [limitation.trim()] : [],
      });
      setSource('');
      setClaim('');
      setLimitation('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid evidence input.');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200/80 dark:border-slate-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Evidence Ledger
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Every factual observation tracks its source, reliability, limitations, and whether it
              supports or contradicts a hypothesis.
            </p>
          </div>
          <EpistemicLabel epistemicClass="FACT" />
        </div>

        {evidenceList.length === 0 ? (
          <p className="pt-4 text-sm text-slate-500 dark:text-slate-400">
            No evidence records logged for this task yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800 mt-2">
            {evidenceList.map((ev) => {
              const rel = RELATIONSHIP_STYLES[ev.relationship];
              return (
                <article key={ev.id} className="py-4 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{ev.id}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${rel.color}`}>{rel.label}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">Reliability: {ev.reliability}</span>
                    {ev.hypothesisId && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">Target: {ev.hypothesisId}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(ev.timestamp).toLocaleDateString('en-US', { dateStyle: 'medium' })}
                    </span>
                  </div>
                  <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">{ev.claim}</p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                    <span>
                      <strong className="font-medium text-slate-800 dark:text-slate-200">Source:</strong> {ev.source}
                    </span>
                    <span>
                      <strong className="font-medium text-slate-800 dark:text-slate-200">Limitations:</strong>{' '}
                      {ev.limitations.join(' · ')}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
          Record Traceable Evidence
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="ev-relationship" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Relationship
              </label>
              <select
                id="ev-relationship"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value as EvidenceRelationship)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                <option value="supporting">Supporting</option>
                <option value="contradicting">Contradicting</option>
                <option value="neutral">Neutral baseline</option>
              </select>
            </div>

            <div>
              <label htmlFor="ev-reliability" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Source reliability
              </label>
              <select
                id="ev-reliability"
                value={reliability}
                onChange={(e) => setReliability(e.target.value as EvidenceReliability)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                <option value="high">High</option>
                <option value="moderate">Moderate</option>
                <option value="low">Low</option>
                <option value="unverified">Unverified</option>
              </select>
            </div>

            <div>
              <label htmlFor="ev-hypothesis" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Linked hypothesis
              </label>
              <select
                id="ev-hypothesis"
                disabled={relationship === 'neutral'}
                value={hypothesisId}
                onChange={(e) => setHypothesisId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 disabled:opacity-50"
              >
                <option value="">Select hypothesis</option>
                {hypotheses.map((hyp) => (
                  <option key={hyp.id} value={hyp.id}>
                    {hyp.id} — {hyp.statement.slice(0, 48)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ev-source" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Verifiable source / instrument reference
            </label>
            <input
              id="ev-source"
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="e.g., DOI, benchmark run ID, or laboratory instrument log"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#13151A] focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ev-claim" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Observed claim
            </label>
            <textarea
              id="ev-claim"
              rows={2}
              value={claim}
              onChange={(e) => setClaim(e.target.value)}
              placeholder="State the observed measurement or peer-reviewed finding"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#13151A] focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ev-limitation" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Measurement limitation
            </label>
            <input
              id="ev-limitation"
              type="text"
              value={limitation}
              onChange={(e) => setLimitation(e.target.value)}
              placeholder="Document sampling bounds, instrument noise, or test constraints"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#13151A] focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-xl transition-colors cursor-pointer"
            >
              Record Evidence
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
