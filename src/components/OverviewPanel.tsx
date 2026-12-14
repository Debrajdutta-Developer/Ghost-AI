import { useState } from 'react';
import { EpistemicLabel } from './EpistemicLabel';
import { getAllowedTaskTransitions } from '../features/research/task-service';
import {
  RESEARCH_DOMAIN_LABELS,
  type DiscoveryClaim,
  type Evidence,
  type Experiment,
  type FactStatement,
  type Hypothesis,
  type ResearchTask,
  type TaskStatus,
  type Verification,
} from '../types/domain';
import type { AIResearchResponse, ResearchAnalysisMode } from '../lib/ai/provider';
import type { WorkspaceSection } from '../app/useResearchWorkspace';

interface OverviewPanelProps {
  task: ResearchTask;
  facts: FactStatement[];
  hypotheses: Hypothesis[];
  evidence: Evidence[];
  experiments: Experiment[];
  verifications: Verification[];
  discoveries: DiscoveryClaim[];
  onTransitionTask: (taskId: string, nextStatus: TaskStatus) => void;
  onNavigateSection: (section: WorkspaceSection) => void;
  aiLoading: boolean;
  aiError: string | null;
  aiResponse: AIResearchResponse | null;
  onRunAIAnalysis: (mode: ResearchAnalysisMode) => void;
}

const STATUS_LABELS: Record<TaskStatus, string> = {
  proposed: 'Proposed',
  active: 'Active',
  under_verification: 'Under Verification',
  completed: 'Completed',
  blocked: 'Blocked',
  archived: 'Archived',
};

export function OverviewPanel({
  task,
  facts,
  hypotheses,
  evidence,
  experiments,
  verifications,
  discoveries,
  onTransitionTask,
  onNavigateSection,
  aiLoading,
  aiError,
  aiResponse,
  onRunAIAnalysis,
}: OverviewPanelProps) {
  const [selectedMode, setSelectedMode] = useState<ResearchAnalysisMode>('propose_hypothesis');
  const allowedTransitions = getAllowedTaskTransitions(task.status);
  const failedExperiments = experiments.filter((e) => e.status === 'failed' || e.status === 'aborted');
  const contradictingEvidence = evidence.filter((e) => e.relationship === 'contradicting');

  return (
    <div className="space-y-6">
      {/* Task Header */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{task.id}</span>
            <span aria-hidden="true">·</span>
            <span>{RESEARCH_DOMAIN_LABELS[task.metadata.domain]}</span>
            <span aria-hidden="true">·</span>
            <span>Status: {STATUS_LABELS[task.status]}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">Priority: {task.priority}</span>
            {task.metadata.cybersecurityAuthorizationRef && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  Auth: {task.metadata.cybersecurityAuthorizationRef}
                </span>
              </>
            )}
          </div>

          {allowedTransitions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {allowedTransitions.map((nextStatus) => (
                <button
                  key={nextStatus}
                  type="button"
                  onClick={() => onTransitionTask(task.id, nextStatus)}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#232834] hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Move to {STATUS_LABELS[nextStatus]}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pt-5 space-y-3">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
            {task.title}
          </h1>
          <p className="text-[15px] text-slate-700 dark:text-slate-300 leading-relaxed max-w-3xl">
            {task.question}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-1">
            <span>Lead: {task.metadata.createdBy}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Created {new Date(task.createdAt).toLocaleDateString('en-US', { dateStyle: 'medium' })}
            </span>
            {task.metadata.limitations.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>Scope limitation: {task.metadata.limitations[0]}</span>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Epistemic Separation Ledger */}
      <section aria-label="Epistemic separation summary" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-4">
          <EpistemicLabel epistemicClass="FACT" />
          <p className="mt-2 text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {facts.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Evidence-backed facts</p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateSection('hypotheses')}
          className="text-left rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 p-4 transition-colors cursor-pointer"
        >
          <EpistemicLabel epistemicClass="HYPOTHESIS" />
          <p className="mt-2 text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {hypotheses.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Proposed explanations</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('experiments')}
          className="text-left rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 p-4 transition-colors cursor-pointer"
        >
          <EpistemicLabel epistemicClass="EXPERIMENT" />
          <p className="mt-2 text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {experiments.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {failedExperiments.length} failed tracked
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('verification')}
          className="text-left rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 p-4 transition-colors cursor-pointer"
        >
          <EpistemicLabel epistemicClass="VERIFICATION" />
          <p className="mt-2 text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {verifications.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {contradictingEvidence.length} contradicting evidence
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('discoveries')}
          className="col-span-2 sm:col-span-1 text-left rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 p-4 transition-colors cursor-pointer"
        >
          <EpistemicLabel epistemicClass="DISCOVERY" />
          <p className="mt-2 text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {discoveries.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Accepted after audit</p>
        </button>
      </section>

      {/* Two-Column Epistemic Contrast */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Established Facts</h2>
            <EpistemicLabel epistemicClass="FACT" />
          </div>
          {facts.length === 0 ? (
            <p className="pt-4 text-sm text-slate-500 dark:text-slate-400">
              No established baseline facts have been recorded for this research task yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200/80 dark:divide-slate-800 mt-2">
              {facts.map((fact) => (
                <li key={fact.id} className="py-3.5 space-y-1.5">
                  <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">{fact.statement}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Source: {fact.sourceReference}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Accepted Discoveries</h2>
            <EpistemicLabel epistemicClass="DISCOVERY" />
          </div>
          {discoveries.length === 0 ? (
            <div className="pt-4 space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                No hypotheses in this task have cleared reproducible verification yet. Unverified
                hypotheses remain strictly isolated from accepted discoveries.
              </p>
              <button
                type="button"
                onClick={() => onNavigateSection('verification')}
                className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 rounded-xl transition-colors cursor-pointer"
              >
                Open Verification Engine
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200/80 dark:divide-slate-800 mt-2">
              {discoveries.map((disc) => (
                <li key={disc.id} className="py-3.5 space-y-1.5">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{disc.title}</p>
                  <p className="text-sm text-slate-700 dark:text-slate-300">{disc.statement}</p>
                  <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Verification {disc.verificationId} · Confidence {(disc.confidence * 100).toFixed(0)}% · Accepted by {disc.acceptedBy}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Server-Side AI Provider Research Assistant Boundary */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              AI-Assisted Scientific Reasoning
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Routed through the server-side AIProvider boundary. Outputs are labeled as unverified
              proposals until experimentally tested.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <label htmlFor="ai-mode-select" className="sr-only">
              Analysis mode
            </label>
            <select
              id="ai-mode-select"
              value={selectedMode}
              onChange={(e) => setSelectedMode(e.target.value as ResearchAnalysisMode)}
              className="flex-1 sm:flex-none min-h-[42px] px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200"
            >
              <option value="propose_hypothesis">Propose falsifiable hypothesis</option>
              <option value="critique_evidence">Critique current evidence</option>
              <option value="design_experiment">Design reproducible experiment</option>
            </select>
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => onRunAIAnalysis(selectedMode)}
              className="min-h-[42px] px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {aiLoading ? 'Analyzing...' : 'Run Analysis'}
            </button>
          </div>
        </div>

        {aiError && (
          <div
            role="alert"
            className="p-3.5 text-sm text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-xl"
          >
            {aiError}
          </div>
        )}

        {aiResponse && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                Unverified AI Output ({aiResponse.epistemicLabel})
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                {aiResponse.provider} / {aiResponse.model}
              </span>
            </div>
            <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{aiResponse.summary}</p>
            {aiResponse.proposedStatements.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Proposed Statements
                </h3>
                <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                  {aiResponse.proposedStatements.map((stmt, index) => (
                    <li key={index}>{stmt}</li>
                  ))}
                </ul>
              </div>
            )}
            {(aiResponse.searchDiscovery || aiResponse.sourceEvidence?.searchDiscovery) && (() => {
              const discovery = aiResponse.searchDiscovery ?? aiResponse.sourceEvidence?.searchDiscovery;
              if (!discovery || discovery.status === 'not_requested') return null;
              const sources = aiResponse.sourceEvidence?.sources ?? [];
              return (
                <section aria-label="Research sources" className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Web discovery & source provenance</h3>
                    <span className="text-[11px] rounded-full px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {discovery.status === 'completed' ? 'Discovery completed' : 'Search unavailable'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {discovery.results.length} discovery results · {discovery.autoSelectedCount} allowlisted sources selected · {sources.length} snapshots retrieved
                  </p>
                  {sources.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">Retrieved source snapshots</h4>
                      {sources.map((source) => (
                        <div key={source.id} className="rounded-lg bg-slate-50 dark:bg-[#13151A] p-3 space-y-1">
                          <a href={source.locator} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-blue-700 dark:text-blue-300 hover:underline break-words">
                            {source.title}
                          </a>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 break-all">
                            {source.publisher || source.id} · SHA-256 {source.contentSha256.slice(0, 16)}…
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  {discovery.results.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">Search results (discovery leads, not verified evidence)</h4>
                      {discovery.results.map((item, index) => {
                        let safeUrl: string | null = null;
                        try {
                          const parsed = new URL(item.url);
                          if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) safeUrl = parsed.toString();
                        } catch { /* Ignore malformed external result URLs. */ }
                        return (
                          <div key={safeUrl ?? index} className="border-t border-slate-100 dark:border-slate-800 pt-2">
                            {safeUrl ? (
                              <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-blue-700 dark:text-blue-300 hover:underline break-words">{item.title}</a>
                            ) : (
                              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{item.title}</p>
                            )}
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{item.description}</p>
                            {item.publishedAt && <p className="text-[11px] text-slate-500 dark:text-slate-500 mt-1">{item.publishedAt}</p>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {aiResponse.sourceEvidence?.citationIntegrity && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Citation integrity: {aiResponse.sourceEvidence.citationIntegrity.status}
                    </p>
                  )}
                  {discovery.limitations.map((limitation, index) => (
                    <p key={index} className="text-[11px] text-slate-500 dark:text-slate-400">{limitation}</p>
                  ))}
                </section>
              );
            })()}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
              <div>
                <span className="font-semibold text-slate-800 dark:text-slate-200">Falsification criteria: </span>
                {aiResponse.falsificationCriteria}
              </div>
              <div>
                <span className="font-semibold text-slate-800 dark:text-slate-200">Identified limitations: </span>
                {aiResponse.identifiedLimitations.join(' · ')}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
