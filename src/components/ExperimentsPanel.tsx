import { useState, type FormEvent } from 'react';
import { EpistemicLabel } from './EpistemicLabel';
import type { CreateExperimentInput } from '../features/experiments/experiment-service';
import type { Experiment, ExperimentStatus, Hypothesis } from '../types/domain';

interface ExperimentsPanelProps {
  taskId: string;
  hypotheses: Hypothesis[];
  experiments: Experiment[];
  onAddExperiment: (input: CreateExperimentInput) => void;
  onTransitionExperiment: (
    experimentId: string,
    nextStatus: ExperimentStatus,
    outcome?: { actualResult?: string; failureReason?: string; replicationCount?: number },
  ) => void;
}

const STATUS_STYLES: Record<ExperimentStatus, { label: string; color: string }> = {
  planned: { label: 'Planned', color: 'text-slate-600' },
  running: { label: 'Running', color: 'text-blue-700' },
  succeeded: { label: 'Succeeded', color: 'text-emerald-700' },
  failed: { label: 'Failed', color: 'text-rose-700' },
  aborted: { label: 'Aborted', color: 'text-amber-700' },
  invalidated: { label: 'Invalidated', color: 'text-slate-500' },
};

export function ExperimentsPanel({
  taskId,
  hypotheses,
  experiments,
  onAddExperiment,
  onTransitionExperiment,
}: ExperimentsPanelProps) {
  const [hypothesisId, setHypothesisId] = useState(hypotheses[0]?.id ?? '');
  const [objective, setObjective] = useState('');
  const [methodology, setMethodology] = useState('');
  const [expectedResult, setExpectedResult] = useState('');
  const [environment, setEnvironment] = useState('sandbox-linux-x64');
  const [codeRevision, setCodeRevision] = useState('rev-001');
  const [limitation, setLimitation] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      onAddExperiment({
        taskId,
        hypothesisId,
        objective,
        methodology,
        inputs: { mode: 'sandboxed' },
        expectedResult,
        reproducibility: {
          deterministic: true,
          seed: 42,
          environment,
          codeRevision,
          replicationCount: 0,
        },
        limitations: limitation.trim() ? [limitation.trim()] : [],
      });
      setObjective('');
      setMethodology('');
      setExpectedResult('');
      setLimitation('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid experiment specification.');
    }
  };

  return (
    <div className="space-y-8">
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Experiment Records</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tracks planned, succeeded, and failed tests along with deterministic reproducibility
              metadata. Failed runs remain permanently visible.
            </p>
          </div>
          <EpistemicLabel epistemicClass="EXPERIMENT" />
        </div>

        {experiments.length === 0 ? (
          <p className="pt-4 text-sm text-slate-500">
            No experiments logged for this research task yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 mt-2">
            {experiments.map((exp) => {
              const st = STATUS_STYLES[exp.status];
              return (
                <article key={exp.id} className="py-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono tabular-nums text-slate-700">{exp.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${st.color}`}>{st.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">Hypothesis: {exp.hypothesisId}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Replications: {exp.reproducibility.replicationCount} (
                        {exp.reproducibility.deterministic ? 'deterministic' : 'stochastic'})
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {exp.status === 'planned' && (
                        <button
                          type="button"
                          onClick={() => onTransitionExperiment(exp.id, 'running')}
                          className="px-3 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                        >
                          Start Run
                        </button>
                      )}
                      {exp.status === 'running' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onTransitionExperiment(exp.id, 'succeeded', {
                                actualResult: `Observed output matched expected criteria (${exp.expectedResult}).`,
                                replicationCount: Math.max(1, exp.reproducibility.replicationCount + 1),
                              })
                            }
                            className="px-3 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md cursor-pointer"
                          >
                            Record Succeeded
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onTransitionExperiment(exp.id, 'failed', {
                                actualResult: 'Measured output diverged outside expected bounds.',
                                failureReason:
                                  'Empirical run failed to satisfy pre-registered threshold.',
                              })
                            }
                            className="px-3 py-1 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md cursor-pointer"
                          >
                            Record Failed
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <p className="text-sm font-semibold text-slate-900">{exp.objective}</p>
                  <p className="text-sm text-slate-700">{exp.methodology}</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-600">
                    <div>
                      <span className="font-semibold text-slate-800">Expected result: </span>
                      {exp.expectedResult}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">Actual result: </span>
                      {exp.actualResult ?? 'Pending execution'}
                    </div>
                  </div>

                  {exp.failureReason && (
                    <div className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-md">
                      <span className="font-semibold">Failure reason: </span>
                      {exp.failureReason}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 font-mono">
                    <span>Env: {exp.reproducibility.environment}</span>
                    <span>Rev: {exp.reproducibility.codeRevision}</span>
                    {exp.reproducibility.seed !== undefined && (
                      <span>Seed: {exp.reproducibility.seed}</span>
                    )}
                    <span className="font-sans">
                      Limitations: {exp.limitations.join(' · ') || 'None specified'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <h3 className="text-base font-semibold text-slate-900 mb-4">Plan New Experiment</h3>
        <form onSubmit={handleCreate} className="space-y-4">
          {error && (
            <div role="alert" className="p-3 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-md">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="exp-hyp" className="block text-xs font-medium text-slate-700 mb-1">
                Target hypothesis
              </label>
              <select
                id="exp-hyp"
                value={hypothesisId}
                onChange={(e) => setHypothesisId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
              >
                <option value="">Select hypothesis</option>
                {hypotheses.map((hyp) => (
                  <option key={hyp.id} value={hyp.id}>
                    {hyp.id} — {hyp.statement.slice(0, 44)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exp-env" className="block text-xs font-medium text-slate-700 mb-1">
                Sandbox environment
              </label>
              <input
                id="exp-env"
                type="text"
                value={environment}
                onChange={(e) => setEnvironment(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="exp-rev" className="block text-xs font-medium text-slate-700 mb-1">
                Code revision
              </label>
              <input
                id="exp-rev"
                type="text"
                value={codeRevision}
                onChange={(e) => setCodeRevision(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md"
              />
            </div>
          </div>

          <div>
            <label htmlFor="exp-objective" className="block text-xs font-medium text-slate-700 mb-1">
              Objective
            </label>
            <input
              id="exp-objective"
              type="text"
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="State what this controlled experiment tests"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
            />
          </div>

          <div>
            <label htmlFor="exp-method" className="block text-xs font-medium text-slate-700 mb-1">
              Methodology
            </label>
            <textarea
              id="exp-method"
              rows={2}
              value={methodology}
              onChange={(e) => setMethodology(e.target.value)}
              placeholder="Document the exact repeatable test protocol"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="exp-expected" className="block text-xs font-medium text-slate-700 mb-1">
                Expected result
              </label>
              <input
                id="exp-expected"
                type="text"
                value={expectedResult}
                onChange={(e) => setExpectedResult(e.target.value)}
                placeholder="Pre-registered quantitative acceptance threshold"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="exp-limitation" className="block text-xs font-medium text-slate-700 mb-1">
                Known limitation
              </label>
              <input
                id="exp-limitation"
                type="text"
                value={limitation}
                onChange={(e) => setLimitation(e.target.value)}
                placeholder="Boundary condition of this experiment"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
            >
              Plan Experiment
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
