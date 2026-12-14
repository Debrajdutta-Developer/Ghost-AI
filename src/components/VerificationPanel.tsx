import { useState } from 'react';
import { EpistemicLabel } from './EpistemicLabel';
import type {
  DiscoveryClaim,
  Hypothesis,
  Verification,
  VerificationStatus,
} from '../types/domain';

interface VerificationPanelProps {
  hypotheses: Hypothesis[];
  verifications: Verification[];
  discoveries: DiscoveryClaim[];
  minReplicationsForDiscovery: number;
  onRunVerification: (hypothesisId: string, verifier: string) => void;
  onPromoteDiscovery: (params: {
    title: string;
    hypothesisId: string;
    verificationId: string;
    acceptedBy: string;
  }) => void;
}

const VERIFICATION_STATUS_STYLES: Record<VerificationStatus, { label: string; color: string }> = {
  pending: { label: 'Pending', color: 'text-slate-600 dark:text-slate-400' },
  verified: { label: 'Verified (Reproducible)', color: 'text-emerald-700 dark:text-emerald-400' },
  rejected: { label: 'Rejected', color: 'text-rose-700 dark:text-rose-400' },
  needs_replication: { label: 'Needs Replication', color: 'text-amber-700 dark:text-amber-400' },
  inconclusive: { label: 'Inconclusive', color: 'text-slate-700 dark:text-slate-300' },
};

export function VerificationPanel({
  hypotheses,
  verifications,
  discoveries,
  minReplicationsForDiscovery,
  onRunVerification,
  onPromoteDiscovery,
}: VerificationPanelProps) {
  const [selectedHypothesisId, setSelectedHypothesisId] = useState<string>(hypotheses[0]?.id ?? '');
  const [verifierName, setVerifierName] = useState('GHOST Verification Engine');
  const [discoveryTitle, setDiscoveryTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  const activeHypothesisId =
    hypotheses.some((h) => h.id === selectedHypothesisId)
      ? selectedHypothesisId
      : (hypotheses[0]?.id ?? '');

  const handleEvaluate = () => {
    setError(null);
    if (!activeHypothesisId) {
      setError('Select a hypothesis before running verification.');
      return;
    }
    try {
      onRunVerification(activeHypothesisId, verifierName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification check failed.');
    }
  };

  const handlePromote = (verification: Verification) => {
    setError(null);
    const targetHyp = hypotheses.find((h) => h.id === verification.targetId);
    const title =
      discoveryTitle.trim() ||
      (targetHyp ? `Verified: ${targetHyp.statement.slice(0, 72)}` : 'Verified Scientific Claim');
    try {
      onPromoteDiscovery({
        title,
        hypothesisId: verification.targetId,
        verificationId: verification.id,
        acceptedBy: verifierName,
      });
      setDiscoveryTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Discovery promotion blocked.');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200/80 dark:border-slate-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Verification Engine
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Audits evidence consistency, deterministic replications (minimum{' '}
              <span className="font-mono tabular-nums">{minReplicationsForDiscovery}</span>), and
              limitations before any discovery can be accepted.
            </p>
          </div>
          <EpistemicLabel epistemicClass="VERIFICATION" />
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 text-sm text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-xl"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="md:col-span-2">
            <label htmlFor="ver-hyp-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Target hypothesis to verify
            </label>
            <select
              id="ver-hyp-select"
              value={activeHypothesisId}
              onChange={(e) => setSelectedHypothesisId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            >
              {hypotheses.length === 0 ? (
                <option value="">No hypotheses available</option>
              ) : (
                hypotheses.map((hyp) => (
                  <option key={hyp.id} value={hyp.id}>
                    {hyp.id} ({hyp.status}) — {hyp.statement.slice(0, 64)}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label htmlFor="ver-actor" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Verifier
            </label>
            <input
              id="ver-actor"
              type="text"
              value={verifierName}
              onChange={(e) => setVerifierName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={!activeHypothesisId}
            onClick={handleEvaluate}
            className="min-h-[44px] px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
          >
            Run Verification Audit
          </button>
        </div>
      </section>

      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-200/80 dark:border-slate-800">
          Verification Results
        </h2>

        {verifications.length === 0 ? (
          <p className="pt-4 text-sm text-slate-500 dark:text-slate-400">
            No verification audits have been executed for this task yet. Run an audit above to
            evaluate reproducibility and evidence consistency.
          </p>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800 mt-2">
            {verifications.map((ver) => {
              const st = VERIFICATION_STATUS_STYLES[ver.status];
              const alreadyAccepted = discoveries.some((d) => d.verificationId === ver.id);
              const eligibleForDiscovery =
                ver.status === 'verified' &&
                ver.reproducible &&
                ver.replicationCount >= minReplicationsForDiscovery &&
                !alreadyAccepted;

              return (
                <article key={ver.id} className="py-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{ver.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${st.color}`}>{st.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">Target: {ver.targetId}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Replications: {ver.replicationCount}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Confidence: {(ver.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                    <span className="font-mono tabular-nums">Verifier: {ver.verifier}</span>
                  </div>

                  <p className="text-sm text-slate-900 dark:text-slate-100">{ver.resultSummary}</p>

                  <ul className="space-y-1.5 text-xs">
                    {ver.checks.map((check) => (
                      <li key={check.name} className="flex items-start gap-2">
                        <span
                          className={`font-mono font-semibold shrink-0 ${
                            check.passed
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {check.passed ? 'PASS' : 'FAIL'}
                        </span>
                        <span className="text-slate-700 dark:text-slate-300">
                          <strong className="font-medium text-slate-900 dark:text-slate-100">{check.name}:</strong>{' '}
                          {check.details}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    <strong className="font-medium text-slate-800 dark:text-slate-200">Limitations: </strong>
                    {ver.limitations.join(' · ')}
                  </p>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    {alreadyAccepted ? (
                      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        Promoted to Accepted Discovery.
                      </span>
                    ) : eligibleForDiscovery ? (
                      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                        <label htmlFor={`disc-title-${ver.id}`} className="sr-only">
                          Discovery title
                        </label>
                        <input
                          id={`disc-title-${ver.id}`}
                          type="text"
                          value={discoveryTitle}
                          onChange={(e) => setDiscoveryTitle(e.target.value)}
                          placeholder="Optional accepted discovery title"
                          className="flex-1 sm:w-72 min-h-[42px] px-3.5 py-2 text-xs bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => handlePromote(ver)}
                          className="min-h-[42px] px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Accept as Discovery
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Discovery gate locked: requires Verified status with reproducible
                        replications &ge; {minReplicationsForDiscovery}.
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
