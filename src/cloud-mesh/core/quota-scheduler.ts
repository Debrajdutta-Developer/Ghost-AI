import type {
  ProviderCandidate,
  ProviderSelectionPolicy,
} from './types';

export type ProviderSelectionResult =
  | { selected: true; providerId: ProviderCandidate['providerId']; reason: string }
  | { selected: false; reason: string };

export function selectProviderCandidate(
  candidates: readonly ProviderCandidate[],
  policy: ProviderSelectionPolicy,
): ProviderSelectionResult {
  const eligible = candidates.filter((candidate) =>
    candidate.supportsCapability &&
    candidate.authorized &&
    candidate.quota.state !== 'unavailable' &&
    !(candidate.quota.state === 'limited' && candidate.quota.remaining === 0),
  );

  if (eligible.length === 0) {
    return { selected: false, reason: 'No authorized provider currently has the required capability.' };
  }

  const preferred = policy.preferredProviderId
    ? eligible.find((candidate) => candidate.providerId === policy.preferredProviderId)
    : undefined;

  const primary = preferred ?? eligible.sort((a, b) => {
    const rank = (state: string) => state === 'available' ? 0 : state === 'limited' ? 1 : 2;
    return rank(a.quota.state) - rank(b.quota.state) || a.priority - b.priority;
  })[0];

  const isFallback = Boolean(policy.preferredProviderId && primary.providerId !== policy.preferredProviderId);
  if (isFallback && !policy.allowFallback) {
    return { selected: false, reason: 'Preferred provider is unavailable and fallback is disabled.' };
  }
  if (isFallback && !policy.dataTransferApproved) {
    return { selected: false, reason: 'Fallback would move data to another provider without user approval.' };
  }
  if (primary.quota.state === 'unknown' && !policy.allowUnknownQuota) {
    return { selected: false, reason: 'Provider quota is unknown; explicit acceptance is required.' };
  }

  return {
    selected: true,
    providerId: primary.providerId,
    reason: primary.quota.state === 'unknown'
      ? 'Selected an authorized provider with unknown quota after explicit acceptance.'
      : isFallback
        ? 'Selected an authorized fallback provider after data-transfer approval.'
        : 'Selected the preferred or highest-priority eligible provider.',
  };
}
