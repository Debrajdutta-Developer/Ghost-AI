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
  planned: { label: 'Planned', color: 'text-slate-600 dark:text-slate-400' },
  running: { label: 'Running', color: 'text-blue-700 dark:text-blue-400' },
  succeeded: { label: 'Succeeded', color: 'text-emerald-700 dark:text-emerald-400' },
  failed: { label: 'Failed', color: 'text-rose-700 dark:text-rose-400' },
  aborted: { label: 'Aborted', color: 'text-amber-700 dark:text-amber-400' },
  invalidated: { label: 'Invalidated', color: 'text-slate-500 dark:text-slate-400' },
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
    <div className="space-y-6">
      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200/80 dark:border-slate-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Experiment Records
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tracks planned, succeeded, and failed tests along with deterministic reproducibility
              metadata. Failed runs remain permanently visible.
            </p>
          </div>
          <EpistemicLabel epistemicClass="EXPERIMENT" />
        </div>

        {experiments.length === 0 ? (
          <p className="pt-4 text-sm text-slate-500 dark:text-slate-400">
            No experiments logged for this research task yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800 mt-2">
            {experiments.map((exp) => {
              const st = STATUS_STYLES[exp.status];
              return (
                <article key={exp.id} className="py-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{exp.id}</span>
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

                    <div className="flex flex-wrap items-center gap-2">
                      {exp.status === 'planned' && (
                        <button
                          type="button"
                          onClick={() => onTransitionExperiment(exp.id, 'running')}
                          className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 rounded-xl cursor-pointer"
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
                            className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 rounded-xl cursor-pointer"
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
                            className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/60 rounded-xl cursor-pointer"
                          >
                            Record Failed
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{exp.objective}</p>
                  <p className="text-sm text-slate-700 dark:text-slate-300">{exp.methodology}</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-400">
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">Expected result: </span>
                      {exp.expectedResult}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">Actual result: </span>
                      {exp.actualResult ?? 'Pending execution'}
                    </div>
                  </div>

                  {exp.failureReason && (
                    <div className="p-3.5 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-xl">
                      <span className="font-semibold">Failure reason: </span>
                      {exp.failureReason}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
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

      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
          Plan New Experiment
        </h2>
        <form onSubmit={handleCreate} className="space-y-4">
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
              <label htmlFor="exp-hyp" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Target hypothesis
              </label>
              <select
                id="exp-hyp"
                value={hypothesisId}
                onChange={(e) => setHypothesisId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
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
              <label htmlFor="exp-env" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Sandbox environment
              </label>
              <input
                id="exp-env"
                type="text"
                value={environment}
                onChange={(e) => setEnvironment(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="exp-rev" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Code revision
              </label>
              <input
                id="exp-rev"
                type="text"
                value={codeRevision}
                onChange={(e) => setCodeRevision(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="exp-objective" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Objective
            </label>
            <input
              id="exp-objective"
              type="text"
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="State what this controlled experiment tests"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#13151A] focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="exp-method" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Methodology
            </label>
            <textarea
              id="exp-method"
              rows={2}
              value={methodology}
              onChange={(e) => setMethodology(e.target.value)}
              placeholder="Document the exact repeatable test protocol"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#13151A] focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="exp-expected" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Expected result
              </label>
              <input
                id="exp-expected"
                type="text"
                value={expectedResult}
                onChange={(e) => setExpectedResult(e.target.value)}
                placeholder="Pre-registered quantitative acceptance threshold"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>
            <div>
              <label htmlFor="exp-limitation" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Known limitation
              </label>
              <input
                id="exp-limitation"
                type="text"
                value={limitation}
                onChange={(e) => setLimitation(e.target.value)}
                placeholder="Boundary condition of this experiment"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-xl transition-colors cursor-pointer"
            >
              Plan Experiment
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
