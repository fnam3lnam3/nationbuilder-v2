import type { Citation, Reviewer, ReviewVerdict } from '../../src/analysis/treatyCheck';
import type { MessagesClient } from './claudeAnalysis';

/**
 * Adversarial reviewer for treaty citations the built-in registry does not
 * know. Its job is to say "no" unless it is sure: only a 'verified' verdict
 * lets a citation through.
 */

export const REVIEW_MODEL = 'claude-sonnet-5-5';

export const REVIEW_SYSTEM = `You are a sceptical international-law fact checker. You receive citations of treaties and other international instruments that another AI wrote. Assume each one may be invented, misnamed, or given the wrong year.

For each citation decide:
- "verified": the instrument exists under this name (or a well-known variant) and the year, if given, is the year it was signed or entered into force. Give the official or common name in correctName and the signing year in correctYear.
- "misattributed": a real instrument exists but the name, year or content is wrong in a way that changes meaning. Explain in note.
- "fabricated": you cannot identify any such instrument.
- "not_a_citation": the text names an event, body or place, not an instrument (for example "Constitutional Convention" the 1787 meeting).
- "unsure": anything else. Prefer "unsure" over guessing.

Only say "verified" if you would stake your reputation on it.`;

const VERDICT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['verdicts'],
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['index', 'verdict', 'correctName', 'correctYear', 'note'],
        properties: {
          index: { type: 'integer' },
          verdict: { type: 'string', enum: ['verified', 'misattributed', 'fabricated', 'not_a_citation', 'unsure'] },
          correctName: { type: 'string', description: 'Empty if unknown.' },
          correctYear: { type: 'integer', description: '0 if unknown.' },
          note: { type: 'string' },
        },
      },
    },
  },
};

/** Below this much time left, skip the review: unreviewed citations are withheld. */
export const MIN_REVIEW_MS = 3_000;

/**
 * deadline is an absolute Date.now() timestamp. If too little time is left,
 * the reviewer throws, and redTeamAnalysis treats every unknown citation as
 * unconfirmed (fail closed).
 */
export function makeClaudeReviewer(client: MessagesClient, deadline = Infinity): Reviewer {
  return async (items: Citation[]): Promise<ReviewVerdict[]> => {
    if (!items.length) return [];
    const remaining = deadline - Date.now();
    if (remaining < MIN_REVIEW_MS) throw new Error('no time left for treaty review');
    const response = await client.beta.messages.create({
      model: REVIEW_MODEL,
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: VERDICT_SCHEMA } },
      system: REVIEW_SYSTEM,
      messages: [
        {
          role: 'user',
          content: `<citations>\n${JSON.stringify(items.map((c, index) => ({ index, ...c })), null, 1)}\n</citations>\nReturn one verdict per citation.`,
        },
      ],
    }, { timeout: Number.isFinite(remaining) ? remaining : undefined, maxRetries: 0 });
    if (response?.stop_reason !== 'end_turn') return []; // refusal, truncation: treat as no confirmation
    const text = (response.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
    try {
      const parsed = JSON.parse(text) as { verdicts: ReviewVerdict[] };
      return (parsed.verdicts ?? [])
        .filter(v => Number.isInteger(v.index) && v.index >= 0 && v.index < items.length)
        .map(v => ({ ...v, correctName: v.correctName || undefined, correctYear: v.correctYear || undefined }));
    } catch {
      return [];
    }
  };
}
