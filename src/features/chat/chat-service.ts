/**
 * Conversational research chat domain logic and deterministic seed conversations.
 *
 * Keeps message formatting, conversation lifecycle, and localStorage persistence
 * decoupled from React UI components.
 */

import type {
  AIResearchResponse,
  ResearchAnalysisMode,
} from '../../lib/ai/provider.ts';
import type { ResearchDomain } from '../../types/domain.ts';

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
  mode?: ResearchAnalysisMode;
  domain?: ResearchDomain;
  provider?: string;
  model?: string;
  epistemicLabel?: AIResearchResponse['epistemicLabel'];
  error?: string;
  aborted?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  updatedAt: string;
  domain: ResearchDomain;
  mode: ResearchAnalysisMode;
  messages: ChatMessage[];
}

export const CONVERSATIONS_STORAGE_KEY = 'ghost-ai-conversations-v1';

export const ANALYSIS_MODE_LABELS: Record<ResearchAnalysisMode, string> = {
  propose_hypothesis: 'Propose Hypothesis',
  critique_evidence: 'Critique Evidence',
  design_experiment: 'Design Experiment',
};

export function deriveConversationTitle(prompt: string): string {
  const cleaned = prompt.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return 'Untitled investigation';
  }
  if (cleaned.length <= 54) {
    return cleaned;
  }
  return `${cleaned.slice(0, 51).trimEnd()}...`;
}

function formatTeacherReview(response: AIResearchResponse): string[] {
  const review = response.teacherReview;
  if (!review) return [];

  const lines = [
    '',
    '#### Independent Second Opinion',
    `Reviewer model: ${review.model}`,
  ];

  if (review.status === 'unavailable') {
    lines.push('The independent reviewer was unavailable for this request.');
    lines.push(review.interpretation);
    return lines;
  }

  if (review.summary?.trim()) {
    lines.push('', review.summary.trim());
  }

  if (review.proposedStatements?.length) {
    lines.push('', '**Reviewer statements**');
    for (const statement of review.proposedStatements) {
      lines.push(`- ${statement}`);
    }
  }

  if (review.identifiedLimitations?.length) {
    lines.push('', '**Reviewer limitations**');
    for (const limitation of review.identifiedLimitations) {
      lines.push(`- ${limitation}`);
    }
  }

  if (review.disagreementNotes?.length) {
    lines.push('', '**Differences requiring human review**');
    for (const note of review.disagreementNotes) {
      lines.push(`- ${note}`);
    }
  }

  lines.push('', review.interpretation);
  return lines;
}

function formatLiveData(response: AIResearchResponse): string[] {
  const live = response.liveData;
  if (!live) return [];
  const lines = ['', '#### Live information'];
  if (live.status === 'unavailable') {
    lines.push(live.note || 'Live information is temporarily unavailable.');
    return lines;
  }
  lines.push(`Source: ${live.provider || 'Live data provider'}`);
  if (live.location) lines.push(`Location: ${live.location}`);
  if (live.retrievedAt) lines.push(`Retrieved: ${live.retrievedAt}`);
  if (live.sources?.length) {
    lines.push('', '**Publisher headlines**');
    for (const source of live.sources) {
      const published = source.publishedAt ? ` — ${source.publishedAt}` : '';
      lines.push(`- [${source.title.replace(/[\\[\\]]/g, '')}](${source.url})${published}`);
    }
  }
  if (live.note) lines.push('', live.note);
  return lines;
}

export function formatAIResponseAsMarkdown(response: AIResearchResponse): string {
  if (response.responseKind === 'conversation') {
    return [response.summary.trim(), ...formatLiveData(response), ...formatTeacherReview(response)].join('\n\n');
  }

  const headingByLabel: Record<AIResearchResponse['epistemicLabel'], string> = {
    HYPOTHESIS_PROPOSAL: 'Proposed Hypotheses (Unverified)',
    EVIDENCE_CRITIQUE: 'Evidence Critique',
    EXPERIMENT_DESIGN: 'Proposed Experiment Design',
  };

  const lines: string[] = [
    `### ${headingByLabel[response.epistemicLabel]}`,
    '',
    response.summary.trim(),
  ];

  if (response.proposedStatements.length > 0) {
    lines.push('', '#### Key Statements');
    for (const stmt of response.proposedStatements) {
      lines.push(`- ${stmt}`);
    }
  }

  lines.push(
    '',
    '#### Falsification Criteria',
    response.falsificationCriteria.trim(),
  );

  if (response.identifiedLimitations.length > 0) {
    lines.push('', '#### Identified Limitations');
    for (const limitation of response.identifiedLimitations) {
      lines.push(`- ${limitation}`);
    }
  }

  lines.push(...formatLiveData(response));
  lines.push(...formatTeacherReview(response));
  return lines.join('\n');
}

export function createSeedConversations(): Conversation[] {
  return [
    {
      id: 'conv-cache-transpose',
      title: 'Cache-oblivious matrix transpose bounds',
      updatedAt: '2026-11-28T16:40:00.000Z',
      domain: 'computer_science_algorithms',
      mode: 'propose_hypothesis',
      messages: [
        {
          id: 'msg-seed-1',
          role: 'user',
          content:
            'Compare L1 cache miss complexity for naive row-major vs recursive cache-oblivious matrix transposition on $N \\ge 4096$.',
          createdAt: '2026-11-28T16:39:00.000Z',
          domain: 'computer_science_algorithms',
          mode: 'propose_hypothesis',
        },
        {
          id: 'msg-seed-2',
          role: 'assistant',
          createdAt: '2026-11-28T16:40:00.000Z',
          provider: 'workspace-record',
          model: 'Seeded Research Brief',
          epistemicLabel: 'HYPOTHESIS_PROPOSAL',
          content: [
            '### Asymptotic Cache-Miss Comparison',
            '',
            'Under the ideal-cache model with cache-line size $B$ and total cache capacity $M$, naive row-major out-of-place transposition incurs $O(N^2)$ cache misses once stride exceeds associativity capacity, whereas divide-and-conquer recursive tiling achieves optimal asymptotic transfers:',
            '',
            '$$Q(N) = \\Theta\\left(\\frac{N^2}{B}\\right)$$',
            '',
            '| Strategy | L1 Miss Bound | Tuning Required | Verification Status |',
            '| --- | --- | --- | --- |',
            '| Naive Row-Major | $O(N^2)$ | None | Established Baseline |',
            '| Fixed Tile ($32 \\times 32$) | $\\Theta(N^2 / B)$ | Hardware-specific | Needs Replication |',
            '| Recursive Cache-Oblivious | $\\Theta(N^2 / B)$ | Cache-agnostic | Under Verification |',
            '',
            '#### Reference Recursive Kernel',
            '',
            '```ts',
            'export function transposeBlock(',
            '  src: Float64Array, dst: Float64Array, n: number,',
            '  r0: number, r1: number, c0: number, c1: number, base = 32',
            '): void {',
            '  const dr = r1 - r0;',
            '  const dc = c1 - c0;',
            '  if (dr <= base && dc <= base) {',
            '    for (let r = r0; r < r1; r++) {',
            '      for (let c = c0; c < c1; c++) dst[c * n + r] = src[r * n + c];',
            '    }',
            '    return;',
            '  }',
            '  if (dr >= dc) {',
            '    const rm = (r0 + r1) >> 1;',
            '    transposeBlock(src, dst, n, r0, rm, c0, c1, base);',
            '    transposeBlock(src, dst, n, rm, r1, c0, c1, base);',
            '  } else {',
            '    const cm = (c0 + c1) >> 1;',
            '    transposeBlock(src, dst, n, r0, r1, c0, cm, base);',
            '    transposeBlock(src, dst, n, r0, r1, cm, c1, base);',
            '  }',
            '}',
            '```',
            '',
            '#### Falsification Criteria',
            'Refuted if deterministic cache simulation at $N = 4096$ measures less than 30% L1 miss reduction or increases total DRAM traffic relative to the naive baseline.',
            '',
            '#### Identified Limitations',
            '- Ideal-cache model excludes hardware prefetcher contention and NUMA cross-socket latency.',
            '- Must pass independent replication in the Verification Engine before acceptance as a Discovery.',
          ].join('\\n'),
        },
      ],
    },
    {
      id: 'conv-zne-dephasing',
      title: 'Zero-noise extrapolation under correlated dephasing',
      updatedAt: '2026-11-27T11:20:00.000Z',
      domain: 'physics_quantum',
      mode: 'critique_evidence',
      messages: [
        {
          id: 'msg-seed-3',
          role: 'user',
          content:
            'Why does linear Richardson extrapolation lose accuracy under temporally correlated dephasing noise?',
          createdAt: '2026-11-27T11:19:00.000Z',
          domain: 'physics_quantum',
          mode: 'critique_evidence',
        },
        {
          id: 'msg-seed-4',
          role: 'assistant',
          createdAt: '2026-11-27T11:20:00.000Z',
          provider: 'workspace-record',
          model: 'Seeded Research Brief',
          epistemicLabel: 'EVIDENCE_CRITIQUE',
          content: [
            '### Evidence Critique: Non-Markovian Noise Amplification',
            '',
            'Standard linear zero-noise extrapolation assumes expectation error scales linearly with noise stretch factor $\\lambda$. Under low-frequency correlated dephasing, coherence decays quadratically at short times ($\\propto e^{-(\\lambda \\tau / T_2)^2}$), creating systematic curvature bias.',
            '',
            '#### Key Observations',
            '- Unitary gate folding can inadvertently cancel low-frequency noise components via spin-echo effects, violating monotonic noise scaling.',
            '- Exponential or multi-exponential fitting reduces bias only when noise correlation time $\\tau_c$ is independently characterized.',
            '',
            '#### Falsification Criteria',
            'If randomized compiling combined with exponential ZNE fails to reduce estimation error below 15% relative to linear ZNE across at least 2 independent correlated-bath simulations, the hypothesis should be rejected.',
          ].join('\\n'),
        },
      ],
    },
  ];
}

function conversationsStorageKey(userScope?: string): string {
  return userScope ? `${CONVERSATIONS_STORAGE_KEY}:${encodeURIComponent(userScope)}` : CONVERSATIONS_STORAGE_KEY;
}

export function loadStoredConversations(storage?: Pick<Storage, 'getItem'>, userScope?: string): Conversation[] {
  const defaults = createSeedConversations();
  if (!storage) {
    return defaults;
  }
  try {
    const raw = storage.getItem(conversationsStorageKey(userScope));
    if (!raw) {
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return defaults;
    }
    const valid = parsed.filter(
      (item): item is Conversation =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        Array.isArray(item.messages),
    );
    return valid.length > 0 ? valid : defaults;
  } catch {
    return defaults;
  }
}

export function saveStoredConversations(
  conversations: Conversation[],
  storage?: Pick<Storage, 'setItem'>,
  userScope?: string,
): void {
  if (!storage) return;
  try {
    storage.setItem(conversationsStorageKey(userScope), JSON.stringify(conversations));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}
