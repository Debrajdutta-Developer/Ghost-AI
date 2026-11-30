import test from 'node:test';
import assert from 'node:assert/strict';
import { createNotificationManager } from './notification-manager.ts';

test('saved() creates a subtle Saved toast and coalesces rapid consecutive saves', () => {
  const manager = createNotificationManager();
  const id1 = manager.saved('Research task created');
  const id2 = manager.saved('Hypothesis updated');

  assert.equal(id1, id2);
  const snapshot = manager.getSnapshot();
  assert.equal(snapshot.length, 1);
  assert.equal(snapshot[0].message, 'Saved');
  assert.equal(snapshot[0].detail, 'Hypothesis updated');
  assert.equal(snapshot[0].variant, 'success');
  manager.clear();
});

test('dismiss() and clear() remove toasts and notify subscribers', () => {
  const manager = createNotificationManager();
  let notificationsCount = 0;
  const unsubscribe = manager.subscribe(() => {
    notificationsCount += 1;
  });

  const idA = manager.info('Syncing', 'Fetching status');
  const idB = manager.error('Request failed');
  assert.equal(manager.getSnapshot().length, 2);

  manager.dismiss(idA);
  assert.equal(manager.getSnapshot().length, 1);
  assert.equal(manager.getSnapshot()[0].id, idB);

  manager.clear();
  assert.equal(manager.getSnapshot().length, 0);
  assert.equal(notificationsCount, 4);

  unsubscribe();
  manager.saved('After unsubscribe');
  assert.equal(notificationsCount, 4);
  manager.clear();
});

test('toasts auto-dismiss after their configured durationMs', async () => {
  const manager = createNotificationManager();
  manager.show({ message: 'Saved', variant: 'success', durationMs: 25 });
  assert.equal(manager.getSnapshot().length, 1);

  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(manager.getSnapshot().length, 0);
});

test('caps visible toasts at 3 by evicting the oldest entry', () => {
  const manager = createNotificationManager();
  manager.show({ message: 'One', durationMs: 0 });
  manager.show({ message: 'Two', durationMs: 0 });
  manager.show({ message: 'Three', durationMs: 0 });
  manager.show({ message: 'Four', durationMs: 0 });

  const messages = manager.getSnapshot().map((t) => t.message);
  assert.deepEqual(messages, ['Two', 'Three', 'Four']);
  manager.clear();
});
