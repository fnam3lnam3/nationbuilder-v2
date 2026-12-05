import { describe, it, expect } from 'vitest';
import { generateConstitution, constitutionToMarkdown, constitutionToText, assemblySize, institutionsFor } from '../constitution/generate';
import { validateConstitution } from '../constitution/validate';
import { POLITICAL_INCLUSION, ECONOMIC_OPENNESS } from '../model/stability';
import { normalizeAssessment, SPACE_LOCATION } from '../utils/normalizeAssessment';
import { UNCERTAIN_POLITICAL, UNCERTAIN_ECONOMIC } from '../utils/resolveChoices';
import { AssessmentData } from '../types';

const ALL_LEGAL = [
  'Habeas corpus', 'Trial by peers', 'Sentencing by peers', 'Ability to appeal police actions', 'Ability to appeal judicial judgments',
  'Ability to lobby lawmakers directly', 'Punishment for graft', 'Executive power as final authority', 'Capital punishment is available',
  'Incarceration without being read your rights or told your charge', 'Eligibility for holding elected roles is based upon more than age',
  'Referendum is available to remove an elected official', 'Referendum can make law',
];
const STRUCTURES = Object.keys(POLITICAL_INCLUSION);
const ECONOMIES = Object.keys(ECONOMIC_OPENNESS);
const design = (p: Partial<AssessmentData>) => normalizeAssessment(p);
const text = (p: Partial<AssessmentData>, name?: string) => {
  const k = generateConstitution(design(p), {}, name);
  return { k, all: constitutionToText(k) };
};

describe('every structure × economy × legal extreme passes validation', () => {
  for (const politicalStructure of STRUCTURES) {
    it(politicalStructure, () => {
      for (const economicModel of ECONOMIES) {
        for (const legalFramework of [[], ALL_LEGAL]) {
          for (const location of ['Earth-based', 'Planetary colony', 'Underwater']) {
            for (const population of [200, 50_000_000]) {
              const d = design({ politicalStructure, economicModel, legalFramework, location, population, socialOrganization: ['Caste heritage', 'Merit-based'], security: ['Intelligence services', 'Police force'] });
              const k = generateConstitution(d);
              expect(validateConstitution(k, d), `${politicalStructure}/${economicModel}/${legalFramework.length}/${location}/${population}`).toEqual([]);
            }
          }
        }
      }
    });
  }
});

describe('head of state follows the political structure', () => {
  it.each([
    ['Monarchy', 'Monarch'],
    ['Constitutional monarchy', 'Monarch'],
    ['Theocracy', 'Supreme Religious Leader'],
    ['Fascism', 'Leader of the Nation'],
    ['Representative democracy', 'President'],
    ['Direct democracy', 'Chair of the Executive Council'],
    ['AI-run', 'Chair of the Human Oversight Board'],
  ])('%s → %s', (politicalStructure, hos) => {
    const { k } = text({ politicalStructure });
    expect(k.institutions.headOfState).toBe(hos);
    expect(k.signatureBlock[0]).toBe(hos);
  });

  it('never gives an absolute monarchy a president or prime minister', () => {
    const { all } = text({ politicalStructure: 'Monarchy' });
    expect(all).not.toMatch(/\bPresident\b|Prime Minister|elected/);
  });

  it('only claims popular sovereignty in democracies', () => {
    expect(text({ politicalStructure: 'Fascism' }).all).not.toMatch(/power comes from the people/);
    expect(text({ politicalStructure: 'Representative democracy' }).all).toMatch(/power comes from the people/);
  });
});

describe('rights follow the choices exactly', () => {
  it('resolves habeas corpus vs detention without charge, and discloses it', () => {
    const { k, all } = text({ legalFramework: ['Habeas corpus', 'Incarceration without being read your rights or told your charge'] });
    expect(all).toMatch(/no more than 72 hours/);
    expect(all).not.toMatch(/may detain a person without first stating the charge/);
    expect(k.notes.find(n => n.severity === 'conflict')?.message).toMatch(/habeas corpus/);
  });

  it('allows detention without charge when habeas corpus is not chosen', () => {
    expect(text({ legalFramework: ['Incarceration without being read your rights or told your charge'] }).all).toMatch(/without first stating the charge/);
  });

  it('does not invent a death-penalty rule', () => {
    expect(text({ legalFramework: [] }).all).not.toMatch(/death penalty/i);
    expect(text({ legalFramework: ['Capital punishment is available'] }).all).toMatch(/death penalty may be imposed only/);
  });

  it('limits judicial review when the executive is final, and says so', () => {
    const { k, all } = text({ politicalStructure: 'Representative democracy', legalFramework: ['Executive power as final authority', 'Ability to appeal judicial judgments'] });
    expect(all).toMatch(/except executive decisions on national security/);
    expect(k.notes.some(n => n.severity === 'tension')).toBe(true);
  });

  it('uses jury trial only when chosen', () => {
    expect(text({ legalFramework: ['Trial by peers'] }).all).toMatch(/jury of their peers/);
    expect(text({ legalFramework: [] }).all).not.toMatch(/jury/);
  });

  it('turns caste into a ceremonial status in democracies only', () => {
    expect(text({ politicalStructure: 'Representative democracy', socialOrganization: ['Caste heritage'] }).all).toMatch(/no legal privilege/);
    expect(text({ politicalStructure: 'Monarchy', socialOrganization: ['Caste heritage'] }).all).toMatch(/Social rank is inherited/);
  });
});

describe('scale and numbers', () => {
  it('sizes the assembly by the cube-root law, odd and clamped', () => {
    expect(assemblySize(1_000_000)).toBe(101);
    expect(assemblySize(10)).toBe(5);
    expect(assemblySize(1e10)).toBe(601);
    for (const p of [500, 9_000, 3e6, 3e8]) expect(assemblySize(p) % 2).toBe(1);
  });
  it('uses a bicameral parliament only for large democracies', () => {
    expect(institutionsFor('Representative democracy', 1_000_000).legislature).toMatch(/single-chamber/);
    expect(institutionsFor('Representative democracy', 20_000_000).legislature).toMatch(/two chambers/);
  });
  it('lets a small direct democracy meet in person', () => {
    expect(text({ politicalStructure: 'Direct democracy', population: 2_000 }).all).toMatch(/Every adult citizen may attend/);
    expect(text({ politicalStructure: 'Direct democracy', population: 2_000_000 }).all).toMatch(/chosen by lot/);
  });
  it('sets petition thresholds at 2% of the population', () => {
    expect(text({ population: 1_000_000, legalFramework: ['Referendum can make law'] }).all).toMatch(/20,000 citizens may propose a law/);
  });
});

describe('uncertain choices', () => {
  it('drafts on the recommendation and says so', () => {
    const { k, all } = text({ politicalStructure: UNCERTAIN_POLITICAL, economicModel: UNCERTAIN_ECONOMIC });
    expect(all).not.toMatch(/Uncertain/);
    expect(k.basis.recommended).toHaveLength(2);
    expect(k.notes[0].message).toMatch(/recommend/);
  });
});

describe('off-world and seabed articles cite only verified treaties', () => {
  it('cites the Outer Space Treaty correctly for a Mars colony', () => {
    const { k, all } = text({ location: 'Planetary colony' }, 'Ares');
    expect(all).toMatch(/claims no sovereignty over the celestial body/);
    expect(all).toMatch(/Outer Space Treaty, 1967, Article II\)/);
    expect(k.citations.length).toBeGreaterThanOrEqual(4);
    expect(k.citations.every(c => c.status === 'verified')).toBe(true);
    expect(k.citations.map(c => c.article)).toEqual(expect.arrayContaining(['Article II', 'Article VI', 'Article VIII', 'Article IX']));
  });
  it('treats space stations as off-world', () => {
    expect(text({ location: SPACE_LOCATION }).k.articles.some(a => a.id === 'beyond-earth')).toBe(true);
  });
  it('cites UNCLOS for seabed settlements and nothing for Earth', () => {
    expect(text({ location: 'Underwater' }).all).toMatch(/Law of the Sea, 1982, Articles 136 and 137/);
    expect(text({ location: 'Earth-based' }).k.citations).toEqual([]);
  });
});

describe('custom policies and export', () => {
  it('includes user policies as labelled provisions, trimmed', () => {
    const k = generateConstitution(design({}), { ethical: '  Do   no harm.  ', economic: '' });
    const add = k.articles.find(a => a.id === 'additional')!;
    expect(add.clauses.map(c => c.text)).toEqual(['Ethical framework: Do no harm.']);
  });
  it('exports markdown and text with every article', () => {
    const k = generateConstitution(design({ location: 'Planetary colony', legalFramework: ['Habeas corpus', 'Incarceration without being read your rights or told your charge'] }), {}, 'Ares');
    const md = constitutionToMarkdown(k);
    expect(md.startsWith('# Constitution of Ares')).toBe(true);
    for (const a of k.articles) expect(md).toContain(`## Article ${a.number}. ${a.title}`);
    expect(md).toContain('### Drafting notes');
    expect(md).toContain('## Treaties referred to');
    const txt = constitutionToText(k);
    expect(txt).not.toMatch(/^#/m);
    expect(txt).not.toContain('**');
  });
});
