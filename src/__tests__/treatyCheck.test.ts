import { describe, it, expect, vi } from 'vitest';
import { TREATIES } from '../data/treaties';
import { findTreaty, checkAgainstRegistry, extractMentions, redTeamAnalysis, normalizeName, Reviewer } from '../analysis/treatyCheck';
import { matchHistorical } from '../analysis/historicalMatch';
import { normalizeAssessment } from '../utils/normalizeAssessment';

const base = () => matchHistorical(normalizeAssessment({}));
const withSummary = (summary: string) => ({ ...base(), summary });

describe('treaty registry', () => {
  it('has unique ids and no alias pointing at two instruments', () => {
    expect(new Set(TREATIES.map(t => t.id)).size).toBe(TREATIES.length);
    const owner = new Map<string, string>();
    for (const t of TREATIES) for (const n of [t.name, ...t.aliases]) {
      const k = normalizeName(n);
      expect(owner.get(k) ?? t.id, `${n} is shared`).toBe(t.id);
      owner.set(k, t.id);
    }
  });
  it('has plausible years', () => {
    for (const t of TREATIES) {
      expect(t.year).toBeGreaterThan(1200);
      expect(t.year).toBeLessThanOrEqual(2026);
      if (t.inForce) expect(t.inForce).toBeGreaterThanOrEqual(t.year);
    }
  });
});

describe('registry lookup', () => {
  it('matches names, aliases, acronyms and embedded names', () => {
    expect(findTreaty('Outer Space Treaty')?.id).toBe('outer-space-treaty');
    expect(findTreaty('the 1967 Outer Space Treaty')?.id).toBe('outer-space-treaty');
    expect(findTreaty('UNCLOS')?.id).toBe('unclos');
    expect(findTreaty('Kellogg-Briand Pact')?.id).toBe('kellogg-briand');
    expect(findTreaty('Treaty of Münster')?.id).toBe('westphalia');
    expect(findTreaty('Treaty of Munster')?.id).toBe('westphalia');
  });
  it('needs a year for ambiguous names', () => {
    expect(findTreaty('Treaty of Paris')).toBeUndefined();
    expect(findTreaty('Treaty of Paris', 1783)?.id).toBe('treaty-of-paris-1783');
    expect(findTreaty('Treaty of Paris', 1856)).toBeUndefined();
  });
  it('does not match invented instruments', () => {
    expect(findTreaty('Mars Sovereignty Treaty')).toBeUndefined();
    expect(findTreaty('Interplanetary Commerce Convention')).toBeUndefined();
  });
});

describe('checkAgainstRegistry', () => {
  it('verifies a correct citation', () => {
    const r = checkAgainstRegistry({ name: 'Outer Space Treaty', year: 1967, article: 'Article II' })!;
    expect(r.status).toBe('verified');
    expect(r.article).toBe('Article II');
  });
  it('accepts the entry-into-force year', () => {
    expect(checkAgainstRegistry({ name: 'ICCPR', year: 1976 })!.status).toBe('verified');
  });
  it('corrects a wrong year', () => {
    const r = checkAgainstRegistry({ name: 'Antarctic Treaty', year: 1972 })!;
    expect(r.status).toBe('corrected');
    expect(r.year).toBe(1959);
    expect(r.notes[0]).toMatch(/1972 to 1959/);
  });
  it('removes an article that does not exist', () => {
    const r = checkAgainstRegistry({ name: 'Outer Space Treaty', year: 1967, article: 'Article 42' })!;
    expect(r.status).toBe('corrected');
    expect(r.article).toBeUndefined();
  });
  it('says when an instrument is not a treaty', () => {
    expect(checkAgainstRegistry({ name: 'Artemis Accords', year: 2020 })!.notes.join(' ')).toMatch(/non-binding/);
    expect(checkAgainstRegistry({ name: 'Universal Declaration of Human Rights' })!.kind).toBe('declaration');
  });
});

describe('extractMentions', () => {
  it('finds treaty names in prose, with years', () => {
    const m = extractMentions('Under the 1967 Outer Space Treaty no state may claim Mars, unlike the Treaty of Tordesillas (1494).');
    const names = m.map(x => normalizeName(x.name));
    expect(names).toContain('outer space treaty');
    expect(m.find(x => /Tordesillas/.test(x.name))?.year).toBe(1494);
    expect(m.find(x => /Outer Space/.test(x.name))?.year).toBe(1967);
  });
  it('finds registry names without a keyword, and acronyms', () => {
    const names = extractMentions('Echoes Magna Carta and the UDHR.').map(x => x.name);
    expect(names).toEqual(expect.arrayContaining(['Magna Carta', 'UDHR']));
  });
  it('keeps long official names whole', () => {
    const m = extractMentions('Mining is barred by the Protocol on Environmental Protection to the Antarctic Treaty (1991).');
    expect(m).toHaveLength(1);
    expect(findTreaty(m[0].name, m[0].year)?.id).toBe('madrid-protocol');
    const c = extractMentions('See the Convention on the Rights of the Child and the Outer Space Treaty.');
    expect(c.map(x => findTreaty(x.name)?.id)).toEqual(['crc', 'outer-space-treaty']);
    const e = extractMentions('Inspired by the Convention for the Protection of Human Rights and Fundamental Freedoms.');
    expect(e.map(x => findTreaty(x.name)?.id)).toEqual(['echr']);
  });
  it('ignores bare keywords and lowercase uses', () => {
    expect(extractMentions('The Treaty was signed. An agreement among settlers.')).toEqual([]);
  });
});

describe('redTeamAnalysis', () => {
  it('keeps verified treaties and lists them', async () => {
    const a = await redTeamAnalysis(withSummary('On Mars the Outer Space Treaty (1967) forbids claims.'));
    expect(a.treaties?.map(t => t.id)).toEqual(['outer-space-treaty']);
    expect(a.summary).toContain('Outer Space Treaty');
    expect(a.citationReview?.reviewer).toBe('registry-only');
  });

  it('drops unverifiable structured citations', async () => {
    const a = await redTeamAnalysis(base(), [{ name: 'Mars Sovereignty Treaty', year: 2031 }]);
    expect(a.treaties).toEqual([]);
    expect(a.citationReview?.dropped[0].name).toBe('Mars Sovereignty Treaty');
  });

  it('flags unverified prose mentions when no reviewer can confirm them', async () => {
    const a = await redTeamAnalysis(withSummary('The colony follows the Olympus Mons Accords. It thrives.'));
    expect(a.summary).toContain('Olympus Mons Accords (citation unverified)');
    expect(a.citationReview?.flagged).toContain('Olympus Mons Accords');
  });

  it('removes sentences citing what the reviewer calls fabricated', async () => {
    const reviewer: Reviewer = vi.fn(async items => items.map((_c: unknown, index: number) => ({ index, verdict: 'fabricated' as const })));
    const a = await redTeamAnalysis(withSummary('Mars is free. The Olympus Mons Accords of 2031 bind it. It thrives.'), [], reviewer);
    expect(a.summary).toBe('Mars is free. It thrives.');
    expect(a.citationReview?.dropped[0].reason).toMatch(/could not find/);
  });

  it('only sends unknown citations to the reviewer, and accepts its confirmations', async () => {
    const reviewer = vi.fn<Reviewer>(async items => items.map((_c: unknown, index: number) => ({ index, verdict: 'verified' as const, correctName: 'Treaty of Utrecht', correctYear: 1713 })));
    const a = await redTeamAnalysis(withSummary('Like the Outer Space Treaty and the Treaty of Utrecht (1713).'), [], reviewer);
    expect(reviewer).toHaveBeenCalledTimes(1);
    expect(reviewer.mock.calls[0][0].map(c => c.name)).toEqual(['Treaty of Utrecht']);
    const utrecht = a.treaties?.find(t => t.name === 'Treaty of Utrecht');
    expect(utrecht?.status).toBe('ai-verified');
  });

  it('drops a citation when the reviewer errors (fails closed)', async () => {
    const reviewer: Reviewer = async () => { throw new Error('down'); };
    const a = await redTeamAnalysis(base(), [{ name: 'Phobos Compact', year: 2040 }], reviewer);
    expect(a.treaties).toEqual([]);
    expect(a.citationReview?.dropped).toHaveLength(1);
  });

  it('leaves non-citations alone when the reviewer says so', async () => {
    const reviewer: Reviewer = async items => items.map((_c: unknown, index: number) => ({ index, verdict: 'not_a_citation' as const }));
    const a = await redTeamAnalysis(withSummary('Drafted at a Constitutional Convention.'), [], reviewer);
    expect(a.summary).toBe('Drafted at a Constitutional Convention.');
  });

  it('corrects a wrong year in prose and reports it', async () => {
    const a = await redTeamAnalysis(withSummary('The 1972 Antarctic Treaty froze claims.'));
    expect(a.summary).toBe('The 1959 Antarctic Treaty froze claims.');
    expect(a.citationReview?.corrected[0].notes[0]).toMatch(/1972 to 1959/);
  });
});
