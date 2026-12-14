import type { ConversationIntent } from './intent-router.ts';
import { requiresAdvancedModel } from './intent-router.ts';

export type ModelTier = 'default' | 'advanced';

export interface ModelRoute {
  tier: ModelTier;
  primaryRole: 'normal' | 'frontier-analysis';
  independentReview: boolean;
  fallbackTier: ModelTier | null;
  reason: string;
}

export function routeModel(input: string, intent: ConversationIntent): ModelRoute {
  const advanced = requiresAdvancedModel(input, intent);
  if (!advanced) {
    return {
      tier: 'default',
      primaryRole: 'normal',
      independentReview: false,
      fallbackTier: null,
      reason: 'Routine request: preserve the default-model budget.',
    };
  }

  return {
    tier: 'advanced',
    primaryRole: 'frontier-analysis',
    independentReview: true,
    fallbackTier: 'default',
    reason: 'Complex, structured, or verification-oriented request.',
  };
}
