export interface ExpectedGitHubWorkflowRun {
  repository: string;
  workflowId: number;
  runId: number;
  headSha: string;
  event?: 'push' | 'workflow_dispatch';
}

export type GateVerification =
  | {
      ok: true;
      runId: number;
      workflowId: number;
      repository: string;
      headSha: string;
    }
  | {
      ok: false;
      reason:
        | 'invalid_expectation'
        | 'invalid_signature'
        | 'wrong_event'
        | 'invalid_payload'
        | 'run_not_successful'
        | 'webhook_mismatch'
        | 'github_api_unavailable'
        | 'github_api_mismatch';
    };

type WorkflowRunPayload = {
  id?: unknown;
  workflow_id?: unknown;
  status?: unknown;
  conclusion?: unknown;
  event?: unknown;
  head_sha?: unknown;
  head_repository?: { full_name?: unknown } | null;
};

function validExpectation(expected: ExpectedGitHubWorkflowRun): boolean {
  return (
    /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(expected.repository) &&
    Number.isSafeInteger(expected.workflowId) &&
    expected.workflowId > 0 &&
    Number.isSafeInteger(expected.runId) &&
    expected.runId > 0 &&
    /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/i.test(expected.headSha) &&
    (expected.event === undefined || expected.event === 'push' || expected.event === 'workflow_dispatch')
  );
}

function hexToBytes(value: string): Uint8Array | null {
  if (!/^[a-f0-9]{64}$/i.test(value)) return null;
  const bytes = new Uint8Array(32);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

export async function verifyGitHubWebhookSignature(input: {
  rawBody: string;
  signature: string;
  secret: string;
}): Promise<boolean> {
  if (input.secret.length < 32 || !input.signature.startsWith('sha256=')) return false;
  const supplied = hexToBytes(input.signature.slice('sha256='.length));
  if (!supplied) return false;

  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(input.secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const signatureBuffer = new ArrayBuffer(supplied.length);
    new Uint8Array(signatureBuffer).set(supplied);
    return await crypto.subtle.verify(
      'HMAC',
      key,
      signatureBuffer,
      new TextEncoder().encode(input.rawBody),
    );
  } catch {
    return false;
  }
}

/**
 * Verifies webhook authenticity and correlates it with a server-owned expected
 * run record. A valid webhook is not itself sufficient to authorize deployment.
 */
export async function verifyGitHubActionsWebhook(input: {
  rawBody: string;
  signature: string;
  eventName: string;
  secret: string;
  expected: ExpectedGitHubWorkflowRun;
}): Promise<GateVerification> {
  if (!validExpectation(input.expected)) return { ok: false, reason: 'invalid_expectation' };

  const signatureValid = await verifyGitHubWebhookSignature({
    rawBody: input.rawBody,
    signature: input.signature,
    secret: input.secret,
  });
  if (!signatureValid) return { ok: false, reason: 'invalid_signature' };
  if (input.eventName !== 'workflow_run') return { ok: false, reason: 'wrong_event' };

  let payload: {
    action?: unknown;
    repository?: { full_name?: unknown };
    workflow_run?: WorkflowRunPayload;
  };

  try {
    payload = JSON.parse(input.rawBody) as typeof payload;
  } catch {
    return { ok: false, reason: 'invalid_payload' };
  }

  const run = payload.workflow_run;
  if (!run || payload.action !== 'completed') {
    return { ok: false, reason: 'invalid_payload' };
  }

  if (run.event !== (input.expected.event ?? 'push')) return { ok: false, reason: 'webhook_mismatch' };
  if (run.status !== 'completed' || run.conclusion !== 'success') {
    return { ok: false, reason: 'run_not_successful' };
  }

  const repository = payload.repository?.full_name;
  const headRepository = run.head_repository?.full_name;

  if (
    repository !== input.expected.repository ||
    (headRepository !== undefined && headRepository !== null && headRepository !== input.expected.repository) ||
    run.id !== input.expected.runId ||
    run.workflow_id !== input.expected.workflowId ||
    typeof run.head_sha !== 'string' ||
    run.head_sha.toLowerCase() !== input.expected.headSha.toLowerCase()
  ) {
    return { ok: false, reason: 'webhook_mismatch' };
  }

  return {
    ok: true,
    runId: input.expected.runId,
    workflowId: input.expected.workflowId,
    repository: input.expected.repository,
    headSha: input.expected.headSha.toLowerCase(),
  };
}

export async function verifyGitHubActionsRunWithApi(input: {
  expected: ExpectedGitHubWorkflowRun;
  token: string;
  fetchImpl?: typeof fetch;
}): Promise<GateVerification> {
  if (!validExpectation(input.expected) || !input.token.trim()) {
    return { ok: false, reason: 'invalid_expectation' };
  }

  const [owner, repositoryName] = input.expected.repository.split('/');
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repositoryName)}/actions/runs/${input.expected.runId}`;

  try {
    const response = await (input.fetchImpl ?? fetch)(url, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${input.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });

    if (!response.ok) return { ok: false, reason: 'github_api_unavailable' };

    const run = (await response.json()) as WorkflowRunPayload & {
      repository?: { full_name?: unknown };
    };

    if (
      run.id !== input.expected.runId ||
      run.workflow_id !== input.expected.workflowId ||
      run.repository?.full_name !== input.expected.repository ||
      typeof run.head_sha !== 'string' ||
      run.head_sha.toLowerCase() !== input.expected.headSha.toLowerCase() ||
      run.event !== (input.expected.event ?? 'push')
    ) {
      return { ok: false, reason: 'github_api_mismatch' };
    }
    if (run.status !== 'completed' || run.conclusion !== 'success') {
      return { ok: false, reason: 'run_not_successful' };
    }

    return {
      ok: true,
      runId: input.expected.runId,
      workflowId: input.expected.workflowId,
      repository: input.expected.repository,
      headSha: input.expected.headSha.toLowerCase(),
    };
  } catch {
    return { ok: false, reason: 'github_api_unavailable' };
  }
}
