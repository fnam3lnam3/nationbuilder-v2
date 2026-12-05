import { describe, it, expect, vi } from 'vitest';
import { matchHistorical, offworldVariant } from '../analysis/historicalMatch';
import { HISTORICAL_SYSTEMS } from '../data/historicalSystems';
import { normalizeAssessment } from '../utils/normalizeAssessment';
import { getHistoricalAnalysis } from '../lib/aiAnalysis';

const byId = (id: string) => HISTORICAL_SYSTEMS.find(s => s.id === id)!;

describe('historical reference set', () => {
  it('has unique ids and both Earth and off-world entries', () => {
    const ids = HISTORICAL_SYSTEMS.map(s => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(HISTORICAL_SYSTEMS.filter(s => s.offworldAnalogue).length).toBeGreaterThanOrEqual(5);
    expect(HISTORICAL_SYSTEMS.filter(s => !s.offworldAnalogue).length).toBeGreaterThanOrEqual(20);
  });
});

describe('offline matcher', () => {
  it('finds each Earth record as its own closest government and economy match', () => {
    // Self-match is the sanity check for a distance-based matcher. Profiles
    // that are near-duplicates may tie, so require the record in the top 3.
    for (const sys of HISTORICAL_SYSTEMS.filter(s => !s.offworldAnalogue)) {
      const a = matchHistorical(normalizeAssessment(sys.profile));
      const govTop = [a.asDesigned.government, ...a.asDesigned.runnersUp.government].map(m => m.id);
      const econTop = [a.asDesigned.economy, ...a.asDesigned.runnersUp.economy].map(m => m.id);
      expect(govTop, sys.id).toContain(sys.id);
      expect(econTop, sys.id).toContain(sys.id);
    }
  });

  it('matches a Soviet-style design to the USSR', () => {
    const a = matchHistorical(normalizeAssessment(byId('ussr').profile));
    expect(a.asDesigned.government.civilization).toBe('Soviet Union');
    expect(a.asDesigned.government.similarity).toBeGreaterThan(0.95);
  });

  it('only uses frontier analogues for the Mars version', () => {
    const a = matchHistorical(normalizeAssessment(byId('swiss').profile));
    const frontier = new Set(HISTORICAL_SYSTEMS.filter(s => s.offworldAnalogue).map(s => s.id));
    expect(frontier.has(a.offworld.government.id)).toBe(true);
    expect(frontier.has(a.offworld.economy.id)).toBe(true);
    expect(frontier.has(a.asDesigned.government.id)).toBe(false);
  });

  it('uses frontier analogues for the design itself when it is already off-world', () => {
    const a = matchHistorical(normalizeAssessment({ ...byId('swiss').profile, location: 'Planetary colony' }));
    expect(HISTORICAL_SYSTEMS.find(s => s.id === a.asDesigned.government.id)?.offworldAnalogue).toBe(true);
  });

  it('keeps similarity in [0,1] and explains the match', () => {
    const a = matchHistorical(normalizeAssessment({}));
    for (const m of [a.asDesigned.government, a.asDesigned.economy, a.offworld.government, a.offworld.economy]) {
      expect(m.similarity).toBeGreaterThanOrEqual(0);
      expect(m.similarity).toBeLessThanOrEqual(1);
      expect(m.reasoning.length).toBeGreaterThan(20);
    }
    expect(a.source).toBe('offline');
  });

  it('offworldVariant moves Earth designs to a planetary colony and leaves space designs alone', () => {
    expect(offworldVariant(normalizeAssessment({ location: 'Earth-based' })).location).toBe('Planetary colony');
    const space = 'Space station or space-traveling community';
    expect(offworldVariant(normalizeAssessment({ location: space })).location).toBe(space);
  });
});

describe('client fallback', () => {
  const design = normalizeAssessment(byId('athens').profile);

  it('falls back to the offline match when the endpoint fails', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('offline'));
    const a = await getHistoricalAnalysis(design, 'X', { fetchImpl: fetchImpl as any });
    expect(a.source).toBe('offline');
  });

  it('falls back when the endpoint returns HTML (static hosting)', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }));
    const a = await getHistoricalAnalysis(design, 'X', { fetchImpl: fetchImpl as any });
    expect(a.source).toBe('offline');
  });

  it('uses the server answer when it is well formed', async () => {
    const server = { ...matchHistorical(design), source: 'claude', model: 'claude-sonnet-5-5' };
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify(server), { status: 200, headers: { 'content-type': 'application/json' } }));
    const a = await getHistoricalAnalysis(design, 'X', { fetchImpl: fetchImpl as any });
    expect(a.source).toBe('claude');
    const [, init] = fetchImpl.mock.calls[0];
    expect(JSON.parse(init.body).assessment.politicalStructure).toBe('Direct democracy');
  });
});
