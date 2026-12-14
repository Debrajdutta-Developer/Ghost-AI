import test from 'node:test';
import assert from 'node:assert/strict';
import { probeHyperdrive } from './hyperdrive-probe';

test('Hyperdrive probe executes only SELECT 1 and closes the client', async () => {
  const statements: string[] = [];
  let closed = false;
  const available = await probeHyperdrive('postgres://staging.invalid/db', {
    clientFactory: () => ({
      connect: async () => undefined,
      query: async (sql) => {
        statements.push(sql);
        return { rows: [{ probe: 1 }] };
      },
      end: async () => { closed = true; },
    }),
  });

  assert.equal(available, true);
  assert.deepEqual(statements, ['SELECT 1 AS probe']);
  assert.equal(closed, true);
});

test('Hyperdrive probe returns unavailable on connection or query errors', async () => {
  const unavailable = await probeHyperdrive('postgres://staging.invalid/db', {
    clientFactory: () => ({
      connect: async () => { throw new Error('private connection detail'); },
      query: async () => ({ rows: [{ probe: 1 }] }),
      end: async () => undefined,
    }),
  });
  assert.equal(unavailable, false);

  const queryUnavailable = await probeHyperdrive('postgres://staging.invalid/db', {
    clientFactory: () => ({
      connect: async () => undefined,
      query: async () => { throw new Error('private query detail'); },
      end: async () => undefined,
    }),
  });
  assert.equal(queryUnavailable, false);
});

test('Hyperdrive probe fails closed when the connection attempt times out', async () => {
  const unavailable = await probeHyperdrive('postgres://staging.invalid/db', {
    timeoutMs: 5,
    clientFactory: () => ({
      connect: () => new Promise<void>(() => undefined),
      query: async () => ({ rows: [{ probe: 1 }] }),
      end: async () => undefined,
    }),
  });
  assert.equal(unavailable, false);
});
