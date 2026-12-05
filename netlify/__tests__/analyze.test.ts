import { describe, it, expect, vi } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import { makeHandler, sameOrigin, config } from '../functions/analyze';
import { analyseWithClaude, MODEL, OUTPUT_JSON_SCHEMA, buildUserMessage, AnalysisError, ANALYSIS_TIMEOUT_MS } from '../lib/claudeAnalysis';
import { makeClaudeReviewer } from '../lib/treatyRedTeam';
import { normalizeAssessment } from '../../src/utils/normalizeAssessment';

const match = (civ: string) => ({
  civilization: civ,
  period: '1–2',
  system: `${civ} system`,
  similarity: 0.8,
  reasoning: `Because of your inputs, ${civ}.`,
  parallels: ['a'],
  differences: ['b'],
});
const set = (g: string, e: string) => ({ government: match(g), economy: match(e), runnersUp: { government: [match('R1')], economy: [match('R2')] } });
const goodOutput = { asDesigned: set('Athens', 'Venice'), offworld: set('Plymouth Colony', 'Jamestown colony'), summary: 'S', caveats: ['C'] };

const fakeClient = (resp: any) => {
  const create = vi.fn().mockImplementation(async () => (resp instanceof Error ? Promise.reject(resp) : resp));
  return { client: { beta: { messages: { create } } }, create };
};
const ok = (out: unknown, extra: Record<string, unknown> = {}) => ({
  model: MODEL,
  stop_reason: 'end_turn',
  content: [{ type: 'text', text: JSON.stringify(out) }],
  ...extra,
});
const design = normalizeAssessment({ politicalStructure: 'Direct democracy', economicModel: 'Free market' });

describe('analyseWithClaude (mocked client, no network)', () => {
  it('sends latest Sonnet, low effort, structured output and fallbacks', async () => {
    const { client, create } = fakeClient(ok(goodOutput));
    await analyseWithClaude(client, design, 'Testland');
    const body = create.mock.calls[0][0];
    expect(body.model).toBe('claude-sonnet-5-5');
    expect(body.output_config.effort).toBe('low');
    expect(body.output_config.format).toEqual({ type: 'json_schema', schema: OUTPUT_JSON_SCHEMA });
    expect(body.fallbacks).toBe('default');
    expect(body.betas).toContain('server-side-fallback-2026-07-01');
    expect(body.messages).toHaveLength(1);
    expect(body.messages[0].role).toBe('user'); // no assistant prefill
    expect(body.messages[0].content).toContain('Testland');
    expect(body.system).toMatch(/Mars/);
  });

  it('maps the reply into the shared shape and clamps similarity', async () => {
    const out = structuredClone(goodOutput);
    out.asDesigned.government.similarity = 1.7;
    const { client } = fakeClient(ok(out));
    const a = await analyseWithClaude(client, design);
    expect(a.source).toBe('claude');
    expect(a.asDesigned.government.similarity).toBe(1);
    expect(a.asDesigned.government.id).toBe('athens');
    expect(a.offworld.government.civilization).toBe('Plymouth Colony');
  });

  it('rejects refusals, truncation and malformed output', async () => {
    await expect(analyseWithClaude(fakeClient(ok(goodOutput, { stop_reason: 'refusal' })).client, design)).rejects.toMatchObject({ code: 'refusal' });
    await expect(analyseWithClaude(fakeClient(ok(goodOutput, { stop_reason: 'max_tokens' })).client, design)).rejects.toMatchObject({ code: 'truncated' });
    await expect(analyseWithClaude(fakeClient(ok({ nope: 1 })).client, design)).rejects.toMatchObject({ code: 'bad_output' });
  });

  it('turns SDK errors into typed analysis errors', async () => {
    const err = new Anthropic.RateLimitError(429, { type: 'error' }, 'slow down', new Headers());
    await expect(analyseWithClaude(fakeClient(err).client, design)).rejects.toBeInstanceOf(AnalysisError);
  });

  it('caps the analysis call in time and reports a timeout', async () => {
    const { client, create } = fakeClient(ok(goodOutput));
    await analyseWithClaude(client, design);
    expect(create.mock.calls[0][1]).toEqual({ timeout: ANALYSIS_TIMEOUT_MS, maxRetries: 0 });
    const timeout = new Anthropic.APIConnectionTimeoutError();
    await expect(analyseWithClaude(fakeClient(timeout).client, design)).rejects.toMatchObject({ code: 'timeout' });
  });

  it('skips the treaty review when the deadline is too close (fail closed)', async () => {
    const { client, create } = fakeClient(ok({ verdicts: [] }));
    const review = makeClaudeReviewer(client, Date.now() + 1000);
    await expect(review([{ name: 'Outer Space Treaty', year: 1967 }])).rejects.toThrow();
    expect(create).not.toHaveBeenCalled();
    const roomy = makeClaudeReviewer(client, Date.now() + 20_000);
    await roomy([{ name: 'Outer Space Treaty', year: 1967 }]);
    expect(create.mock.calls[0][1].timeout).toBeGreaterThan(15_000);
    expect(create.mock.calls[0][1].maxRetries).toBe(0);
  });

  it('includes the design, reference records and Mars variant in the prompt', () => {
    const msg = buildUserMessage(design, 'N');
    expect(msg).toContain('<nation_design>');
    expect(msg).toContain('<reference_records>');
    expect(msg).toContain('Planetary colony');
    expect(msg).toContain('Republic of Venice');
  });
});

describe('POST /api/analyze handler', () => {
  const post = (body: unknown) => new Request('http://x/api/analyze', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });

  it('uses the offline matcher when no API key is configured', async () => {
    const res = await makeHandler(() => null)(post({ assessment: design }));
    expect(res.status).toBe(200);
    expect((await res.json()).source).toBe('offline');
  });

  it('returns the Claude analysis when configured', async () => {
    const res = await makeHandler(() => fakeClient(ok(goodOutput)).client)(post({ nationName: 'N', assessment: design }));
    expect((await res.json()).source).toBe('claude');
  });

  it('degrades to offline with a caveat when Claude fails', async () => {
    const res = await makeHandler(() => fakeClient(ok(goodOutput, { stop_reason: 'refusal' })).client)(post({ assessment: design }));
    const data = await res.json();
    expect(data.source).toBe('offline');
    expect(data.caveats[0]).toMatch(/refusal/);
  });

  it('validates method, size and shape', async () => {
    const h = makeHandler(() => null);
    expect((await h(new Request('http://x', { method: 'GET' }))).status).toBe(405);
    expect((await h(post('{bad'))).status).toBe(400);
    expect((await h(post({ assessment: { population: 'lots' } }))).status).toBe(400);
    expect((await h(post('x'.repeat(40_000)))).status).toBe(413);
  });
});

describe('treaty red-team in the API', () => {
  const post = (body: unknown) => new Request('http://x/api/analyze', { method: 'POST', body: JSON.stringify(body) });

  it('verifies structured citations and drops invented ones before responding', async () => {
    const out = {
      ...goodOutput,
      summary: 'On Mars it would sit under the Outer Space Treaty. The Ares Charter Treaty of 2040 would govern it.',
      treatiesCited: [
        { name: 'Outer Space Treaty', year: 1967, article: 'Article II', relevance: 'No national appropriation.' },
        { name: 'Ares Charter Treaty', year: 2040, article: '', relevance: 'Invented.' },
      ],
    };
    const { client } = fakeClient(ok(out));
    const reviewer = vi.fn(async (items: any[]) => items.map((_: any, index: number) => ({ index, verdict: 'fabricated' as const })));
    const res = await makeHandler(() => client, () => reviewer)(post({ assessment: design }));
    const data = await res.json();
    expect(data.treaties.map((t: any) => t.name)).toEqual(['Outer Space Treaty']);
    expect(data.citationReview.dropped.map((d: any) => d.name)).toContain('Ares Charter Treaty');
    expect(data.summary).not.toContain('Ares');
    expect(reviewer).toHaveBeenCalledTimes(1);
  });
});

describe('Claude reviewer', () => {
  it('asks Sonnet with a strict schema and keeps only in-range verdicts', async () => {
    const { makeClaudeReviewer } = await import('../lib/treatyRedTeam');
    const { client, create } = fakeClient({
      stop_reason: 'end_turn',
      content: [{ type: 'text', text: JSON.stringify({ verdicts: [{ index: 0, verdict: 'verified', correctName: 'Treaty of Utrecht', correctYear: 1713, note: '' }, { index: 9, verdict: 'verified', correctName: '', correctYear: 0, note: '' }] }) }],
    });
    const v = await makeClaudeReviewer(client)([{ name: 'Treaty of Utrecht', year: 1713 }]);
    expect(v).toHaveLength(1);
    expect(create.mock.calls[0][0].model).toBe('claude-sonnet-5-5');
    expect(create.mock.calls[0][0].output_config.format.schema.properties.verdicts).toBeDefined();
  });
  it('returns no confirmations on refusal', async () => {
    const { makeClaudeReviewer } = await import('../lib/treatyRedTeam');
    const { client } = fakeClient({ stop_reason: 'refusal', content: [] });
    expect(await makeClaudeReviewer(client)([{ name: 'X Treaty' }])).toEqual([]);
  });
});


describe('abuse limits', () => {
  const req = (origin?: string) =>
    new Request('https://nationbuilder.pro/api/analyze', {
      method: 'POST',
      headers: origin ? { origin } : {},
      body: '{}',
    });

  it('allows same-site and no-Origin requests', () => {
    expect(sameOrigin(req('https://nationbuilder.pro'))).toBe(true);
    expect(sameOrigin(req())).toBe(true);
  });

  it('rejects other sites', async () => {
    expect(sameOrigin(req('https://evil.example'))).toBe(false);
    expect(sameOrigin(req('not a url'))).toBe(false);
    const res = await makeHandler(() => null)(req('https://evil.example'));
    expect(res.status).toBe(403);
  });

  it('is rate limited per IP', () => {
    expect(config.rateLimit).toEqual({ windowSize: 60, windowLimit: 5, aggregateBy: ['ip', 'domain'] });
  });
});
