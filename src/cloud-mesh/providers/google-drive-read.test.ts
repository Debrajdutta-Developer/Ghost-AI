import test from 'node:test';
import assert from 'node:assert/strict';
import { GoogleDriveReadAdapter } from './google-drive-read';

test('lists only owner-bound Ghost AI backup metadata through drive.file scope', async () => {
  let requested = '';
  let authorization = '';
  const adapter = new GoogleDriveReadAdapter({
    getAccessToken: async (userId, providerId) => {
      assert.equal(userId, 'owner-1');
      assert.equal(providerId, 'google-drive');
      return 'server-only-token';
    },
  }, async (url, init) => {
    requested = String(url);
    authorization = new Headers(init?.headers).get('Authorization') ?? '';
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('owner-1'));
    const ownerHash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    return Response.json({ files: [
      { id: 'backup-file-123', name: 'Ghost AI Cloud-Mesh Backup 2026.json', mimeType: 'application/json',
        createdTime: '2026-12-12T00:00:00Z', modifiedTime: '2026-12-12T00:00:00Z',
        appProperties: { ghostAiBackup: 'true', ownerHash } },
      { id: 'other-file-123', name: 'Private document', mimeType: 'application/pdf',
        appProperties: { ghostAiBackup: 'false', ownerHash } },
      { id: 'foreign-file-123', name: 'Ghost AI Cloud-Mesh Backup 2026.json', mimeType: 'application/json',
        appProperties: { ghostAiBackup: 'true', ownerHash: 'f'.repeat(64) } },
    ] });
  });
  const result = await adapter.execute({ action: 'backups.list', limit: 5 }, { userId: 'owner-1' });
  assert.match(requested, /appProperties/);
  assert.equal(authorization, 'Bearer server-only-token');
  assert.deepEqual((result as { items: unknown[] }).items.length, 1);
  assert.equal(await adapter.verify(result), true);
});

test('rejects unknown operations before token access', async () => {
  let reads = 0;
  const adapter = new GoogleDriveReadAdapter({ getAccessToken: async () => { reads++; return 'x'; } });
  await assert.rejects(() => adapter.execute({ action: 'files.delete' }, { userId: 'owner-1' }));
  assert.equal(reads, 0);
});
