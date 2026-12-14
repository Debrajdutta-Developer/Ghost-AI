import type { DiscoveryClaim, ResearchTask } from '../types/domain';
import { EpistemicLabel } from './EpistemicLabel';

interface DiscoveriesPanelProps {
  discoveries: DiscoveryClaim[];
  tasks: ResearchTask[];
  onOpenVerification: () => void;
  onSelectTask: (taskId: string) => void;
}

export function DiscoveriesPanel({
  discoveries,
  tasks,
  onOpenVerification,
  onSelectTask,
}: DiscoveriesPanelProps) {
  const taskTitleById = new Map(tasks.map((t) => [t.id, t.title]));

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Accepted Discoveries
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Only claims that have passed reproducible verification and corroboration appear here.
            </p>
          </div>
          <EpistemicLabel epistemicClass="DISCOVERY" />
        </div>

        {discoveries.length === 0 ? (
          <div className="py-10 text-center max-w-md mx-auto space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              No hypotheses have been promoted to Accepted Discoveries yet. Run a verification
              audit on a corroborated hypothesis with sufficient deterministic replications to
              unlock promotion.
            </p>
            <button
              type="button"
              onClick={onOpenVerification}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 transition-colors cursor-pointer"
            >
              Open Verification Engine
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800 mt-2">
            {discoveries.map((disc) => (
              <article key={disc.id} className="py-5 space-y-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                    {disc.id}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Verification {disc.verificationId}</span>
                  <span aria-hidden="true">·</span>
                  <span>Confidence {(disc.confidence * 100).toFixed(0)}%</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-sans">Accepted by {disc.acceptedBy}</span>
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  {disc.title}
                </h2>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {disc.statement}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>Limitations: {disc.limitations.join(' · ')}</span>
                  {taskTitleById.has(disc.taskId) && (
                    <button
                      type="button"
                      onClick={() => onSelectTask(disc.taskId)}
                      className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                    >
                      View task: {taskTitleById.get(disc.taskId)}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
