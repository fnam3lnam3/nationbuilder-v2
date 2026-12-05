import { describe, it, expect } from 'vitest';
import { encodeSharePayload, decodeSharePayload, buildShareUrl, parseSharedParam } from '../utils/shareUtils';
import { normalizeAssessment, SPACE_LOCATION } from '../utils/normalizeAssessment';
import { resolveChoices, UNCERTAIN_POLITICAL, UNCERTAIN_ECONOMIC } from '../utils/resolveChoices';
import { getArchetypeTemplate } from '../utils/archetypeTemplates';

describe('share links', () => {
  it('round-trips non-Latin names (btoa used to throw)', () => {
    const payload = { name: 'Ísland 新国家 🚀', n: 1 };
    expect(decodeSharePayload(encodeSharePayload(payload))).toEqual(payload);
  });

  it('produces URL-safe output', () => {
    const enc = encodeSharePayload({ s: '???>>>~~~'.repeat(20) });
    expect(enc).not.toMatch(/[+/=]/);
  });

  it('builds and parses a share URL', () => {
    const url = buildShareUrl('https://nationbuilder.pro', { name: 'Test', assessmentData: getArchetypeTemplate('utopia').assessmentData });
    const shared = new URL(url).searchParams.get('shared')!;
    expect(parseSharedParam(shared)?.name).toBe('Test');
  });

  it('rejects garbage', () => {
    expect(parseSharedParam('not-base64!!')).toBeNull();
    expect(parseSharedParam(encodeSharePayload({ hello: 1 }))).toBeNull();
  });
});

describe('normalizeAssessment', () => {
  it('fills missing arrays and coerces legacy string fields', () => {
    const n = normalizeAssessment({ socialOrganization: 'Individualism' as any, population: '500' as any });
    expect(n.socialOrganization).toEqual(['Individualism']);
    expect(n.healthcare).toEqual([]);
    expect(n.population).toBe(500);
  });

  it('clamps out-of-range numbers', () => {
    const n = normalizeAssessment({ educationLevel: 99, resources: -4, territory: 0 });
    expect(n.educationLevel).toBe(10);
    expect(n.resources).toBe(1);
    expect(n.territory).toBe(1);
  });

  it('fixes the legacy misspelled location', () => {
    expect(normalizeAssessment({ location: 'Space station or space-traveling coommunity' }).location).toBe(SPACE_LOCATION);
  });
});

describe('resolveChoices', () => {
  it('replaces "uncertain" picks with concrete systems', () => {
    const d = { ...getArchetypeTemplate('utopia').assessmentData, politicalStructure: UNCERTAIN_POLITICAL, economicModel: UNCERTAIN_ECONOMIC };
    const r = resolveChoices(d);
    expect(r.politicalWasRecommended).toBe(true);
    expect(r.economicWasRecommended).toBe(true);
    expect(r.politicalStructure).not.toMatch(/uncertain/i);
    expect(r.economicModel).not.toMatch(/uncertain/i);
  });

  it('leaves explicit picks alone', () => {
    const d = getArchetypeTemplate('utopia').assessmentData;
    expect(resolveChoices(d).politicalStructure).toBe(d.politicalStructure);
  });
});
