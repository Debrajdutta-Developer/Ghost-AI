import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { PostgresConversationRepository } from './postgres-conversation-repository.ts';

const connectionString = process.env.GHOST_CHAT_TEST_DATABASE_URL;

test('Postgres conversations isolate owners across list, messages, rename, and delete', {
  skip: !connectionString,
}, async () => {
  const databaseHost = new URL(connectionString!).hostname;
  const pool = new Pool({
    connectionString,
    ssl: databaseHost === 'localhost' || databaseHost === '127.0.0.1' ? false : { rejectUnauthorized: true },
    max: 2,
  });
  const repository = new PostgresConversationRepository(pool);
  const ownerA = `chat-a-${randomUUID()}`;
  const ownerB = `chat-b-${randomUUID()}`;
  let conversationId: string | undefined;
  try {
    const created = await repository.create(ownerA, 'Private test conversation', 'physics_quantum', 'critique_evidence');
    conversationId = created.id;
    assert.equal(created.domain, 'physics_quantum');
    assert.equal(created.mode, 'critique_evidence');
    assert.equal((await repository.list(ownerB)).length, 0);
    assert.equal(await repository.listMessages(ownerB, created.id), null);
    assert.equal(await repository.rename(ownerB, created.id, 'Stolen title'), null);
    assert.equal(await repository.remove(ownerB, created.id), false);

    const message = await repository.addMessage(ownerA, created.id, 'user', 'Private test message', 'physics_quantum', 'critique_evidence');
    assert.ok(message);
    assert.equal(message.content, 'Private test message');
    assert.equal(message.domain, 'physics_quantum');
    assert.equal(message.mode, 'critique_evidence');
    const latestConversation = (await repository.list(ownerA))[0];
    assert.equal(latestConversation.domain, 'physics_quantum');
    assert.equal(latestConversation.mode, 'critique_evidence');
    assert.equal(await repository.listMessages(ownerB, created.id), null);
    assert.equal((await repository.listMessages(ownerA, created.id))?.length, 1);
    assert.equal(await repository.remove(ownerA, created.id), true);
    conversationId = undefined;
  } finally {
    if (conversationId) await repository.remove(ownerA, conversationId).catch(() => false);
    await pool.end();
  }
});
