import { createRemoteJWKSet, jwtVerify } from 'jose';

const GITHUB_ACTIONS_ISSUER = 'https://token.actions.githubusercontent.com';
const GITHUB_ACTIONS_AUDIENCE = 'ghost-ai-scheduler';
const GHOST_AI_REPOSITORY = 'Debrajdutta-Developer/Ghost-AI';
const GHOST_AI_WORKFLOW_REF = 'Debrajdutta-Developer/Ghost-AI/.github/workflows/scheduler-dispatch.yml@refs/heads/main';
const GITHUB_ACTIONS_JWKS = createRemoteJWKSet(
  new URL('https://token.actions.githubusercontent.com/.well-known/jwks'),
);

export async function verifyGitHubSchedulerOidc(token: string): Promise<boolean> {
  if (!token || token.length > 16_384) return false;
  try {
    const { payload } = await jwtVerify(token, GITHUB_ACTIONS_JWKS, {
      issuer: GITHUB_ACTIONS_ISSUER,
      audience: GITHUB_ACTIONS_AUDIENCE,
      algorithms: ['RS256'],
      maxTokenAge: '5 minutes',
      clockTolerance: 5,
    });
    return payload.repository === GHOST_AI_REPOSITORY
      && payload.ref === 'refs/heads/main'
      && payload.workflow_ref === GHOST_AI_WORKFLOW_REF
      && (payload.event_name === 'schedule' || payload.event_name === 'workflow_dispatch');
  } catch {
    return false;
  }
}
