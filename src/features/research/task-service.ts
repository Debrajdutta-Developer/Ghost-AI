/**
 * ResearchTask domain service: creation, validation, and lifecycle state machine.
 */

import {
  DomainValidationError,
  StateTransitionError,
  type ResearchDomain,
  type ResearchTask,
  type TaskPriority,
  type TaskStatus,
} from '../../types/domain.ts';
import { assertDefensiveResearchIntent } from '../../lib/security/policy.ts';

const VALID_DOMAINS: ReadonlySet<ResearchDomain> = new Set([
  'mathematics_theoretical',
  'physics_quantum',
  'chemistry_biology',
  'ai_ml',
  'computer_science_algorithms',
  'robotics_engineering',
  'cybersecurity_defense',
]);

const VALID_PRIORITIES: ReadonlySet<TaskPriority> = new Set(['low', 'medium', 'high', 'critical']);

const ALLOWED_TASK_TRANSITIONS: Record<TaskStatus, ReadonlySet<TaskStatus>> = {
  proposed: new Set(['active', 'blocked', 'archived']),
  active: new Set(['under_verification', 'blocked', 'archived']),
  under_verification: new Set(['completed', 'active', 'blocked']),
  blocked: new Set(['active', 'archived']),
  completed: new Set(['archived']),
  archived: new Set([]),
};

export interface CreateResearchTaskInput {
  id?: string;
  title: string;
  question: string;
  domain: ResearchDomain;
  priority?: TaskPriority;
  createdBy: string;
  limitations?: string[];
  cybersecurityAuthorizationRef?: string;
  tags?: string[];
  now?: string;
}

export function validateResearchTask(task: ResearchTask): void {
  if (!task.id || task.id.trim().length < 3) {
    throw new DomainValidationError('ResearchTask id must be at least 3 characters.');
  }
  if (!task.title || task.title.trim().length < 5) {
    throw new DomainValidationError('ResearchTask title must be at least 5 characters.');
  }
  if (!task.question || task.question.trim().length < 10) {
    throw new DomainValidationError('ResearchTask question must be at least 10 characters.');
  }
  if (!VALID_DOMAINS.has(task.metadata.domain)) {
    throw new DomainValidationError(`Unsupported research domain: ${task.metadata.domain}`);
  }
  if (!VALID_PRIORITIES.has(task.priority)) {
    throw new DomainValidationError(`Invalid task priority: ${task.priority}`);
  }
  if (!task.metadata.createdBy || task.metadata.createdBy.trim().length < 2) {
    throw new DomainValidationError('ResearchTask createdBy must be at least 2 characters.');
  }
  if (Date.parse(task.createdAt) > Date.parse(task.updatedAt)) {
    throw new DomainValidationError('ResearchTask updatedAt cannot precede createdAt.');
  }
  if (task.metadata.limitations.some((entry) => entry.trim().length === 0)) {
    throw new DomainValidationError('ResearchTask limitations must not contain blank entries.');
  }

  assertDefensiveResearchIntent({
    domain: task.metadata.domain,
    text: `${task.title}\n${task.question}`,
    cybersecurityAuthorizationRef: task.metadata.cybersecurityAuthorizationRef,
  });
}

export function createResearchTask(input: CreateResearchTaskInput): ResearchTask {
  const now = input.now ?? new Date().toISOString();
  const id = input.id?.trim() || `task-${crypto.randomUUID().slice(0, 8)}`;

  const task: ResearchTask = {
    epistemicClass: 'HYPOTHESIS',
    id,
    title: input.title.trim(),
    question: input.question.trim(),
    status: 'proposed',
    priority: input.priority ?? 'medium',
    createdAt: now,
    updatedAt: now,
    metadata: {
      domain: input.domain,
      createdBy: input.createdBy.trim(),
      limitations: (input.limitations ?? []).map((item) => item.trim()),
      cybersecurityAuthorizationRef: input.cybersecurityAuthorizationRef?.trim() || undefined,
      tags: (input.tags ?? []).map((tag) => tag.trim()).filter(Boolean),
    },
  };

  validateResearchTask(task);
  return task;
}

export function transitionResearchTask(
  task: ResearchTask,
  nextStatus: TaskStatus,
  now = new Date().toISOString(),
): ResearchTask {
  const allowed = ALLOWED_TASK_TRANSITIONS[task.status];
  if (!allowed.has(nextStatus)) {
    throw new StateTransitionError(
      `Invalid ResearchTask status transition: ${task.status} -> ${nextStatus}`,
    );
  }
  return {
    ...task,
    status: nextStatus,
    updatedAt: now,
  };
}

export function getAllowedTaskTransitions(status: TaskStatus): TaskStatus[] {
  return Array.from(ALLOWED_TASK_TRANSITIONS[status]);
}
