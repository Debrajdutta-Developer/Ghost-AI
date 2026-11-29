/**
 * Application state hook coordinating domain services and the AIProvider boundary.
 */

import { useCallback, useMemo, useState } from 'react';
import { createInitialWorkspaceData, type ResearchWorkspaceData } from '../features/research/seed-data';
import {
  createResearchTask,
  transitionResearchTask,
  type CreateResearchTaskInput,
} from '../features/research/task-service';
import {
  createHypothesis,
  linkEvidenceToHypothesis,
  transitionHypothesis,
  type CreateHypothesisInput,
} from '../features/hypotheses/hypothesis-service';
import { createEvidence, type CreateEvidenceInput } from '../features/evidence/evidence-service';
import {
  createExperiment,
  transitionExperiment,
  type CreateExperimentInput,
} from '../features/experiments/experiment-service';
import {
  acceptDiscoveryFromVerification,
  evaluateHypothesisVerification,
} from '../features/verification/verification-service';
import { loadClientConfig } from '../lib/config/client-config';
import { HttpAIProvider } from '../lib/ai/http-provider';
import type {
  AIProvider,
  AIResearchResponse,
  ResearchAnalysisMode,
} from '../lib/ai/provider';
import type {
  ExperimentStatus,
  HypothesisStatus,
  ResearchDomain,
  TaskStatus,
} from '../types/domain';

export type WorkspaceSection =
  | 'overview'
  | 'hypotheses'
  | 'evidence'
  | 'experiments'
  | 'verification';

export function useResearchWorkspace(providerOverride?: AIProvider) {
  const clientConfig = useMemo(() => loadClientConfig(), []);
  const aiProvider = useMemo<AIProvider>(
    () => providerOverride ?? new HttpAIProvider(clientConfig.apiBaseUrl),
    [clientConfig.apiBaseUrl, providerOverride],
  );

  const [data, setData] = useState<ResearchWorkspaceData>(() => createInitialWorkspaceData());
  const [selectedTaskId, setSelectedTaskId] = useState<string>('task-algo-001');
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('overview');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [domainFilter, setDomainFilter] = useState<ResearchDomain | 'all'>('all');

  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResponse, setAiResponse] = useState<AIResearchResponse | null>(null);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.tasks.filter((task) => {
      if (domainFilter !== 'all' && task.metadata.domain !== domainFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        task.title.toLowerCase().includes(q) ||
        task.question.toLowerCase().includes(q) ||
        task.id.toLowerCase().includes(q)
      );
    });
  }, [data.tasks, domainFilter, searchQuery]);

  const selectedTask = useMemo(
    () => data.tasks.find((task) => task.id === selectedTaskId) ?? data.tasks[0] ?? null,
    [data.tasks, selectedTaskId],
  );

  const taskFacts = useMemo(
    () => (selectedTask ? data.facts.filter((f) => f.taskId === selectedTask.id) : []),
    [data.facts, selectedTask],
  );

  const taskHypotheses = useMemo(
    () => (selectedTask ? data.hypotheses.filter((h) => h.taskId === selectedTask.id) : []),
    [data.hypotheses, selectedTask],
  );

  const taskEvidence = useMemo(
    () => (selectedTask ? data.evidence.filter((e) => e.taskId === selectedTask.id) : []),
    [data.evidence, selectedTask],
  );

  const taskExperiments = useMemo(
    () => (selectedTask ? data.experiments.filter((exp) => exp.taskId === selectedTask.id) : []),
    [data.experiments, selectedTask],
  );

  const taskVerifications = useMemo(
    () => (selectedTask ? data.verifications.filter((v) => v.taskId === selectedTask.id) : []),
    [data.verifications, selectedTask],
  );

  const taskDiscoveries = useMemo(
    () => (selectedTask ? data.discoveries.filter((d) => d.taskId === selectedTask.id) : []),
    [data.discoveries, selectedTask],
  );

  const selectTask = useCallback((taskId: string) => {
    setSelectedTaskId(taskId);
    setAiResponse(null);
    setAiError(null);
  }, []);

  const addTask = useCallback((input: CreateResearchTaskInput) => {
    const created = createResearchTask(input);
    setData((prev) => ({
      ...prev,
      tasks: [created, ...prev.tasks],
    }));
    setSelectedTaskId(created.id);
    setActiveSection('overview');
    setAiResponse(null);
    setAiError(null);
    return created;
  }, []);

  const updateTaskStatus = useCallback((taskId: string, nextStatus: TaskStatus) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === taskId ? transitionResearchTask(task, nextStatus) : task,
      ),
    }));
  }, []);

  const addHypothesis = useCallback((input: CreateHypothesisInput) => {
    const created = createHypothesis(input);
    setData((prev) => ({
      ...prev,
      hypotheses: [created, ...prev.hypotheses],
    }));
    return created;
  }, []);

  const updateHypothesisStatus = useCallback(
    (hypothesisId: string, nextStatus: HypothesisStatus, verificationId?: string) => {
      setData((prev) => ({
        ...prev,
        hypotheses: prev.hypotheses.map((hyp) =>
          hyp.id === hypothesisId
            ? transitionHypothesis(hyp, nextStatus, { verificationId })
            : hyp,
        ),
      }));
    },
    [],
  );

  const addEvidence = useCallback((input: CreateEvidenceInput) => {
    const created = createEvidence(input);
    setData((prev) => ({
      ...prev,
      evidence: [created, ...prev.evidence],
      hypotheses: created.hypothesisId
        ? prev.hypotheses.map((hyp) =>
            hyp.id === created.hypothesisId
              ? linkEvidenceToHypothesis(hyp, created.id, created.relationship)
              : hyp,
          )
        : prev.hypotheses,
    }));
    return created;
  }, []);

  const addExperiment = useCallback((input: CreateExperimentInput) => {
    const created = createExperiment(input);
    setData((prev) => ({
      ...prev,
      experiments: [created, ...prev.experiments],
    }));
    return created;
  }, []);

  const updateExperimentStatus = useCallback(
    (
      experimentId: string,
      nextStatus: ExperimentStatus,
      outcome?: { actualResult?: string; failureReason?: string; replicationCount?: number },
    ) => {
      setData((prev) => ({
        ...prev,
        experiments: prev.experiments.map((exp) =>
          exp.id === experimentId ? transitionExperiment(exp, nextStatus, outcome) : exp,
        ),
      }));
    },
    [],
  );

  const runVerification = useCallback(
    (hypothesisId: string, verifier: string) => {
      if (!selectedTask) {
        throw new Error('No research task selected.');
      }
      const hypothesis = data.hypotheses.find((h) => h.id === hypothesisId);
      if (!hypothesis) {
        throw new Error('Hypothesis not found.');
      }

      const verification = evaluateHypothesisVerification({
        task: selectedTask,
        hypothesis,
        evidenceList: data.evidence,
        experiments: data.experiments,
        verifier,
        minReplications: clientConfig.minReplicationsForDiscovery,
      });

      setData((prev) => ({
        ...prev,
        verifications: [verification, ...prev.verifications],
      }));
      return verification;
    },
    [clientConfig.minReplicationsForDiscovery, data.evidence, data.experiments, data.hypotheses, selectedTask],
  );

  const promoteDiscovery = useCallback(
    (params: {
      title: string;
      hypothesisId: string;
      verificationId: string;
      acceptedBy: string;
    }) => {
      const targetHyp = data.hypotheses.find((h) => h.id === params.hypothesisId);
      const targetVer = data.verifications.find((v) => v.id === params.verificationId);
      if (!targetHyp || !targetVer) {
        throw new Error('Hypothesis or Verification record not found.');
      }

      let corroboratedHyp = targetHyp;
      if (targetHyp.status === 'under_test') {
        corroboratedHyp = transitionHypothesis(targetHyp, 'corroborated', {
          verificationId: targetVer.id,
        });
      }

      const discovery = acceptDiscoveryFromVerification({
        title: params.title,
        hypothesis: corroboratedHyp,
        verification: targetVer,
        acceptedBy: params.acceptedBy,
        minReplications: clientConfig.minReplicationsForDiscovery,
      });

      setData((prev) => ({
        ...prev,
        hypotheses: prev.hypotheses.map((h) => (h.id === corroboratedHyp.id ? corroboratedHyp : h)),
        discoveries: [discovery, ...prev.discoveries],
      }));
      return discovery;
    },
    [clientConfig.minReplicationsForDiscovery, data.hypotheses, data.verifications],
  );

  const runAIAnalysis = useCallback(
    async (mode: ResearchAnalysisMode) => {
      if (!selectedTask) {
        return;
      }
      setAiLoading(true);
      setAiError(null);
      try {
        const contextSummary = [
          `Facts: ${taskFacts.length}`,
          `Hypotheses: ${taskHypotheses.map((h) => `${h.status}: ${h.statement}`).join(' | ') || 'None'}`,
          `Evidence records: ${taskEvidence.length} (${taskEvidence.filter((e) => e.relationship === 'contradicting').length} contradicting)`,
          `Experiments: ${taskExperiments.length} (${taskExperiments.filter((e) => e.status === 'failed').length} failed)`,
        ].join('\n');

        const result = await aiProvider.analyzeResearch({
          taskQuestion: selectedTask.question,
          domain: selectedTask.metadata.domain,
          mode,
          contextSummary,
        });
        setAiResponse(result);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Unable to complete AI analysis.');
      } finally {
        setAiLoading(false);
      }
    },
    [aiProvider, selectedTask, taskEvidence, taskExperiments, taskFacts.length, taskHypotheses],
  );

  return {
    appName: clientConfig.appName,
    minReplicationsForDiscovery: clientConfig.minReplicationsForDiscovery,
    tasks: filteredTasks,
    totalTaskCount: data.tasks.length,
    selectedTask,
    activeSection,
    setActiveSection,
    searchQuery,
    setSearchQuery,
    domainFilter,
    setDomainFilter,
    selectTask,
    taskFacts,
    taskHypotheses,
    taskEvidence,
    taskExperiments,
    taskVerifications,
    taskDiscoveries,
    addTask,
    updateTaskStatus,
    addHypothesis,
    updateHypothesisStatus,
    addEvidence,
    addExperiment,
    updateExperimentStatus,
    runVerification,
    promoteDiscovery,
    aiLoading,
    aiError,
    aiResponse,
    runAIAnalysis,
  };
}
