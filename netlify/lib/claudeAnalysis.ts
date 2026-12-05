import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import type { AssessmentData } from '../../src/types';
import { HISTORICAL_SYSTEMS } from '../../src/data/historicalSystems';
import { matchHistorical, offworldVariant, HistoricalAnalysis, HistoricalMatch } from '../../src/analysis/historicalMatch';
import { analyseStability } from '../../src/model/stability';
import { normalizeAssessment } from '../../src/utils/normalizeAssessment';
import { withResolvedChoices } from '../../src/utils/resolveChoices';
import type { Citation } from '../../src/analysis/treatyCheck';

/**
 * Server-side historical analysis with Claude.
 *
 * Model: latest Sonnet, effort "medium", structured JSON output. Server-side
 * fallbacks let the API retry on a sibling model if Sonnet is overloaded.
 * The API key is read from ANTHROPIC_API_KEY by the SDK; it is never sent to
 * the browser and never stored in the repo.
 */

export const MODEL = 'claude-sonnet-5-5';
export const EFFORT = 'low' as const;

// Netlify stops a synchronous function at about 30 s. The whole request
// (analysis plus treaty review) must finish inside TOTAL_BUDGET_MS; the
// analysis call gets at most ANALYSIS_TIMEOUT_MS of it. On a timeout the
// visitor gets the offline match, and unreviewed treaties are withheld.
export const TOTAL_BUDGET_MS = 25_000;
export const ANALYSIS_TIMEOUT_MS = 19_000;

// ---------- request validation ----------

const str = z.string().max(200);
const strList = z.array(str).max(40);
export const AssessmentSchema = z.object({
  population: z.number().finite().min(0).max(1e11),
  territory: z.number().finite().min(0).max(1e9),
  resources: z.number().min(0).max(10),
  climate: strList,
  languages: z.number().min(0).max(10000),
  religiousDiversity: z.number().min(0).max(10),
  educationLevel: z.number().min(0).max(10),
  technologyLevel: z.number().min(0).max(10),
  location: str,
  environmentalChallenges: strList,
  economicModel: str,
  politicalStructure: str,
  socialOrganization: strList,
  educationSystem: strList,
  healthcare: strList,
  security: strList,
  resourceManagement: strList,
  legalFramework: strList,
}).partial();

export const RequestSchema = z.object({
  nationName: z.string().max(120).optional(),
  assessment: AssessmentSchema,
});

// ---------- output schema (JSON Schema for the API, zod to re-check) ----------

const matchJson = {
  type: 'object',
  additionalProperties: false,
  required: ['civilization', 'period', 'system', 'similarity', 'reasoning', 'parallels', 'differences'],
  properties: {
    civilization: { type: 'string', description: 'Polity or society, e.g. "Republic of Venice".' },
    period: { type: 'string', description: 'Dates, e.g. "697–1797".' },
    system: { type: 'string', description: 'The governmental OR economic system, named precisely.' },
    similarity: { type: 'number', description: '0 to 1: how closely the design matches.' },
    reasoning: { type: 'string', description: '2–4 sentences tying specific user inputs to the historical case.' },
    parallels: { type: 'array', items: { type: 'string' } },
    differences: { type: 'array', items: { type: 'string' } },
  },
};
// The match and match-set shapes are defined once in $defs and referenced, not
// inlined eight times: the inlined version compiled to a grammar the API
// rejects as too large.
const ref = (name: string) => ({ $ref: `#/$defs/${name}` });
const matchSetJson = {
  type: 'object',
  additionalProperties: false,
  required: ['government', 'economy', 'runnersUp'],
  properties: {
    government: ref('match'),
    economy: ref('match'),
    runnersUp: {
      type: 'object',
      additionalProperties: false,
      required: ['government', 'economy'],
      properties: {
        government: { type: 'array', items: ref('match') },
        economy: { type: 'array', items: ref('match') },
      },
    },
  },
};
export const OUTPUT_JSON_SCHEMA = {
  $defs: { match: matchJson, matchSet: matchSetJson },
  type: 'object',
  additionalProperties: false,
  required: ['asDesigned', 'offworld', 'summary', 'caveats', 'treatiesCited'],
  properties: {
    asDesigned: ref('matchSet'),
    offworld: ref('matchSet'),
    summary: { type: 'string' },
    caveats: { type: 'array', items: { type: 'string' } },
    treatiesCited: {
      type: 'array',
      description: 'Every treaty or international agreement mentioned anywhere above. Empty if none.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'year', 'article', 'relevance'],
        properties: {
          name: { type: 'string', description: 'Official or common name.' },
          year: { type: 'integer', description: 'Year signed. 0 if unsure.' },
          article: { type: 'string', description: 'Article cited, e.g. "Article II". Empty if none.' },
          relevance: { type: 'string', description: 'What it supports, in one sentence.' },
        },
      },
    },
  },
};

const MatchZ = z.object({
  civilization: z.string().min(1),
  period: z.string(),
  system: z.string().min(1),
  similarity: z.number(),
  reasoning: z.string().min(1),
  parallels: z.array(z.string()),
  differences: z.array(z.string()),
});
const MatchSetZ = z.object({
  government: MatchZ,
  economy: MatchZ,
  runnersUp: z.object({ government: z.array(MatchZ), economy: z.array(MatchZ) }),
});
export const OutputZ = z.object({
  asDesigned: MatchSetZ,
  offworld: MatchSetZ,
  summary: z.string().min(1),
  caveats: z.array(z.string()),
  treatiesCited: z
    .array(z.object({ name: z.string(), year: z.number(), article: z.string(), relevance: z.string() }))
    .default([]),
});

// ---------- prompt ----------

export const SYSTEM_PROMPT = `You are a comparative historian of political and economic institutions.
A user has designed a hypothetical nation in a civic-education game. Your job is to say which real governmental system and which real economic system, from any human civilization in recorded history, the design most closely resembles, and why.

How to work:
- Reason from the user's specific inputs (political structure, legal rights, social organisation, economic model, population, resources, technology, environment). Name the inputs that drive each match.
- Match government and economy separately. They may come from different civilizations.
- You may choose any society in history, not only the reference records provided. The records and the offline matcher's picks are a starting point; overrule them when a better match exists.
- "offworld" is the same design moved to Mars. No society has governed itself on another planet, so pick the closest historical analogue: isolated, supply-dependent, hostile-environment settlements (colonial outposts, chartered-company posts, polar stations, orbital stations). Say what the analogue suggests about how the design would fare.
- Similarity is your honest 0–1 estimate. Use below 0.5 when nothing fits well.
- Give two runners-up for each match, briefly: one sentence of reasoning and empty parallels and differences.
- Keep each main match's reasoning to 2–3 sentences and its parallels and differences to at most 3 items each. Keep the summary to one short paragraph.
- Be accurate. Use widely accepted dates and characterisations. If you are unsure of a fact, leave it out rather than guess. Do not invent laws, documents or treaties.
- If you mention any treaty or international agreement (for example in the Mars analysis), list each one in treatiesCited with its exact name and signing year. Every citation is checked independently; ones that cannot be verified are removed from what the user sees.
- Plain English, no jargon without a short gloss. Neutral tone about contested regimes.`;

function briefDesign(d: AssessmentData, nationName?: string) {
  const s = analyseStability(d);
  return {
    nationName: nationName ?? 'Unnamed nation',
    design: d,
    modelReadout: {
      metrics0to100: Object.fromEntries(Object.entries(s.metrics).map(([k, v]) => [k, Math.round(v)])),
      survival25Years: Math.round(s.survival[25] * 100) / 100,
    },
  };
}

function compactMatch(m: HistoricalMatch) {
  return { civilization: m.civilization, system: m.system, similarity: m.similarity };
}

export function buildUserMessage(input: AssessmentData, nationName?: string): string {
  const d = withResolvedChoices(normalizeAssessment(input));
  const offline = matchHistorical(d);
  const records = HISTORICAL_SYSTEMS.map(s => ({
    civilization: s.civilization,
    period: s.period,
    government: s.government,
    economy: s.economy,
    summary: s.summary,
    offworldAnalogue: !!s.offworldAnalogue,
  }));
  return [
    '<nation_design>',
    JSON.stringify(briefDesign(d, nationName), null, 1),
    '</nation_design>',
    '<offworld_variant>',
    JSON.stringify({ location: offworldVariant(d).location, note: 'Same institutions, placed on Mars.' }),
    '</offworld_variant>',
    '<offline_matcher_picks>',
    JSON.stringify({
      asDesigned: { government: compactMatch(offline.asDesigned.government), economy: compactMatch(offline.asDesigned.economy) },
      offworld: { government: compactMatch(offline.offworld.government), economy: compactMatch(offline.offworld.economy) },
    }),
    '</offline_matcher_picks>',
    '<reference_records>',
    JSON.stringify(records),
    '</reference_records>',
    'Return the analysis in the required JSON format.',
  ].join('\n');
}

// ---------- call ----------

/** The subset of the SDK the analysis needs; tests pass a fake. */
export interface MessagesClient {
  beta: { messages: { create: (body: any, options?: { timeout?: number; maxRetries?: number }) => Promise<any> } };
}

export class AnalysisError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message);
  }
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

function finishMatch(m: z.infer<typeof MatchZ>): HistoricalMatch {
  return { ...m, id: slug(m.civilization), similarity: Math.round(clamp01(m.similarity) * 100) / 100 };
}

export async function analyseWithClaude(
  client: MessagesClient,
  input: AssessmentData,
  nationName?: string,
): Promise<HistoricalAnalysis & { citations: Citation[] }> {
  let response: any;
  try {
    response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 6000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: EFFORT, format: { type: 'json_schema', schema: OUTPUT_JSON_SCHEMA } },
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildUserMessage(input, nationName) }],
    }, { timeout: ANALYSIS_TIMEOUT_MS, maxRetries: 0 });
  } catch (err) {
    if (err instanceof Anthropic.APIConnectionTimeoutError) throw new AnalysisError('The analysis took too long.', 504, 'timeout');
    if (err instanceof Anthropic.RateLimitError) throw new AnalysisError('The analysis service is busy. Try again shortly.', 429, 'rate_limited');
    if (err instanceof Anthropic.AuthenticationError) throw new AnalysisError('Analysis service is misconfigured.', 503, 'auth');
    if (err instanceof Anthropic.APIError) {
      // Log the API's status and error type (never the key) so failures can be diagnosed in Netlify's function logs.
      console.error('claude api error', err.status, (err.error as { error?: { type?: string; message?: string } } | undefined)?.error?.type, err.message);
      throw new AnalysisError('Analysis service error.', 502, 'upstream');
    }
    throw err;
  }

  if (response?.stop_reason === 'refusal') throw new AnalysisError('The model declined to analyse this design.', 422, 'refusal');
  if (response?.stop_reason === 'max_tokens') throw new AnalysisError('The analysis was cut off.', 502, 'truncated');

  const text = (response?.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
  let parsed: z.infer<typeof OutputZ>;
  try {
    parsed = OutputZ.parse(JSON.parse(text));
  } catch {
    throw new AnalysisError('The analysis came back in an unexpected format.', 502, 'bad_output');
  }

  const set = (s: z.infer<typeof MatchSetZ>) => ({
    government: finishMatch(s.government),
    economy: finishMatch(s.economy),
    runnersUp: { government: s.runnersUp.government.map(finishMatch), economy: s.runnersUp.economy.map(finishMatch) },
  });
  return {
    source: 'claude',
    model: response?.model ?? MODEL,
    asDesigned: set(parsed.asDesigned),
    offworld: set(parsed.offworld),
    summary: parsed.summary,
    caveats: parsed.caveats,
    citations: parsed.treatiesCited.map(t => ({
      name: t.name,
      year: t.year || undefined,
      article: t.article || undefined,
      relevance: t.relevance,
    })),
  };
}
