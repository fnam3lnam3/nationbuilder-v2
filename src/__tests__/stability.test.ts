import { describe, it, expect } from 'vitest';
import {
  analyseStability, featureVector, forward, etaGradient, failureGradient, survivalAt, hazardAt,
  cumulativeHazard, expectedLifetime, medianLifetime, W, B, FEATURES, METRICS, TAU, KAPPA,
} from '../model/stability';
import { simpson, gamma, normInv, matVec, matTVec } from '../model/linalg';
import { getArchetypeTemplate } from '../utils/archetypeTemplates';
import { TEMPLATE_NATIONS } from '../utils/templateNations';
import { DEFAULT_ASSESSMENT } from '../utils/normalizeAssessment';
import { AssessmentData } from '../types';

const utopia = getArchetypeTemplate('utopia').assessmentData;
const dystopia = getArchetypeTemplate('dystopia').assessmentData;
const mars = getArchetypeTemplate('mars').assessmentData;
const base: AssessmentData = { ...DEFAULT_ASSESSMENT, location: 'Earth-based', politicalStructure: 'Representative democracy', economicModel: 'Regulated market', socialOrganization: ['Merit-based'] };

describe('linear algebra helpers', () => {
  it('matVec and matTVec agree with hand computation', () => {
    const A = [[1, 2, 3], [4, 5, 6]];
    expect(matVec(A, [1, 0, -1])).toEqual([-2, -2]);
    expect(matTVec(A, [1, -1])).toEqual([-3, -3, -3]);
  });
  it('gamma matches known values', () => {
    expect(gamma(1)).toBeCloseTo(1, 10);
    expect(gamma(5)).toBeCloseTo(24, 8);
    expect(gamma(0.5)).toBeCloseTo(Math.sqrt(Math.PI), 10);
  });
  it('normInv matches standard quantiles', () => {
    expect(normInv(0.5)).toBeCloseTo(0, 8);
    expect(normInv(0.975)).toBeCloseTo(1.959964, 5);
    expect(normInv(0.9)).toBeCloseTo(1.281552, 5);
  });
});

describe('model shape', () => {
  it('W is 6×16 and B has 6 entries', () => {
    expect(W.length).toBe(METRICS.length);
    W.forEach(r => expect(r.length).toBe(FEATURES.length));
    expect(B.length).toBe(METRICS.length);
  });
  it('features are all within [0,1]', () => {
    for (const d of [utopia, dystopia, mars, base, ...TEMPLATE_NATIONS.map(t => t.assessmentData)]) {
      for (const v of featureVector(d)) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });
  it('calibration: η = 0 gives S(25) = 0.65', () => {
    expect(survivalAt(25, 0)).toBeCloseTo(0.65, 10);
  });
});

describe('calculus', () => {
  it('closed-form expected lifetime equals ∫ S(t) dt', () => {
    for (const eta of [-1.5, -0.3, 0, 0.8, 2]) {
      // Substitute t = eᵘ (dt = eᵘ du) so Simpson copes with both the steep
      // start and the long tail.
      const numeric = simpson(u => survivalAt(Math.exp(u), eta) * Math.exp(u), -30, Math.log(200 * TAU), 200000);
      expect(numeric / expectedLifetime(eta)).toBeCloseTo(1, 3);
    }
  });
  it('hazard is the derivative of cumulative hazard', () => {
    const eta = 0.4, t = 17, h = 1e-5;
    const numeric = (cumulativeHazard(t + h, eta) - cumulativeHazard(t - h, eta)) / (2 * h);
    expect(hazardAt(t, eta)).toBeCloseTo(numeric, 8);
  });
  it('Λ(T) = ∫₀ᵀ h(t) dt', () => {
    const eta = -0.2, T = 40;
    const numeric = simpson(t => hazardAt(t, eta), 1e-9, T, 400000);
    expect(numeric).toBeCloseTo(cumulativeHazard(T, eta), 2);
  });
  it('median solves S(t) = ½', () => {
    for (const eta of [-1, 0, 1]) expect(survivalAt(medianLifetime(eta), eta)).toBeCloseTo(0.5, 10);
  });
  it('hazard decreases with age (κ < 1)', () => {
    expect(KAPPA).toBeLessThan(1);
    expect(hazardAt(5, 0)).toBeGreaterThan(hazardAt(50, 0));
  });
  it('analytic gradient of η matches finite differences', () => {
    for (const d of [utopia, dystopia, mars, base]) {
      const x = featureVector(d);
      const g = etaGradient(x);
      const h = 1e-6;
      x.forEach((_, j) => {
        const xp = [...x]; xp[j] += h;
        const xm = [...x]; xm[j] -= h;
        const num = (forward(xp).eta - forward(xm).eta) / (2 * h);
        expect(g[j]).toBeCloseTo(num, 6);
      });
    }
  });
  it('analytic gradient of P_fail(25) matches finite differences', () => {
    const x = featureVector(base);
    const g = failureGradient(x, 25);
    const h = 1e-6;
    const pf = (v: number[]) => 1 - survivalAt(25, forward(v).eta);
    x.forEach((_, j) => {
      const xp = [...x]; xp[j] += h;
      const xm = [...x]; xm[j] -= h;
      expect(g[j]).toBeCloseTo((pf(xp) - pf(xm)) / (2 * h), 6);
    });
  });
});

describe('probabilities', () => {
  it('are valid and survival is monotone in time', () => {
    for (const d of [utopia, dystopia, mars, base]) {
      const r = analyseStability(d);
      const s = [r.survival[10], r.survival[25], r.survival[50], r.survival[100]];
      s.forEach(v => { expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(1); });
      for (let i = 1; i < s.length; i++) expect(s[i]).toBeLessThan(s[i - 1]);
      expect(r.failure[25]).toBeCloseTo(1 - r.survival[25], 12);
      expect(r.survival25Interval[0]).toBeLessThanOrEqual(r.survival[25]);
      expect(r.survival25Interval[1]).toBeGreaterThanOrEqual(r.survival[25]);
      r.curve.forEach((p, i) => i && expect(p.survival).toBeLessThanOrEqual(r.curve[i - 1].survival));
    }
  });
});

describe('monotonicity (each selection moves odds the expected way)', () => {
  const s25 = (d: AssessmentData) => analyseStability(d).survival[25];
  it('more education, technology and resources raise survival', () => {
    expect(s25({ ...base, educationLevel: 9 })).toBeGreaterThan(s25({ ...base, educationLevel: 2 }));
    expect(s25({ ...base, technologyLevel: 9 })).toBeGreaterThan(s25({ ...base, technologyLevel: 2 }));
    expect(s25({ ...base, resources: 9 })).toBeGreaterThan(s25({ ...base, resources: 2 }));
  });
  it('rights protections raise survival, repressive powers lower it', () => {
    expect(s25({ ...base, legalFramework: ['Habeas corpus', 'Trial by peers'] })).toBeGreaterThan(s25(base));
    expect(s25({ ...base, legalFramework: ['Incarceration without being read your rights or told your charge'] })).toBeLessThan(s25(base));
  });
  it('environmental challenges and fragmentation lower survival', () => {
    expect(s25({ ...base, environmentalChallenges: ['Water scarcity', 'Natural disasters', 'Food insecurity'] })).toBeLessThan(s25(base));
    expect(s25({ ...base, languages: 12 })).toBeLessThan(s25(base));
  });
  it('an off-world habitat raises hazard, all else equal', () => {
    expect(s25({ ...base, location: 'Planetary colony' })).toBeLessThan(s25(base));
  });
});

describe('face validity against the built-in archive', () => {
  it('orders the archetypes: utopia > base > dystopia', () => {
    const u = analyseStability(utopia).survival[25];
    const b = analyseStability(base).survival[25];
    const d = analyseStability(dystopia).survival[25];
    expect(u).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(d);
  });
  it('modern democracies outlast absolutist and penal archetypes', () => {
    const get = (name: string) => analyseStability(TEMPLATE_NATIONS.find(t => t.name === name)!.assessmentData).survival[25];
    expect(get('Modern United States')).toBeGreaterThan(analyseStability(dystopia).survival[25]);
  });
  it('reports actionable drivers', () => {
    const r = analyseStability(dystopia);
    expect(r.topRisks.length).toBeGreaterThan(0);
    r.topRisks.forEach((d, i) => i && expect(d.effectIfImproved).toBeLessThanOrEqual(r.topRisks[i - 1].effectIfImproved));
  });
});
