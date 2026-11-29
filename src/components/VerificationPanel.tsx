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
  pending: { label: 'Pending', color: 'text-slate-600' },
  verified: { label: 'Verified (Reproducible)', color: 'text-emerald-700' },
  rejected: { label: 'Rejected', color: 'text-rose-700' },
  needs_replication: { label: 'Needs Replication', color: 'text-amber-700' },
  inconclusive: { label: 'Inconclusive', color: 'text-slate-700' },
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
    <div className="space-y-8">
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Verification Engine</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Audits evidence consistency, deterministic replications (minimum{' '}
              <span className="font-mono tabular-nums">{minReplicationsForDiscovery}</span>), and
              limitations before any discovery can be accepted.
            </p>
          </div>
          <EpistemicLabel epistemicClass="VERIFICATION" />
        </div>

        {error && (
          <div role="alert" className="p-3 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-md">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="md:col-span-2">
            <label htmlFor="ver-hyp-select" className="block text-xs font-medium text-slate-700 mb-1">
              Target hypothesis to verify
            </label>
            <select
              id="ver-hyp-select"
              value={activeHypothesisId}
              onChange={(e) => setSelectedHypothesisId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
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
            <label htmlFor="ver-actor" className="block text-xs font-medium text-slate-700 mb-1">
              Verifier
            </label>
            <input
              id="ver-actor"
              type="text"
              value={verifierName}
              onChange={(e) => setVerifierName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={!activeHypothesisId}
            onClick={handleEvaluate}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
          >
            Run Verification Audit
          </button>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <h3 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
          Verification Results
        </h3>

        {verifications.length === 0 ? (
          <p className="pt-4 text-sm text-slate-500">
            No verification audits have been executed for this task yet. Run an audit above to
            evaluate reproducibility and evidence consistency.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 mt-2">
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
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono tabular-nums text-slate-700">{ver.id}</span>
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

                  <p className="text-sm text-slate-900">{ver.resultSummary}</p>

                  <ul className="space-y-1.5 text-xs">
                    {ver.checks.map((check) => (
                      <li key={check.name} className="flex items-start gap-2">
                        <span
                          className={`font-mono font-semibold shrink-0 ${
                            check.passed ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {check.passed ? 'PASS' : 'FAIL'}
                        </span>
                        <span className="text-slate-700">
                          <strong className="font-medium text-slate-900">{check.name}:</strong>{' '}
                          {check.details}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <p className="text-xs text-slate-600">
                    <strong className="font-medium text-slate-800">Limitations: </strong>
                    {ver.limitations.join(' · ')}
                  </p>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    {alreadyAccepted ? (
                      <span className="text-xs font-medium text-emerald-700">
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
                          className="flex-1 sm:w-72 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
                        />
                        <button
                          type="button"
                          onClick={() => handlePromote(ver)}
                          className="px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Accept as Discovery
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">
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

      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">Accepted Discoveries</h3>
          <EpistemicLabel epistemicClass="DISCOVERY" />
        </div>
        {discoveries.length === 0 ? (
          <p className="pt-4 text-sm text-slate-500">
            No discoveries accepted yet. Only verified, reproducible claims enter this registry.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 mt-2">
            {discoveries.map((disc) => (
              <article key={disc.id} className="py-4 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                  <span className="text-emerald-700 font-semibold">{disc.id}</span>
                  <span aria-hidden="true">·</span>
                  <span>Verification: {disc.verificationId}</span>
                  <span aria-hidden="true">·</span>
                  <span>Confidence: {(disc.confidence * 100).toFixed(0)}%</span>
                </div>
                <p className="text-sm font-semibold text-slate-900">{disc.title}</p>
                <p className="text-sm text-slate-700">{disc.statement}</p>
                <p className="text-xs text-slate-500">
                  Limitations: {disc.limitations.join(' · ')}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
