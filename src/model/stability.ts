/**
 * Nation stability model: linear map + Weibull proportional-hazards survival.
 *
 * Full write-up with every weight and the derivations: docs/probability-model.md
 *
 *   x ∈ R¹⁶      feature vector built from the user's selections (each in [0,1])
 *   z = W x + b  six latent "capacity" scores (W is 6×16)
 *   m = σ(z)     the six dashboard metrics in (0,1), shown ×100
 *   η = βᵀ(m − ½·1) + γ·x_offworld          log hazard ratio
 *   Λ(t) = (t/τ)^κ · e^η                     cumulative hazard (Weibull, κ < 1)
 *   S(t) = exp(−Λ(t))                         P(no collapse by year t)
 *   P_fail(T) = 1 − S(T)
 *   E[T] = ∫₀^∞ S(t) dt = τ · e^(−η/κ) · Γ(1 + 1/κ)
 *   ∂P_fail(T)/∂x = S(T) · Λ(T) · ∂η/∂x,   ∂η/∂x = Wᵀ (β ⊙ σ′(z)) + γ·e_offworld
 *
 * "Failure" means regime collapse or constitutional rupture: the founding
 * order ends through revolution, coup, conquest, secession, state failure or
 * (off-world) loss of the settlement. It is not a forecast; it is a
 * transparent, monotone model whose every term can be inspected.
 */
import { AssessmentData } from '../types';
import { normalizeAssessment, isOffworld } from '../utils/normalizeAssessment';
import { withResolvedChoices } from '../utils/resolveChoices';
import { Mat, Vec, add, matVec, matTVec, hadamard, sigmoid, sigmoidPrime, gamma, normInv, dot } from './linalg';

// ---------------------------------------------------------------------------
// Features
// ---------------------------------------------------------------------------

export const FEATURES = [
  'populationScale',
  'resources',
  'education',
  'technology',
  'linguisticFragmentation',
  'religiousDiversity',
  'environmentalStress',
  'rightsProtections',
  'repression',
  'accountability',
  'politicalInclusion',
  'economicOpenness',
  'stateCapacity',
  'publicGoods',
  'socialMobility',
  'offworld',
] as const;
export type FeatureName = (typeof FEATURES)[number];

export const FEATURE_LABELS: Record<FeatureName, string> = {
  populationScale: 'Population size',
  resources: 'Resource richness',
  education: 'Education level',
  technology: 'Technology level',
  linguisticFragmentation: 'Number of languages',
  religiousDiversity: 'Religious diversity',
  environmentalStress: 'Environmental challenges',
  rightsProtections: 'Legal rights protections',
  repression: 'Repressive legal powers',
  accountability: 'Accountability mechanisms',
  politicalInclusion: 'Inclusiveness of the political system',
  economicOpenness: 'Openness of the economic model',
  stateCapacity: 'Security and resource-management capacity',
  publicGoods: 'Universal education and healthcare',
  socialMobility: 'Social mobility',
  offworld: 'Off-world / hostile habitat',
};

/** How inclusive / power-sharing each political structure is, 0..1. */
export const POLITICAL_INCLUSION: Record<string, number> = {
  'Direct democracy': 1.0,
  'Representative democracy': 0.95,
  'Constitutional monarchy': 0.8,
  'Socialism or Mutualism': 0.45,
  Populism: 0.35,
  'AI-run': 0.3,
  Monarchy: 0.2,
  Theocracy: 0.15,
  Fascism: 0.05,
  'Martial law/Anarchic': 0.0,
};

/** Degree of decentralised price/market coordination, 0..1. */
export const ECONOMIC_OPENNESS: Record<string, number> = {
  'Free market': 1.0,
  'Regulated market': 0.85,
  'Mixed system': 0.8,
  Georgism: 0.8,
  Distributism: 0.6,
  Dirigisme: 0.6,
  'Social Credit': 0.5,
  Corporatism: 0.4,
  'AI-managed': 0.35,
  Potlach: 0.3,
  Barter: 0.25,
  Communistic: 0.15,
  'Hydraulic despotism': 0.1,
  Colonialism: 0.15,
  Feudal: 0.1,
  Anarchy: 0.2,
};

const PROTECTIVE = ['Habeas corpus', 'Trial by peers', 'Sentencing by peers', 'Ability to appeal police actions', 'Ability to appeal judicial judgments'];
const REPRESSIVE: Record<string, number> = {
  'Incarceration without being read your rights or told your charge': 0.5,
  'Executive power as final authority': 0.3,
  'Capital punishment is available': 0.2,
};
const ACCOUNTABILITY = ['Punishment for graft', 'Referendum is available to remove an elected official', 'Referendum can make law', 'Ability to lobby lawmakers directly'];
const MOBILITY_UP = ['Merit-based', 'Knowledge-based', 'Ethical acts-based'];
const MOBILITY_DOWN = ['Caste heritage', 'Wealth-based', 'Seniority-based'];

const frac = (have: string[], of: string[]) => of.filter(x => have.includes(x)).length / of.length;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function featureVector(input: AssessmentData): Vec {
  const d = withResolvedChoices(normalizeAssessment(input));
  const up = MOBILITY_UP.filter(x => d.socialOrganization.includes(x)).length;
  const down = MOBILITY_DOWN.filter(x => d.socialOrganization.includes(x)).length;
  const habitat = isOffworld(d.location) ? 1 : d.location === 'Underwater' ? 0.6 : 0;
  const f: Record<FeatureName, number> = {
    populationScale: clamp01(Math.log10(Math.max(1, d.population)) / 10),
    resources: (d.resources - 1) / 9,
    education: (d.educationLevel - 1) / 9,
    technology: (d.technologyLevel - 1) / 9,
    linguisticFragmentation: 1 - 1 / Math.max(1, d.languages),
    religiousDiversity: d.religiousDiversity / 10,
    environmentalStress: clamp01(d.environmentalChallenges.length / 8),
    rightsProtections: frac(d.legalFramework, PROTECTIVE),
    repression: Object.entries(REPRESSIVE).reduce((s, [k, w]) => s + (d.legalFramework.includes(k) ? w : 0), 0),
    accountability: frac(d.legalFramework, ACCOUNTABILITY),
    politicalInclusion: POLITICAL_INCLUSION[d.politicalStructure] ?? 0.5,
    economicOpenness: ECONOMIC_OPENNESS[d.economicModel] ?? 0.5,
    stateCapacity: clamp01(0.5 * (d.security.length / 7) + 0.5 * (d.resourceManagement.length / 7)),
    publicGoods:
      0.4 * (d.educationSystem.includes('Universal public') ? 1 : 0) +
      0.4 * (d.healthcare.includes('Universal access') ? 1 : 0) +
      0.2 * (d.healthcare.includes('Preventive care') ? 1 : 0),
    socialMobility: up + down === 0 ? 0.5 : clamp01(0.5 + 0.5 * (up - down) / Math.max(up, down, 1)),
    offworld: habitat,
  };
  return FEATURES.map(k => f[k]);
}

// ---------------------------------------------------------------------------
// Linear map: features → six capacity scores
// ---------------------------------------------------------------------------

export const METRICS = ['resourceEfficiency', 'rightsProtection', 'adaptability', 'socialCohesion', 'economicGrowth', 'sustainability'] as const;
export type MetricName = (typeof METRICS)[number];

type Row = Partial<Record<FeatureName, number>>;
const ROWS: Record<MetricName, { bias: number; w: Row }> = {
  resourceEfficiency: { bias: -1.6, w: { resources: 1.5, technology: 1.5, education: 0.8, stateCapacity: 1.0, economicOpenness: 0.6, environmentalStress: -1.2, offworld: -0.8, populationScale: 0.2 } },
  rightsProtection: { bias: -2.0, w: { rightsProtections: 2.2, repression: -2.5, accountability: 1.2, politicalInclusion: 1.5, education: 0.6, publicGoods: 0.4 } },
  adaptability: { bias: -1.9, w: { technology: 1.6, education: 1.4, economicOpenness: 0.8, accountability: 0.6, politicalInclusion: 0.6, socialMobility: 0.8, repression: -0.6, populationScale: -0.3 } },
  socialCohesion: { bias: 0.9, w: { linguisticFragmentation: -1.4, religiousDiversity: -1.0, publicGoods: 0.9, socialMobility: 0.6, politicalInclusion: 0.5, repression: -0.7, environmentalStress: -0.6, populationScale: -0.5 } },
  economicGrowth: { bias: -1.7, w: { technology: 1.3, education: 1.2, economicOpenness: 1.3, resources: 0.6, rightsProtections: 0.4, repression: -0.5, stateCapacity: 0.5, environmentalStress: -0.6 } },
  sustainability: { bias: -0.6, w: { environmentalStress: -1.6, stateCapacity: 0.8, technology: 0.8, resources: 0.6, offworld: -1.0, accountability: 0.4, populationScale: -0.3 } },
};

/** W ∈ R^{6×16}, b ∈ R^6 — exported so tests and docs can inspect them. */
export const W: Mat = METRICS.map(m => FEATURES.map(f => ROWS[m].w[f] ?? 0));
export const B: Vec = METRICS.map(m => ROWS[m].bias);

// ---------------------------------------------------------------------------
// Hazard
// ---------------------------------------------------------------------------

/** Log-hazard weight per metric (negative: more capacity → lower hazard). */
export const BETA: Vec = [-0.9, -0.5, -0.7, -1.0, -0.6, -0.6];
/** Extra log-hazard for a hostile habitat (life support can fail outright). */
export const GAMMA_OFFWORLD = 0.9;
/** Weibull shape κ < 1: hazard falls as an order ages ("liability of newness"). */
export const KAPPA = 0.7;
/**
 * Weibull scale τ in years. Chosen so a nation with every metric at 50
 * (η = 0) has S(25) = 0.65, i.e. a 35% chance its founding order does not
 * survive 25 years.
 */
export const TAU = 25 / Math.pow(-Math.log(0.65), 1 / KAPPA);
/** Parameter uncertainty (std. dev.) used for the 80% interval: ±30% on each β, ±0.3 on γ. */
export const BETA_SD_FRACTION = 0.3;
export const GAMMA_SD = 0.3;

export const HORIZONS = [10, 25, 50, 100] as const;

export interface Driver {
  feature: FeatureName;
  label: string;
  /** ∂P_fail(25)/∂x_j · (current x_j or headroom): change in failure probability (percentage points) if this input moved to its best value. */
  effectIfImproved: number;
  /** Raw gradient ∂P_fail(25)/∂x_j. Negative = raising this input lowers failure risk. */
  gradient: number;
}

export interface StabilityResult {
  features: Record<FeatureName, number>;
  /** Six dashboard metrics on a 0–100 scale. */
  metrics: Record<MetricName, number>;
  eta: number;
  hazardRatio: number;
  survival: Record<(typeof HORIZONS)[number], number>;
  failure: Record<(typeof HORIZONS)[number], number>;
  /** 80% interval on P(survive 25 years) from parameter uncertainty (delta method). */
  survival25Interval: [number, number];
  expectedLifetimeYears: number;
  medianLifetimeYears: number;
  /** S(t) sampled every 5 years from 0 to 100, for the chart. */
  curve: Array<{ t: number; survival: number }>;
  /** Inputs whose improvement would cut the 25-year failure probability most. */
  topRisks: Driver[];
  /** Inputs currently doing the most to keep the nation alive. */
  topStrengths: Array<{ feature: FeatureName; label: string; contribution: number }>;
}

export const cumulativeHazard = (t: number, eta: number) => Math.pow(Math.max(0, t) / TAU, KAPPA) * Math.exp(eta);
export const survivalAt = (t: number, eta: number) => Math.exp(-cumulativeHazard(t, eta));
/** Instantaneous hazard h(t) = dΛ/dt = (κ/τ)(t/τ)^(κ−1) e^η. */
export const hazardAt = (t: number, eta: number) => (KAPPA / TAU) * Math.pow(t / TAU, KAPPA - 1) * Math.exp(eta);
/** E[T] = ∫₀^∞ S(t) dt = τ e^(−η/κ) Γ(1 + 1/κ). */
export const expectedLifetime = (eta: number) => TAU * Math.exp(-eta / KAPPA) * gamma(1 + 1 / KAPPA);
/** Solve S(t) = ½: t = τ e^(−η/κ) (ln 2)^(1/κ). */
export const medianLifetime = (eta: number) => TAU * Math.exp(-eta / KAPPA) * Math.pow(Math.LN2, 1 / KAPPA);

/** Forward pass. Exposed separately so tests can probe gradients. */
export function forward(x: Vec) {
  const z = add(matVec(W, x), B);
  const m = z.map(sigmoid);
  const offIdx = FEATURES.indexOf('offworld');
  const centred = m.map(v => v - 0.5);
  const eta = dot(BETA, centred) + GAMMA_OFFWORLD * x[offIdx];
  return { z, m, eta, centred };
}

/** ∂η/∂x = Wᵀ (β ⊙ σ′(z)) + γ e_offworld. */
export function etaGradient(x: Vec): Vec {
  const { z } = forward(x);
  const g = matTVec(W, hadamard(BETA, z.map(sigmoidPrime)));
  g[FEATURES.indexOf('offworld')] += GAMMA_OFFWORLD;
  return g;
}

/** ∂P_fail(T)/∂x = S(T) Λ(T) ∂η/∂x. */
export function failureGradient(x: Vec, T: number): Vec {
  const { eta } = forward(x);
  const L = cumulativeHazard(T, eta);
  const S = Math.exp(-L);
  return etaGradient(x).map(g => S * L * g);
}

export function analyseStability(input: AssessmentData): StabilityResult {
  const x = featureVector(input);
  const { m, eta, centred } = forward(x);

  const survival = Object.fromEntries(HORIZONS.map(h => [h, survivalAt(h, eta)])) as StabilityResult['survival'];
  const failure = Object.fromEntries(HORIZONS.map(h => [h, 1 - survivalAt(h, eta)])) as StabilityResult['failure'];

  // Delta method: η is linear in θ = (β, γ) with ∂η/∂θ = (m − ½, x_off).
  // Var(η) ≈ Σ_i (m_i − ½)² sd(β_i)² + x_off² sd(γ)².
  const offIdx = FEATURES.indexOf('offworld');
  const varEta =
    centred.reduce((s, c, i) => s + c * c * Math.pow(BETA_SD_FRACTION * BETA[i], 2), 0) + Math.pow(x[offIdx] * GAMMA_SD, 2);
  const zq = normInv(0.9); // two-sided 80%
  const sdEta = Math.sqrt(varEta);
  // S is decreasing in η, so the upper η bound gives the lower survival bound.
  const survival25Interval: [number, number] = [survivalAt(25, eta + zq * sdEta), survivalAt(25, eta - zq * sdEta)];

  // Drivers: first-order change in P_fail(25) if each input moved to its best end.
  const grad = failureGradient(x, 25);
  const drivers: Driver[] = FEATURES.map((f, j) => {
    const headroom = grad[j] < 0 ? 1 - x[j] : x[j]; // raise it if raising helps, else lower it
    return { feature: f, label: FEATURE_LABELS[f], gradient: grad[j], effectIfImproved: Math.abs(grad[j]) * headroom * 100 };
  });
  const topRisks = drivers
    .filter(d => d.effectIfImproved >= 0.5)
    .sort((a, b) => b.effectIfImproved - a.effectIfImproved)
    .slice(0, 4);

  // Strengths: how much each input currently lowers η relative to x_j = 0.5.
  const etaGrad = etaGradient(x);
  // Only "good" inputs (raising them lowers hazard) that are above midpoint;
  // listing the mere absence of a risk ("no off-world habitat") reads oddly.
  const topStrengths = FEATURES.map((f, j) => ({ feature: f, label: FEATURE_LABELS[f], contribution: -etaGrad[j] * (x[j] - 0.5), j }))
    .filter(s => etaGrad[s.j] < 0 && x[s.j] > 0.5 && s.contribution > 0.02)
    .map(({ feature, label, contribution }) => ({ feature, label, contribution }))
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, 4);

  return {
    features: Object.fromEntries(FEATURES.map((f, j) => [f, x[j]])) as Record<FeatureName, number>,
    metrics: Object.fromEntries(METRICS.map((k, i) => [k, Math.round(m[i] * 100)])) as Record<MetricName, number>,
    eta,
    hazardRatio: Math.exp(eta),
    survival,
    failure,
    survival25Interval,
    expectedLifetimeYears: expectedLifetime(eta),
    medianLifetimeYears: medianLifetime(eta),
    curve: Array.from({ length: 21 }, (_, i) => ({ t: i * 5, survival: survivalAt(i * 5, eta) })),
    topRisks,
    topStrengths,
  };
}
