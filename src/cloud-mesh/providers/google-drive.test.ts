import assert from 'node:assert/strict';
import test from 'node:test';
import { GoogleDriveBackupClient, GoogleOAuthClient } from './google-drive';

const input = {
  clientId: 'google-client-id',
  clientSecret: 'google-client-secret',
  code: 'authorization-code',
  codeVerifier: 'A'.repeat(43),
  redirectUri: 'https://ghost.example.com/oauth/google-drive/callback',
  now: 1_000,
};

test('exchanges Google authorization code with PKCE and requires offline Drive access', async () => {
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  const client = new GoogleOAuthClient(async (url, init) => {
    requestUrl = String(url); requestInit = init;
    return Response.json({
      access_token: 'ya29-test-access-token',
      refresh_token: '1//test-refresh-token',
      expires_in: 3600,
      scope: 'https://www.googleapis.com/auth/drive.file',
      token_type: 'Bearer',
    });
  });
  const result = await client.exchangeCode(input);
  assert.equal(requestUrl, 'https://oauth2.googleapis.com/token');
  assert.equal(requestInit?.method, 'POST');
  assert.equal(requestInit?.redirect, 'error');
  const body = new URLSearchParams(String(requestInit?.body));
  assert.equal(body.get('code_verifier'), input.codeVerifier);
  assert.equal(body.get('grant_type'), 'authorization_code');
  assert.equal(result.refreshToken, '1//test-refresh-token');
  assert.equal(result.accessTokenExpiresAt, new Date(3_601_000).toISOString());
  assert.deepEqual(result.scopes, ['https://www.googleapis.com/auth/drive.file']);
});

test('rejects unsafe redirect, malformed PKCE, and missing offline refresh token', async () => {
  let calls = 0;
  const client = new GoogleOAuthClient(async () => {
    calls += 1;
    return Response.json({ access_token: 'ya29-token', expires_in: 3600, token_type: 'Bearer' });
  });
  await assert.rejects(client.exchangeCode({ ...input, codeVerifier: 'short' }), /PKCE verifier/);
  await assert.rejects(client.exchangeCode({ ...input, redirectUri: 'http://ghost.example/callback' }), /HTTPS/);
  await assert.rejects(client.exchangeCode(input), /offline refresh token/);
  assert.equal(calls, 1);
});

test('Google refresh preserves optional rotation semantics', async () => {
  const client = new GoogleOAuthClient(async (_url, init) => {
    const body = new URLSearchParams(String(init?.body));
    assert.equal(body.get('grant_type'), 'refresh_token');
    assert.equal(body.get('refresh_token'), '1//old-refresh');
    return Response.json({
      access_token: 'ya29-new-access', expires_in: 3600, token_type: 'Bearer',
    });
  });
  const result = await client.refreshAccessToken({
    clientId: 'client-id', clientSecret: 'client-secret',
    refreshToken: '1//old-refresh', now: 10_000,
  });
  assert.equal(result.refreshToken, null);
  assert.equal(result.accessToken, 'ya29-new-access');
});

test('creates a Drive backup file and updates the existing app-created file', async () => {
  const requests: Array<{ url: string; method: string; body: string }> = [];
  let listCalls = 0;
  const client = new GoogleDriveBackupClient(async (url, init) => {
    const urlText = String(url);
    const method = init?.method ?? 'GET';
    const body = String(init?.body ?? '');
    requests.push({ url: urlText, method, body });
    if (urlText.startsWith('https://www.googleapis.com/drive/v3/files?')) {
      listCalls += 1;
      return Response.json({ files: listCalls === 1 ? [] : [{ id: 'drive-file-123', name: 'Ghost AI Cloud-Mesh Backup.json' }] });
    }
    if (method === 'POST') return Response.json({
      id: 'drive-file-123', name: 'Ghost AI Cloud-Mesh Backup.json', modifiedTime: '2026-12-10T00:00:00Z',
    });
    return Response.json({
      id: 'drive-file-123', name: 'Ghost AI Cloud-Mesh Backup.json', modifiedTime: '2026-12-10T00:01:00Z',
    });
  });

  const created = await client.saveSnapshot('ya29-test-token', { schemaVersion: 1, records: [{ id: 'one' }] });
  const updated = await client.saveSnapshot('ya29-test-token', { schemaVersion: 1, records: [{ id: 'two' }] });
  assert.equal(created.fileId, 'drive-file-123');
  assert.equal(updated.fileId, 'drive-file-123');
  assert.ok(requests.some((request) => request.method === 'POST' && request.body.includes('multipart/related') === false));
  assert.ok(requests.some((request) => request.method === 'PATCH' && request.url.includes('/files/drive-file-123?uploadType=media')));
});

test('rejects backup snapshots above one megabyte before network access', async () => {
  let called = false;
  const client = new GoogleDriveBackupClient(async () => {
    called = true;
    return Response.json({});
  });
  await assert.rejects(client.saveSnapshot('ya29-token', { data: 'x'.repeat(1_000_100) }), /under 1 MB/);
  assert.equal(called, false);
});


test('revokes Google OAuth token through the fixed revocation endpoint', async () => {
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  const client = new GoogleOAuthClient(async (url, init) => {
    requestUrl = String(url); requestInit = init;
    return new Response(null, { status: 200 });
  });
  await client.revokeToken('1//refresh-token-value');
  assert.equal(requestUrl, 'https://oauth2.googleapis.com/revoke');
  assert.equal(requestInit?.method, 'POST');
  assert.equal(new URLSearchParams(String(requestInit?.body)).get('token'), '1//refresh-token-value');
});


test('creates owner-bound versioned backups and prunes beyond retention', async () => {
  const requests: Array<{ url: string; method: string; body: string }> = [];
  const client = new GoogleDriveBackupClient(async (url, init) => {
    const urlText = String(url);
    const method = init?.method ?? 'GET';
    const body = String(init?.body ?? '');
    requests.push({ url: urlText, method, body });
    if (urlText.startsWith('https://www.googleapis.com/upload/drive/v3/files')) {
      assert.match(body, /ghostAiBackup/);
      assert.match(body, /391887cbcf922e19d672df700739c4a3c74e35ee3d57e7ad97506cd331cd953c/);
      return Response.json({ id: 'new-backup-123', name: 'Ghost AI Cloud-Mesh Backup 2026.json', modifiedTime: '2026-12-10T00:00:00Z' });
    }
    if (urlText.startsWith('https://www.googleapis.com/drive/v3/files?')) {
      return Response.json({ files: [
        { id: 'new-backup-123', name: 'Ghost AI Cloud-Mesh Backup 2026.json', appProperties: { ghostAiBackup: 'true', ownerHash: '391887cbcf922e19d672df700739c4a3c74e35ee3d57e7ad97506cd331cd953c' } },
        { id: 'old-backup-123', name: 'Ghost AI Cloud-Mesh Backup 2025.json', appProperties: { ghostAiBackup: 'true', ownerHash: '391887cbcf922e19d672df700739c4a3c74e35ee3d57e7ad97506cd331cd953c' } },
      ] });
    }
    if (method === 'DELETE') return new Response(null, { status: 204 });
    return Response.json({});
  });
  const result = await client.saveVersionedSnapshot('ya29-token', {
    ownerUserId: 'owner-1', exportedAt: '2026-12-10T00:00:00Z', schemaVersion: 2,
  }, 1);
  assert.equal(result.fileId, 'new-backup-123');
  assert.equal(result.retentionPruned, true);
  assert.ok(requests.some((item) => item.method === 'DELETE' && item.url.includes('old-backup-123')));
});

test('reads only owner-bound Ghost AI backup files', async () => {
  const snapshot = { schemaVersion: 2, ownerUserId: 'owner-1', product: 'Ghost AI Personal Cloud-Mesh' };
  const client = new GoogleDriveBackupClient(async (url) => {
    const value = String(url);
    if (value.includes('?fields=id,name,mimeType,appProperties,trashed')) {
      return Response.json({
        id: 'backup-file-123', name: 'Ghost AI Cloud-Mesh Backup 2026.json', mimeType: 'application/json',
        trashed: false, appProperties: { ghostAiBackup: 'true', ownerHash: '391887cbcf922e19d672df700739c4a3c74e35ee3d57e7ad97506cd331cd953c' },
      });
    }
    if (value.includes('?alt=media')) return Response.json(snapshot);
    return Response.json({});
  });
  assert.deepEqual(await client.readOwnedSnapshot('ya29-token', 'backup-file-123', 'owner-1'), snapshot);
  await assert.rejects(() => client.readOwnedSnapshot('ya29-token', 'backup-file-123', 'different-owner'), /owner-bound/);
});
