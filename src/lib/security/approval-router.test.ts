import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { createServer } from 'node:http';
import { loadServerConfig } from '../config/server-config.ts';
import { createApprovalRouter } from './approval-router.ts';

test('approval API fails closed when persistent storage is not configured', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/approvals', createApprovalRouter({ config: loadServerConfig({ NODE_ENV: 'test' }) }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/api/approvals`;
  try {
    const create = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'test.action', justification: 'test', payload: {} }),
    });
    assert.equal(create.status, 503);
    const consume = await fetch(base + '/request-id/consume', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'test.action', payload: {} }),
    });
    assert.equal(consume.status, 503);
    const decide = await fetch(base + '/request-id/decision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approve', reason: 'test' }),
    });
    assert.equal(decide.status, 503);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
