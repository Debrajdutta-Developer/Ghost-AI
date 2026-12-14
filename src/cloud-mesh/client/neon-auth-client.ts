import { createInternalNeonAuth } from '@neon/auth';

// Vite provides import.meta.env in the browser. Node-based tests do not,
// so read the optional environment object safely in both runtimes.
const authUrl = import.meta.env?.VITE_NEON_AUTH_URL?.trim();
const neonAuth = authUrl ? createInternalNeonAuth(authUrl) : null;

export const neonAuthClient = neonAuth?.adapter ?? null;

export function getNeonAuthConfigurationError(): string | null {
  return authUrl ? null : 'Neon Auth is not configured for this frontend deployment.';
}

export async function getNeonBearerToken(): Promise<string> {
  if (!neonAuth) throw new Error(getNeonAuthConfigurationError() ?? 'Authentication unavailable.');
  const token = await neonAuth.getJWTToken();
  if (typeof token !== 'string' || token.length === 0) {
    throw new Error('Unable to obtain an authenticated session token.');
  }
  return token;
}


// Email OTP methods are exposed by Neon's managed Better Auth adapter at runtime.
// The current adapter typings omit the Email OTP plugin surface, so keep the
// narrow runtime contract here instead of spreading untyped access across UI.
type EmailOtpClient = {
  emailOtp: {
    verifyEmail(input: { email: string; otp: string }): Promise<{ error?: { message?: string } | null }>;
    sendVerificationOtp(input: { email: string; type: 'email-verification' }): Promise<{ error?: { message?: string } | null }>;
  };
};

function getEmailOtpClient(): EmailOtpClient {
  if (!neonAuthClient) throw new Error(getNeonAuthConfigurationError() ?? 'Authentication unavailable.');
  return neonAuthClient as unknown as EmailOtpClient;
}

export async function verifyNeonEmailOtp(email: string, otp: string): Promise<void> {
  const result = await getEmailOtpClient().emailOtp.verifyEmail({ email, otp });
  if (result.error) throw new Error(result.error.message || 'The verification code is invalid or expired.');
}

export async function resendNeonEmailOtp(email: string): Promise<void> {
  const result = await getEmailOtpClient().emailOtp.sendVerificationOtp({
    email,
    type: 'email-verification',
  });
  if (result.error) throw new Error(result.error.message || 'Unable to send a new verification code.');
}
