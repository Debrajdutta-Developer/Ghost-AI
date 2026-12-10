import test from 'node:test';
import assert from 'node:assert/strict';
import {
  verifyGitHubActionsRunWithApi,
  verifyGitHubActionsWebhook,
  verifyGitHubWebhookSignature,
  type ExpectedGitHubWorkflowRun,
} from './github-actions-verifier';

const secret = 'cloud-mesh-test-webhook-secret-0123456789';
const expected: ExpectedGitHubWorkflowRun = {
  repository: 'Debrajdutta-Developer/Ghost-AI',
  workflowId: 12345,
  runId: 987654,
  headSha: 'a'.repeat(40),
};

async function sign(body: string, signingSecret = secret): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(signingSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(body),
  );
  const hex = Array.from(new Uint8Array(signature))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');
  return `sha256=${hex}`;
}

function webhookBody(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    action: 'completed',
    repository: { full_name: expected.repository },
    workflow_run: {
      id: expected.runId,
      workflow_id: expected.workflowId,
      status: 'completed',
      conclusion: 'success',
      event: 'push',
      head_sha: expected.headSha,
      head_repository: { full_name: expected.repository },
      ...overrides,
    },
  });
}

test('verifies a signed successful workflow_run event against expected identifiers', async () => {
  const rawBody = webhookBody();
  const signature = await sign(rawBody);
  const result = await verifyGitHubActionsWebhook({
    rawBody,
    signature,
    eventName: 'workflow_run',
    secret,
    expected,
  });

  assert.deepEqual(result, {
    ok: true,
    runId: expected.runId,
    workflowId: expected.workflowId,
    repository: expected.repository,
    headSha: expected.headSha,
  });
});

test('rejects invalid signatures before attempting to parse the payload', async () => {
  const result = await verifyGitHubActionsWebhook({
    rawBody: 'not-json',
    signature: 'sha256=00',
    eventName: 'workflow_run',
    secret,
    expected,
  });

  assert.deepEqual(result, { ok: false, reason: 'invalid_signature' });
});

test('rejects a signed event with the wrong event type or commit SHA', async () => {
  const rawBody = webhookBody({ head_sha: 'b'.repeat(40) });
  const signature = await sign(rawBody);

  const wrongEvent = await verifyGitHubActionsWebhook({
    rawBody,
    signature,
    eventName: 'pull_request',
    secret,
    expected,
  });
  const wrongSha = await verifyGitHubActionsWebhook({
    rawBody,
    signature,
    eventName: 'workflow_run',
    secret,
    expected,
  });

  assert.deepEqual(wrongEvent, { ok: false, reason: 'wrong_event' });
  assert.deepEqual(wrongSha, { ok: false, reason: 'webhook_mismatch' });
});

test('rejects unsuccessful or non-push workflow runs', async () => {
  const failedBody = webhookBody({ conclusion: 'failure' });
  const failedSignature = await sign(failedBody);
  const failed = await verifyGitHubActionsWebhook({
    rawBody: failedBody,
    signature: failedSignature,
    eventName: 'workflow_run',
    secret,
    expected,
  });

  const prBody = webhookBody({ event: 'pull_request' });
  const prSignature = await sign(prBody);
  const prRun = await verifyGitHubActionsWebhook({
    rawBody: prBody,
    signature: prSignature,
    eventName: 'workflow_run',
    secret,
    expected,
  });

  assert.deepEqual(failed, { ok: false, reason: 'run_not_successful' });
  assert.deepEqual(prRun, { ok: false, reason: 'run_not_successful' });
});

test('independently verifies exact run, workflow, repository, event, conclusion, and SHA via GitHub API', async () => {
  const apiRun = {
    id: expected.runId,
    workflow_id: expected.workflowId,
    status: 'completed',
    conclusion: 'success',
    event: 'push',
    head_sha: expected.headSha,
    repository: { full_name: expected.repository },
  };

  const result = await verifyGitHubActionsRunWithApi({
    expected,
    token: 'test-token-not-a-real-secret',
    fetchImpl: async (url, init) => {
      assert.equal(
        String(url),
        'https://api.github.com/repos/Debrajdutta-Developer/Ghost-AI/actions/runs/987654',
      );
      assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-token-not-a-real-secret');
      return new Response(JSON.stringify(apiRun), { status: 200 });
    },
  });

  assert.equal(result.ok, true);
});

test('rejects API evidence with a different SHA and fails closed on API errors', async () => {
  const mismatched = await verifyGitHubActionsRunWithApi({
    expected,
    token: 'test-token',
    fetchImpl: async () => new Response(JSON.stringify({
      id: expected.runId,
      workflow_id: expected.workflowId,
      status: 'completed',
      conclusion: 'success',
      event: 'push',
      head_sha: 'c'.repeat(40),
      repository: { full_name: expected.repository },
    }), { status: 200 }),
  });

  const unavailable = await verifyGitHubActionsRunWithApi({
    expected,
    token: 'test-token',
    fetchImpl: async () => new Response('forbidden', { status: 403 }),
  });

  assert.deepEqual(mismatched, { ok: false, reason: 'github_api_mismatch' });
  assert.deepEqual(unavailable, { ok: false, reason: 'github_api_unavailable' });
});

test('rejects weak webhook secrets and malformed expected run metadata', async () => {
  const rawBody = webhookBody();
  const signature = await sign(rawBody);

  assert.equal(await verifyGitHubWebhookSignature({
    rawBody,
    signature,
    secret: 'short',
  }), false);

  const invalid = await verifyGitHubActionsWebhook({
    rawBody,
    signature,
    eventName: 'workflow_run',
    secret,
    expected: { ...expected, headSha: 'not-a-commit-sha' },
  });
  assert.deepEqual(invalid, { ok: false, reason: 'invalid_expectation' });
});


test('verifies an exact-SHA workflow_dispatch gate event', async () => {
  const expectedDispatch = { ...expected, event: 'workflow_dispatch' as const };
  const rawBody = JSON.stringify({
    action: 'completed',
    repository: { full_name: expected.repository },
    workflow_run: {
      id: expected.runId, workflow_id: expected.workflowId, status: 'completed',
      conclusion: 'success', event: 'workflow_dispatch', head_sha: expected.headSha,
      head_repository: { full_name: expected.repository },
    },
  });
  const signature = await sign(rawBody);
  const result = await verifyGitHubActionsWebhook({
    rawBody, signature, eventName: 'workflow_run', secret, expected: expectedDispatch,
  });
  assert.equal(result.ok, true);
  const api = await verifyGitHubActionsRunWithApi({
    expected: expectedDispatch, token: 'test-token',
    fetchImpl: async () => Response.json({
      id: expected.runId, workflow_id: expected.workflowId, status: 'completed',
      conclusion: 'success', event: 'workflow_dispatch', head_sha: expected.headSha,
      repository: { full_name: expected.repository },
    }),
  });
  assert.equal(api.ok, true);
});


test('classifies an exact but failed GitHub Actions API run as run_not_successful', async () => {
  const result = await verifyGitHubActionsRunWithApi({
    expected: { ...expected, event: 'workflow_dispatch' },
    token: 'test-token',
    fetchImpl: async () => Response.json({
      id: expected.runId, workflow_id: expected.workflowId, status: 'completed',
      conclusion: 'failure', event: 'workflow_dispatch', head_sha: expected.headSha,
      repository: { full_name: expected.repository },
    }),
  });
  assert.deepEqual(result, { ok: false, reason: 'run_not_successful' });
});
