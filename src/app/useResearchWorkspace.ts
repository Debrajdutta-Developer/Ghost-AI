/**
 * Application state hook coordinating domain services, conversational chat,
 * and the server-side AIProvider boundary.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import {
  deriveConversationTitle,
  formatAIResponseAsMarkdown,
  loadStoredConversations,
  saveStoredConversations,
  type ChatMessage,
  type Conversation,
} from '../features/chat/chat-service';
import { loadClientConfig } from '../lib/config/client-config';
import { HttpAIProvider } from '../lib/ai/http-provider';
import { notifications } from '../lib/notifications/notification-manager';
import { addCloudMessage, createCloudConversation, deleteCloudConversation, listCloudConversations } from '../features/chat/cloud-conversation-service';
import type {
  AIAttachment,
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
  | 'chat'
  | 'images'
  | 'library'
  | 'customize'
  | 'projects'
  | 'remote'
  | 'explore'
  | 'scheduled'
  | 'plugins'
  | 'research'
  | 'hypotheses'
  | 'experiments'
  | 'evidence'
  | 'discoveries'
  | 'verification'
  | 'settings';

const WORKSPACE_STORAGE_KEY = 'ghost-ai-workspace-v1';

function workspaceStorageKey(userScope?: string): string {
  return userScope ? `${WORKSPACE_STORAGE_KEY}:${encodeURIComponent(userScope)}` : WORKSPACE_STORAGE_KEY;
}

function loadStoredWorkspaceData(storage?: Storage, userScope?: string): ResearchWorkspaceData {
  if (!storage) {
    return createInitialWorkspaceData();
  }
  try {
    const raw = storage.getItem(workspaceStorageKey(userScope));
    if (!raw) {
      return createInitialWorkspaceData();
    }
    const parsed = JSON.parse(raw) as Partial<ResearchWorkspaceData>;
    if (
      parsed &&
      Array.isArray(parsed.tasks) &&
      Array.isArray(parsed.facts) &&
      Array.isArray(parsed.hypotheses) &&
      Array.isArray(parsed.evidence) &&
      Array.isArray(parsed.experiments) &&
      Array.isArray(parsed.verifications) &&
      Array.isArray(parsed.discoveries)
    ) {
      return parsed as ResearchWorkspaceData;
    }
  } catch {
    // Fall back to deterministic seed workspace if storage is unavailable or corrupted.
  }
  return createInitialWorkspaceData();
}

function saveStoredWorkspaceData(data: ResearchWorkspaceData, storage?: Storage, userScope?: string): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(workspaceStorageKey(userScope), JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

function extractPartialJsonStringField(source: string, field: string): string {
  const marker = `"${field}"`;
  const markerIndex = source.indexOf(marker);
  if (markerIndex < 0) return '';
  let cursor = markerIndex + marker.length;
  while (cursor < source.length && /\s/.test(source[cursor])) cursor += 1;
  if (source[cursor] !== ':') return '';
  cursor += 1;
  while (cursor < source.length && /\s/.test(source[cursor])) cursor += 1;
  if (source[cursor] !== '"') return '';
  cursor += 1;
  let encoded = '';
  while (cursor < source.length) {
    const char = source[cursor];
    if (char === '"') break;
    if (char === '\\') {
      const next = source[cursor + 1];
      if (next === undefined) break;
      if (next === 'u') {
        const unicode = source.slice(cursor, cursor + 6);
        if (!/^\\u[0-9a-fA-F]{4}$/.test(unicode)) break;
        encoded += unicode;
        cursor += 6;
        continue;
      }
      if (!/["\\/bfnrt]/.test(next)) break;
      encoded += char + next;
      cursor += 2;
      continue;
    }
    encoded += char;
    cursor += 1;
  }
  try { return JSON.parse(`"${encoded}"`) as string; } catch { return ''; }
}

function createLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function useResearchWorkspace(providerOverride?: AIProvider, userScope?: string) {
  const clientConfig = useMemo(() => loadClientConfig(), []);
  const aiProvider = useMemo<AIProvider>(
    () => providerOverride ?? new HttpAIProvider(clientConfig.apiBaseUrl),
    [clientConfig.apiBaseUrl, providerOverride],
  );

  // Research domain workspace state
  const [data, setData] = useState<ResearchWorkspaceData>(() =>
    loadStoredWorkspaceData(typeof window !== 'undefined' ? window.localStorage : undefined, userScope),
  );
  const [selectedTaskId, setSelectedTaskId] = useState<string>('task-algo-001');
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('chat');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [domainFilter, setDomainFilter] = useState<ResearchDomain | 'all'>('all');

  // Task-level AI analysis panel state (used inside Research overview)
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResponse, setAiResponse] = useState<AIResearchResponse | null>(null);

  // Conversational chat state
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    userScope ? [] : loadStoredConversations(typeof window !== 'undefined' ? window.localStorage : undefined),
  );
  const cloudReadyRef = useRef(!userScope);
  // Once this workspace has ever been authenticated, never write its cloud history
  // into the shared, unscoped localStorage key during sign-out or account switches.
  const hasAuthenticatedScopeRef = useRef(Boolean(userScope));
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [chatDraft, setChatDraft] = useState<string>('');
  const [chatMode, setChatMode] = useState<ResearchAnalysisMode>('propose_hypothesis');
  const [chatDomain, setChatDomain] = useState<ResearchDomain>('computer_science_algorithms');
  const [chatGenerating, setChatGenerating] = useState<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      saveStoredWorkspaceData(data, window.localStorage, userScope);
    }
  }, [data, userScope]);

  useEffect(() => {
    if (!userScope && !hasAuthenticatedScopeRef.current && typeof window !== 'undefined') {
      saveStoredConversations(conversations, window.localStorage);
    }
  }, [conversations, userScope]);

  // Authenticated histories are loaded only from the owner-scoped Neon API.
  // Existing localStorage histories are deliberately not imported or overwritten.
  useEffect(() => {
    if (!userScope) {
      cloudReadyRef.current = true;
      if (hasAuthenticatedScopeRef.current) {
        // Clear prior account state without copying it into shared localStorage.
        setConversations([]);
        setActiveConversationId(null);
      }
      return;
    }
    hasAuthenticatedScopeRef.current = true;
    let active = true;
    cloudReadyRef.current = false;
    setConversations([]);
    setActiveConversationId(null);
    void listCloudConversations()
      .then((items) => { if (active) setConversations(items); })
      .catch(() => { /* Keep cloud history empty; never fall back to another local history. */ })
      .finally(() => { if (active) cloudReadyRef.current = true; });
    return () => { active = false; };
  }, [userScope]);

  const activeConversation = useMemo(
    () =>
      activeConversationId
        ? (conversations.find((c) => c.id === activeConversationId) ?? null)
        : null,
    [activeConversationId, conversations],
  );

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
    setActiveSection('research');
    setAiResponse(null);
    setAiError(null);
    notifications.saved('Research task');
    return created;
  }, []);

  const updateTaskStatus = useCallback((taskId: string, nextStatus: TaskStatus) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === taskId ? transitionResearchTask(task, nextStatus) : task,
      ),
    }));
    notifications.saved('Research status');
  }, []);

  const addHypothesis = useCallback((input: CreateHypothesisInput) => {
    const created = createHypothesis(input);
    setData((prev) => ({
      ...prev,
      hypotheses: [created, ...prev.hypotheses],
    }));
    notifications.saved('Hypothesis');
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
      notifications.saved('Hypothesis status');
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
    notifications.saved('Evidence record');
    return created;
  }, []);

  const addExperiment = useCallback((input: CreateExperimentInput) => {
    const created = createExperiment(input);
    setData((prev) => ({
      ...prev,
      experiments: [created, ...prev.experiments],
    }));
    notifications.saved('Experiment');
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
      notifications.saved('Experiment status');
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
      notifications.saved('Verification record');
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
      notifications.saved('Discovery');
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
        notifications.saved('Analysis synced');
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Unable to complete AI analysis.');
      } finally {
        setAiLoading(false);
      }
    },
    [aiProvider, selectedTask, taskEvidence, taskExperiments, taskFacts.length, taskHypotheses],
  );

  const stopChatGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setChatGenerating(false);
  }, []);

  const startNewChat = useCallback(() => {
    stopChatGeneration();
    setActiveConversationId(null);
    setActiveSection('chat');
  }, [stopChatGeneration]);

  const selectConversation = useCallback(
    (conversationId: string) => {
      stopChatGeneration();
      setActiveConversationId(conversationId);
      setActiveSection('chat');
      const target = conversations.find((c) => c.id === conversationId);
      if (target) {
        setChatDomain(target.domain);
        setChatMode(target.mode);
      }
    },
    [conversations, stopChatGeneration],
  );

  const deleteConversation = useCallback(
    async (conversationId: string) => {
      if (userScope) {
        try { await deleteCloudConversation(conversationId); } catch { return; }
      }
      if (activeConversationId === conversationId) {
        stopChatGeneration();
        setActiveConversationId(null);
      }
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      notifications.saved('Conversation removed');
    },
    [activeConversationId, stopChatGeneration, userScope],
  );

  const executeChatRequest = useCallback(
    async (params: {
      conversationId: string;
      prompt: string;
      domain: ResearchDomain;
      mode: ResearchAnalysisMode;
      priorMessages: ChatMessage[];
      attachments?: AIAttachment[];
    }) => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setChatGenerating(true);

      const recentContext = params.priorMessages
        .slice(-4)
        .map((m) => `${m.role === 'user' ? 'Researcher' : 'GHOST AI'}: ${m.content.slice(0, 320)}`)
        .join('\n');

      // Chat context is scoped to this conversation only. Do not inject the
      // currently selected research task into an unrelated new chat.
      const contextSummary = recentContext
        ? `Recent thread:\n${recentContext}`.slice(0, 3800)
        : '';

      const assistantMessageId = createLocalId('msg');
      const placeholderMessage: ChatMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: '',
        createdAt: new Date().toISOString(),
        domain: params.domain,
        mode: params.mode,
      };
      setConversations((prev) => prev.map((c) => c.id === params.conversationId
        ? { ...c, messages: [...c.messages, placeholderMessage] }
        : c));
      let streamedJson = '';

      try {
        const request = {
          taskQuestion: params.prompt,
          domain: params.domain,
          mode: params.mode,
          contextSummary,
          attachments: params.attachments,
        };
        const res = aiProvider.streamResearch
          ? await aiProvider.streamResearch(request, (delta) => {
              streamedJson += delta;
              const partialSummary = extractPartialJsonStringField(streamedJson, 'summary');
              if (partialSummary) {
                setConversations((prev) => prev.map((c) => c.id === params.conversationId
                  ? {
                      ...c,
                      messages: c.messages.map((message) => message.id === assistantMessageId
                        ? { ...message, content: partialSummary }
                        : message),
                    }
                  : c));
              }
            }, { signal: controller.signal })
          : await aiProvider.analyzeResearch(request, { signal: controller.signal });

        const assistantMessage: ChatMessage = {
          ...placeholderMessage,
          content: formatAIResponseAsMarkdown(res),
          createdAt: res.generatedAt || new Date().toISOString(),
          provider: res.provider,
          model: res.model,
          epistemicLabel: res.responseKind === 'conversation' ? undefined : res.epistemicLabel,
        };

        setConversations((prev) =>
          prev.map((c) =>
            c.id === params.conversationId
              ? {
                  ...c,
                  updatedAt: assistantMessage.createdAt,
                  messages: c.messages.map((message) => message.id === assistantMessageId ? assistantMessage : message),
                }
              : c,
          ),
        );
        if (userScope) {
          try { await addCloudMessage(params.conversationId, { role: 'assistant', content: assistantMessage.content, domain: params.domain, mode: params.mode }); }
          catch { /* Keep the in-memory reply; a later refresh will show server-confirmed history only. */ }
        }
        notifications.saved('Conversation');
      } catch (err) {
        const isAbort =
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          (err instanceof Error && err.name === 'AbortError');

        const fallbackMessage: ChatMessage = {
          id: createLocalId('msg'),
          role: 'assistant',
          content: '',
          createdAt: new Date().toISOString(),
          aborted: isAbort,
          error: isAbort
            ? undefined
            : err instanceof Error
              ? err.message
              : 'Unable to reach the server AI provider.',
          domain: params.domain,
          mode: params.mode,
        };

        setConversations((prev) =>
          prev.map((c) =>
            c.id === params.conversationId
              ? {
                  ...c,
                  updatedAt: fallbackMessage.createdAt,
                  messages: c.messages.map((message) => message.id === assistantMessageId
                    ? { ...message, ...fallbackMessage, id: assistantMessageId }
                    : message),
                }
              : c,
          ),
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setChatGenerating(false);
      }
    },
    [aiProvider, userScope],
  );

  const sendChatMessage = useCallback(
    async (overridePrompt?: string, attachments: AIAttachment[] = []) => {
      const prompt = (overridePrompt ?? chatDraft).trim();
      if ((!prompt && attachments.length === 0) || chatGenerating || (userScope && !cloudReadyRef.current)) {
        return;
      }

      const attachmentSummary =
        attachments.length > 0
          ? `Attached: ${attachments.map((a) => a.name).join(', ')}`
          : '';
      const displayContent = prompt || attachmentSummary;

      const now = new Date().toISOString();
      const userMessage: ChatMessage = {
        id: createLocalId('msg'),
        role: 'user',
        content: displayContent,
        createdAt: now,
        domain: chatDomain,
        mode: chatMode,
      };

      let targetId = activeConversationId;
      let priorMessages: ChatMessage[] = [];
      const isNewConversation = !targetId || !conversations.some((c) => c.id === targetId);

      if (isNewConversation) {
        let newConv: Conversation;
        if (userScope) {
          try {
            const stored = await createCloudConversation(deriveConversationTitle(displayContent), chatDomain, chatMode);
            targetId = stored.id;
          } catch {
            return;
          }
        } else {
          targetId = createLocalId('conv');
        }
        newConv = {
          id: targetId!,
          title: deriveConversationTitle(displayContent),
          updatedAt: now,
          domain: chatDomain,
          mode: chatMode,
          messages: [userMessage],
        };
        if (userScope) {
          try { await addCloudMessage(targetId!, userMessage); }
          catch { await deleteCloudConversation(targetId!).catch(() => undefined); return; }
        }
        setConversations((prev) => [newConv, ...prev]);
        setActiveConversationId(newConv.id);
      } else {
        if (userScope) {
          try { await addCloudMessage(targetId!, userMessage); }
          catch { return; }
        }
        const existing = conversations.find((c) => c.id === targetId);
        priorMessages = existing?.messages ?? [];
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetId
              ? {
                  ...c,
                  updatedAt: now,
                  domain: chatDomain,
                  mode: chatMode,
                  messages: [...c.messages, userMessage],
                }
              : c,
          ),
        );
      }

      if (!overridePrompt) {
        setChatDraft('');
      }
      setActiveSection('chat');

      void executeChatRequest({
        conversationId: targetId!,
        prompt: prompt || 'Please analyze the attached material.',
        domain: chatDomain,
        mode: chatMode,
        priorMessages,
        attachments,
      });
    },
    [activeConversationId, chatDomain, chatDraft, chatGenerating, chatMode, conversations, executeChatRequest, userScope],
  );

  const regenerateChatMessage = useCallback(
    (assistantMessageId: string) => {
      if (!activeConversation || chatGenerating) {
        return;
      }
      const targetIndex = activeConversation.messages.findIndex((m) => m.id === assistantMessageId);
      if (targetIndex <= 0) {
        return;
      }

      // Locate the nearest preceding user message to regenerate from
      let userIdx = targetIndex - 1;
      while (userIdx >= 0 && activeConversation.messages[userIdx].role !== 'user') {
        userIdx -= 1;
      }
      if (userIdx < 0) {
        return;
      }

      const userMessage = activeConversation.messages[userIdx];
      const trimmedMessages = activeConversation.messages.slice(0, targetIndex);
      const effectiveDomain = userMessage.domain ?? activeConversation.domain;
      const effectiveMode = userMessage.mode ?? activeConversation.mode;

      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? { ...c, messages: trimmedMessages }
            : c,
        ),
      );

      void executeChatRequest({
        conversationId: activeConversation.id,
        prompt: userMessage.content,
        domain: effectiveDomain,
        mode: effectiveMode,
        priorMessages: trimmedMessages.slice(0, userIdx),
      });
    },
    [activeConversation, chatGenerating, executeChatRequest],
  );

  return {
    appName: clientConfig.appName,
    aiProvider,
    minReplicationsForDiscovery: clientConfig.minReplicationsForDiscovery,
    tasks: filteredTasks,
    allTasks: data.tasks,
    allDiscoveries: data.discoveries,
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
    conversations,
    activeConversation,
    activeConversationId,
    chatDraft,
    setChatDraft,
    chatMode,
    setChatMode,
    chatDomain,
    setChatDomain,
    chatGenerating,
    startNewChat,
    selectConversation,
    deleteConversation,
    sendChatMessage,
    stopChatGeneration,
    regenerateChatMessage,
  };
}
