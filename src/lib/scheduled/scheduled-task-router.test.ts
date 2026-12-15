import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { createScheduledTaskRouter, createSchedulerDispatchRouter } from './scheduled-task-router.ts';
import { dispatchSecretMatches, type ScheduledTaskRepository } from './scheduled-task-repository.ts';

const secret = 'test-scheduler-secret-value-that-is-long-enough-123456';
async function withServer(app: express.Express, run: (baseUrl: string) => Promise<void>) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address() as AddressInfo;
  try { await run('http://127.0.0.1:' + address.port); }
  finally { await new Promise<void>((resolve,reject) => server.close((error) => error ? reject(error) : resolve())); }
}
function mockRepository(): ScheduledTaskRepository {
  const tasks: Array<{ id: string; prompt: string; intervalSeconds: 0; nextRunAt: string; status: 'scheduled'; createdAt: string; lastRunAt: null }> = [];
  return {
    async list() { return tasks; },
    async create(_userId,prompt,runAt) {
      const task = { id:'00000000-0000-4000-8000-000000000001', prompt, intervalSeconds:0 as const, nextRunAt:runAt.toISOString(), status:'scheduled' as const, createdAt:new Date().toISOString(), lastRunAt:null };
      tasks.push(task); return task;
    },
    async cancel() { return true; },
    async history() { return []; },
    async claimDue() { return [{id:'00000000-0000-4000-8000-000000000001',ownerId:'user-a',prompt:"Summarize today's science news",intervalSeconds:0,attempts:1}]; },
    async finish() {},
    async fail() {},
  };
}

test('dispatch secret requires a long exact constant-time credential', () => {
  assert.equal(dispatchSecretMatches(secret,secret),true);
  assert.equal(dispatchSecretMatches(secret,'wrong'),false);
  assert.equal(dispatchSecretMatches(undefined,secret),false);
  assert.equal(dispatchSecretMatches('short','short'),false);
});

test('authenticated user can create and list a future scheduled task', async () => {
  const app = express();
  app.use(express.json());
  app.use((_req,res,next) => { res.locals.ghostUserId = 'user-a'; next(); });
  app.use(createScheduledTaskRouter({ repository: mockRepository() }));
  await withServer(app,async (baseUrl) => {
    const response = await fetch(baseUrl+'/',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:'Summarize science news',runAt:new Date(Date.now()+120_000).toISOString(),intervalSeconds:0})});
    assert.equal(response.status,201);
    const list = await fetch(baseUrl+'/');
    assert.equal(list.status,200);
    const payload = await list.json() as {tasks:unknown[]};
    assert.equal(payload.tasks.length,1);
  });
});

test('internal dispatch rejects missing secret and executes claimed tasks with the valid secret', async () => {
  const repository = mockRepository();
  let executions = 0;
  const app = express();
  app.use(createSchedulerDispatchRouter({repository,secret,execute:async () => { executions++; return {ok:true}; }}));
  await withServer(app,async (baseUrl) => {
    const denied = await fetch(baseUrl+'/dispatch',{method:'POST'});
    assert.equal(denied.status,401);
    const accepted = await fetch(baseUrl+'/dispatch',{method:'POST',headers:{authorization:'Bearer '+secret}});
    assert.equal(accepted.status,200);
    const payload = await accepted.json() as {claimed:number};
    assert.equal(payload.claimed,1);
    assert.equal(executions,1);
  });
});


test('internal dispatch accepts only a verified GitHub Actions OIDC identity', async () => {
  const repository = mockRepository();
  let executions = 0;
  const app = express();
  app.use(createSchedulerDispatchRouter({
    repository,
    verifyOidc: async (token) => token === 'verified-github-oidc-token',
    execute: async () => { executions++; return { ok: true }; },
  }));
  await withServer(app, async (baseUrl) => {
    const denied = await fetch(baseUrl + '/dispatch', {
      method: 'POST',
      headers: { authorization: 'Bearer untrusted-token' },
    });
    assert.equal(denied.status, 401);

    const accepted = await fetch(baseUrl + '/dispatch', {
      method: 'POST',
      headers: { authorization: 'Bearer verified-github-oidc-token' },
    });
    assert.equal(accepted.status, 200);
    const payload = await accepted.json() as { claimed: number };
    assert.equal(payload.claimed, 1);
    assert.equal(executions, 1);
  });
});
