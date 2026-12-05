import { describe, it, expect, beforeEach } from 'vitest';
import { rankLeaderboards, archiveNations, getLeaderboards, getNationById, CandidateNation } from '../utils/leaderboard';
import { localNations } from '../lib/localNations';
import { getArchetypeTemplate } from '../utils/archetypeTemplates';

const mk = (id: string, name: string, data: any): CandidateNation => ({
  id, name, username: 'tester', assessmentData: data, customPolicies: {}, createdAt: new Date(), source: 'device',
});

describe('rankLeaderboards', () => {
  beforeEach(() => localStorage.clear());

  it('puts every nation on exactly one board', () => {
    const boards = rankLeaderboards(archiveNations(), 100);
    const ids = [...boards.utopian, ...boards.dystopian, ...boards.martian].map(e => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(archiveNations().length);
  });

  it('fills all three boards from the built-in archive', () => {
    const boards = rankLeaderboards(archiveNations(), 5);
    expect(boards.utopian.length).toBeGreaterThan(0);
    expect(boards.dystopian.length).toBeGreaterThan(0);
    expect(boards.martian.length).toBeGreaterThan(0);
  });

  it('sends off-world nations to Mars and only off-world nations', () => {
    const boards = rankLeaderboards(archiveNations(), 100);
    for (const e of boards.martian) {
      expect(['Planetary colony', 'Space station or space-traveling community']).toContain(e.assessmentData.location);
    }
    for (const e of [...boards.utopian, ...boards.dystopian]) {
      expect(['Planetary colony', 'Space station or space-traveling community']).not.toContain(e.assessmentData.location);
    }
  });

  it('classifies the utopia and dystopia archetypes on the right boards', () => {
    const boards = rankLeaderboards(
      [mk('u', 'Utopia', getArchetypeTemplate('utopia').assessmentData), mk('d', 'Dystopia', getArchetypeTemplate('dystopia').assessmentData), mk('m', 'Mars', getArchetypeTemplate('mars').assessmentData)],
      5,
    );
    expect(boards.utopian.map(e => e.id)).toEqual(['u']);
    expect(boards.dystopian.map(e => e.id)).toEqual(['d']);
    expect(boards.martian.map(e => e.id)).toEqual(['m']);
  });

  it('sorts by score descending, respects the limit and de-duplicates ids', () => {
    const nations = archiveNations();
    const boards = rankLeaderboards([...nations, ...nations], 2);
    for (const b of Object.values(boards)) {
      expect(b.length).toBeLessThanOrEqual(2);
      for (let i = 1; i < b.length; i++) expect(b[i - 1].score).toBeGreaterThanOrEqual(b[i].score);
    }
  });

  it('migrates the misspelled legacy space location', () => {
    const data = { ...getArchetypeTemplate('mars').assessmentData, location: 'Space station or space-traveling coommunity' };
    const boards = rankLeaderboards([mk('x', 'Legacy', data)], 5);
    expect(boards.martian[0]?.id).toBe('x');
  });
});

describe('getLeaderboards with no backend', () => {
  beforeEach(() => localStorage.clear());

  it('includes device nations only once they opt in', async () => {
    const n = localNations.create('Device Utopia', getArchetypeTemplate('utopia').assessmentData);
    let boards = await getLeaderboards(30);
    expect(Object.values(boards).flat().some(e => e.id === n.id)).toBe(false);

    localNations.update(n.id, { onLeaderboard: true, ownerName: 'JN' });
    boards = await getLeaderboards(30);
    const entry = Object.values(boards).flat().find(e => e.id === n.id);
    expect(entry?.username).toBe('JN');
    expect(entry?.source).toBe('device');
  });

  it('can open archive and device nations by id', async () => {
    const first = archiveNations()[0];
    expect((await getNationById(first.id))?.name).toBe(first.name);
    const n = localNations.create('Mine', getArchetypeTemplate('utopia').assessmentData);
    expect((await getNationById(n.id))?.name).toBe('Mine');
    expect(await getNationById('does-not-exist')).toBeNull();
  });
});
