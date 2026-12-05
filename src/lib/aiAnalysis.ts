import { AssessmentData } from '../types';
import { matchHistorical, HistoricalAnalysis } from '../analysis/historicalMatch';
import { redTeamAnalysis } from '../analysis/treatyCheck';

/**
 * Ask the server for the Claude analysis; fall back to the in-browser
 * matcher if the endpoint is missing (local dev, static hosting), slow, or
 * returns something unexpected. Never throws.
 */
export async function getHistoricalAnalysis(
  assessment: AssessmentData,
  nationName?: string,
  opts: { endpoint?: string; timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<HistoricalAnalysis> {
  const { endpoint = '/api/analyze', timeoutMs = 45_000, fetchImpl = globalThis.fetch } = opts;
  const offline = () => redTeamAnalysis(matchHistorical(assessment));
  if (!fetchImpl) return offline();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ nationName, assessment }),
      signal: ctrl.signal,
    });
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('application/json')) return offline();
    const data = (await res.json()) as HistoricalAnalysis;
    if (!data?.asDesigned?.government || !data?.offworld?.government) return offline();
    // The server already verified treaties; anything that skipped that step is checked here.
    return data.citationReview ? data : redTeamAnalysis(data);
  } catch {
    return offline();
  } finally {
    clearTimeout(timer);
  }
}
