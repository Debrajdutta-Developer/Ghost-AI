import test from 'node:test';
import assert from 'node:assert/strict';
import { GitHubUserReadAdapter } from './github-user-read';

test('reads a sanitized GitHub user profile with the owner-scoped read:user credential', async () => {
  let requested = '';
  let authorization = '';
  let userAgent = '';
  const adapter = new GitHubUserReadAdapter({
    getAccessToken: async (userId, providerId) => {
      assert.equal(userId, 'owner-1');
      assert.equal(providerId, 'github');
      return 'server-only-token';
    },
  }, async (url, init) => {
    requested = String(url);
    authorization = new Headers(init?.headers).get('Authorization') ?? '';
    userAgent = new Headers(init?.headers).get('User-Agent') ?? '';
    return Response.json({
      id: 123, login: 'ghost-user', name: 'Ghost', bio: 'Research',
      company: 'Ghost AI', location: 'India', public_repos: 4, followers: 8,
      html_url: 'https://github.com/ghost-user', email: 'private@example.test',
      token: 'must-not-leak',
    });
  });
  const result = await adapter.execute({ action: 'user.profile.read' }, { userId: 'owner-1' });
  assert.equal(requested, 'https://api.github.com/user');
  assert.equal(authorization, 'Bearer server-only-token');
  assert.equal(userAgent, 'Ghost-AI-Cloud-Mesh');
  assert.equal(JSON.stringify(result).includes('private@example.test'), false);
  assert.equal(JSON.stringify(result).includes('must-not-leak'), false);
  assert.equal(await adapter.verify(result), true);
});

test('rejects unknown actions before resolving credentials', async () => {
  let reads = 0;
  const adapter = new GitHubUserReadAdapter({ getAccessToken: async () => { reads++; return 'x'; } });
  await assert.rejects(() => adapter.execute({ action: 'repositories.delete' }, { userId: 'owner-1' }));
  assert.equal(reads, 0);
});
