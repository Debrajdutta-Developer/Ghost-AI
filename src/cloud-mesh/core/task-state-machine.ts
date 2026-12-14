import type { CloudMeshTask, CloudMeshTaskStatus } from './types';

const TRANSITIONS: Record<CloudMeshTaskStatus, ReadonlySet<CloudMeshTaskStatus>> = {
  planned: new Set(['awaiting_approval', 'blocked', 'cancelled']),
  awaiting_approval: new Set(['approved', 'blocked', 'cancelled']),
  approved: new Set(['queued', 'blocked', 'cancelled']),
  queued: new Set(['running', 'blocked', 'cancelled']),
  running: new Set(['verifying', 'failed', 'blocked']),
  verifying: new Set(['succeeded', 'failed', 'rollback_required']),
  succeeded: new Set(['rollback_required']),
  blocked: new Set(['awaiting_approval', 'cancelled']),
  failed: new Set(['queued', 'rollback_required', 'cancelled']),
  rollback_required: new Set(['rolled_back', 'blocked']),
  rolled_back: new Set([]),
  cancelled: new Set([]),
};

export class CloudMeshTransitionError extends Error {
  constructor(from: CloudMeshTaskStatus, to: CloudMeshTaskStatus) {
    super(`Invalid Cloud-Mesh task transition: ${from} -> ${to}`);
    this.name = 'CloudMeshTransitionError';
  }
}

export function getAllowedCloudMeshTransitions(status: CloudMeshTaskStatus): CloudMeshTaskStatus[] {
  return Array.from(TRANSITIONS[status]);
}

export function transitionCloudMeshTask(
  task: CloudMeshTask,
  nextStatus: CloudMeshTaskStatus,
  now = new Date().toISOString(),
  options: { approvalGranted?: boolean } = {},
): CloudMeshTask {
  if (!TRANSITIONS[task.status].has(nextStatus)) {
    throw new CloudMeshTransitionError(task.status, nextStatus);
  }

  if (Date.parse(now) < Date.parse(task.updatedAt)) {
    throw new Error('Cloud-Mesh task timestamps must be monotonic.');
  }

  if (nextStatus === 'approved') {
    if (options.approvalGranted !== true) {
      throw new Error('Explicit user approval is required before approving a Cloud-Mesh task.');
    }
    if (!task.approvedAt) {
      return { ...task, status: nextStatus, approvedAt: now, updatedAt: now };
    }
  }

  return { ...task, status: nextStatus, updatedAt: now };
}
