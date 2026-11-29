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
    <div className="space-y-8">
      {/* Task Header */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono tabular-nums text-slate-700">{task.id}</span>
            <span aria-hidden="true">·</span>
            <span>{RESEARCH_DOMAIN_LABELS[task.metadata.domain]}</span>
            <span aria-hidden="true">·</span>
            <span>Status: {STATUS_LABELS[task.status]}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">Priority: {task.priority}</span>
            {task.metadata.cybersecurityAuthorizationRef && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-700">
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
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Move to {STATUS_LABELS[nextStatus]}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pt-5 space-y-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
            {task.title}
          </h1>
          <p className="text-base text-slate-700 leading-relaxed max-w-3xl">{task.question}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-1">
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
      <section aria-label="Epistemic separation summary" className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <EpistemicLabel epistemicClass="FACT" />
          <p className="mt-2 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {facts.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Evidence-backed facts</p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateSection('hypotheses')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-lg p-4 transition-colors cursor-pointer"
        >
          <EpistemicLabel epistemicClass="HYPOTHESIS" />
          <p className="mt-2 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {hypotheses.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Proposed explanations</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('experiments')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-lg p-4 transition-colors cursor-pointer"
        >
          <EpistemicLabel epistemicClass="EXPERIMENT" />
          <p className="mt-2 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {experiments.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {failedExperiments.length} failed tracked
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('verification')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-lg p-4 transition-colors cursor-pointer"
        >
          <EpistemicLabel epistemicClass="VERIFICATION" />
          <p className="mt-2 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {verifications.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {contradictingEvidence.length} contradicting evidence
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('verification')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-lg p-4 transition-colors cursor-pointer"
        >
          <EpistemicLabel epistemicClass="DISCOVERY" />
          <p className="mt-2 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {discoveries.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Accepted after audit</p>
        </button>
      </section>

      {/* Two-Column Epistemic Contrast: Established Facts vs Accepted Discoveries */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Established Facts</h2>
            <EpistemicLabel epistemicClass="FACT" />
          </div>
          {facts.length === 0 ? (
            <p className="pt-4 text-sm text-slate-500">
              No established baseline facts have been recorded for this research task yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 mt-2">
              {facts.map((fact) => (
                <li key={fact.id} className="py-3.5 space-y-1.5">
                  <p className="text-sm text-slate-900 leading-relaxed">{fact.statement}</p>
                  <p className="text-xs text-slate-500">Source: {fact.sourceReference}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Accepted Discoveries</h2>
            <EpistemicLabel epistemicClass="DISCOVERY" />
          </div>
          {discoveries.length === 0 ? (
            <div className="pt-4 space-y-3">
              <p className="text-sm text-slate-600 leading-relaxed">
                No hypotheses in this task have cleared reproducible verification yet. Unverified
                hypotheses remain strictly isolated from accepted discoveries.
              </p>
              <button
                type="button"
                onClick={() => onNavigateSection('verification')}
                className="px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors cursor-pointer"
              >
                Open Verification Engine
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 mt-2">
              {discoveries.map((disc) => (
                <li key={disc.id} className="py-3.5 space-y-1.5">
                  <p className="text-sm font-semibold text-slate-900">{disc.title}</p>
                  <p className="text-sm text-slate-700">{disc.statement}</p>
                  <p className="text-xs font-mono tabular-nums text-slate-500">
                    Verification {disc.verificationId} · Confidence {(disc.confidence * 100).toFixed(0)}% · Accepted by {disc.acceptedBy}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Server-Side AI Provider Research Assistant Boundary */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              AI-Assisted Scientific Reasoning
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Routed through the server-side AIProvider boundary. Outputs are labeled as unverified
              proposals until experimentally tested.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="ai-mode-select" className="sr-only">
              Analysis mode
            </label>
            <select
              id="ai-mode-select"
              value={selectedMode}
              onChange={(e) => setSelectedMode(e.target.value as ResearchAnalysisMode)}
              className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md text-slate-700"
            >
              <option value="propose_hypothesis">Propose falsifiable hypothesis</option>
              <option value="critique_evidence">Critique current evidence</option>
              <option value="design_experiment">Design reproducible experiment</option>
            </select>
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => onRunAIAnalysis(selectedMode)}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {aiLoading ? 'Analyzing...' : 'Run Analysis'}
            </button>
          </div>
        </div>

        {aiError && (
          <div role="alert" className="p-3.5 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-md">
            {aiError}
          </div>
        )}

        {aiResponse && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-amber-700">
                Unverified AI Output ({aiResponse.epistemicLabel})
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{aiResponse.provider} / {aiResponse.model}</span>
            </div>
            <p className="text-sm text-slate-800 leading-relaxed">{aiResponse.summary}</p>
            {aiResponse.proposedStatements.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-slate-700 mb-1.5">Proposed Statements</h3>
                <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                  {aiResponse.proposedStatements.map((stmt, index) => (
                    <li key={index}>{stmt}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs text-slate-600">
              <div>
                <span className="font-semibold text-slate-800">Falsification criteria: </span>
                {aiResponse.falsificationCriteria}
              </div>
              <div>
                <span className="font-semibold text-slate-800">Identified limitations: </span>
                {aiResponse.identifiedLimitations.join(' · ')}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
