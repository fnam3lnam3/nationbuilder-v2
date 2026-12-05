import Anthropic from '@anthropic-ai/sdk';
import type { Config } from '@netlify/functions';
import { RequestSchema, analyseWithClaude, AnalysisError, MessagesClient, TOTAL_BUDGET_MS } from '../lib/claudeAnalysis';
import { matchHistorical } from '../../src/analysis/historicalMatch';
import { redTeamAnalysis, Reviewer } from '../../src/analysis/treatyCheck';
import { makeClaudeReviewer } from '../lib/treatyRedTeam';
import type { AssessmentData } from '../../src/types';

/**
 * POST /api/analyze  { nationName?, assessment }
 *
 * With ANTHROPIC_API_KEY set: Claude analysis. Without it: the offline
 * matcher, so the feature degrades instead of breaking.
 */

const MAX_BODY_BYTES = 32_000;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

/**
 * Browsers send Origin on cross-site POSTs. Reject any that don't match the
 * host the request came in on, so other sites can't spend our Claude credits
 * through visitors' browsers. Requests without Origin (curl, scripts) are
 * left to the per-IP rate limit below.
 */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(req.url).host;
  } catch {
    return false;
  }
}

export function makeHandler(
  getClient: () => MessagesClient | null,
  getReviewer: (client: MessagesClient, deadline: number) => Reviewer = makeClaudeReviewer,
) {
  return async (req: Request): Promise<Response> => {
    const deadline = Date.now() + TOTAL_BUDGET_MS;
    if (req.method !== 'POST') return json(405, { error: 'POST only' });
    if (!sameOrigin(req)) return json(403, { error: 'Forbidden' });
    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) return json(413, { error: 'Request too large' });

    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return json(400, { error: 'Invalid JSON' });
    }
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) return json(400, { error: 'Invalid nation design' });

    const assessment = parsed.data.assessment as AssessmentData;
    const client = getClient();
    if (!client) return json(200, await redTeamAnalysis(matchHistorical(assessment)));

    try {
      const { citations, ...analysis } = await analyseWithClaude(client, assessment, parsed.data.nationName);
      // Every treaty is verified before it leaves the server.
      return json(200, await redTeamAnalysis(analysis, citations, getReviewer(client, deadline)));
    } catch (err) {
      const fallback = await redTeamAnalysis(matchHistorical(assessment));
      const reason = err instanceof AnalysisError ? err.code : 'error';
      if (!(err instanceof AnalysisError)) console.error('analyze failed', err);
      return json(200, { ...fallback, caveats: [`AI analysis unavailable (${reason}); showing the offline match.`, ...fallback.caveats] });
    }
  };
}

export default makeHandler(() => (process.env.ANTHROPIC_API_KEY ? new Anthropic() : null));

// Each request can make two Claude calls, so cap it per visitor: 5 requests a
// minute per IP on this domain. Netlify answers the rest with 429 before the
// function runs, and the browser falls back to the offline match.
export const config: Config = {
  path: '/api/analyze',
  method: 'POST',
  rateLimit: { windowSize: 60, windowLimit: 5, aggregateBy: ['ip', 'domain'] },
};
