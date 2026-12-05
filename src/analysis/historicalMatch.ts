import { AssessmentData } from '../types';
import { FEATURES, FEATURE_LABELS, FeatureName, featureVector } from '../model/stability';
import { normalizeAssessment } from '../utils/normalizeAssessment';
import { withResolvedChoices } from '../utils/resolveChoices';
import { HISTORICAL_SYSTEMS, HistoricalSystem } from '../data/historicalSystems';

/**
 * Offline historical matcher. Runs in the browser with no network, and is
 * also what the server falls back to when the Claude API is not configured.
 *
 * Similarity = 1 − weighted RMS distance over the 16 model features plus two
 * categorical terms (same political structure / same economic model). All
 * features are already scaled to [0, 1], so the result is in [0, 1].
 *
 * Government and economy are matched separately with different weights, so a
 * nation can resemble Athens politically and Venice economically.
 */

export type MatchKind = 'government' | 'economy';

export interface HistoricalMatch {
  id: string;
  civilization: string;
  period: string;
  system: string;
  similarity: number; // 0..1
  reasoning: string;
  parallels: string[];
  differences: string[];
}

export interface MatchSet {
  government: HistoricalMatch;
  economy: HistoricalMatch;
  runnersUp: { government: HistoricalMatch[]; economy: HistoricalMatch[] };
}

export interface HistoricalAnalysis {
  source: 'offline' | 'claude';
  model?: string;
  /** The nation as designed (Earth or off-world, whichever the user picked). */
  asDesigned: MatchSet;
  /** The same institutions placed on Mars / off-world: closest frontier analogue. */
  offworld: MatchSet;
  /** Short plain-English overview. */
  summary: string;
  caveats: string[];
  /** Treaties cited in the analysis, each checked before display (see treatyCheck.ts). */
  treaties?: import('./treatyCheck').CheckedCitation[];
  citationReview?: import('./treatyCheck').CitationReview;
}

const W_GOV: Partial<Record<FeatureName, number>> = {
  politicalInclusion: 4, rightsProtections: 3, repression: 3, accountability: 3,
  socialMobility: 2, stateCapacity: 1.5, populationScale: 1, religiousDiversity: 0.5,
  linguisticFragmentation: 0.5, education: 0.5, offworld: 1,
};
const W_ECON: Partial<Record<FeatureName, number>> = {
  economicOpenness: 4, resources: 2, publicGoods: 2.5, technology: 1.5, populationScale: 1.5,
  education: 1, socialMobility: 1.5, environmentalStress: 1, stateCapacity: 1, offworld: 1,
};
const LABEL_WEIGHT = 3;

const toFull = (p: Partial<AssessmentData>): AssessmentData => withResolvedChoices(normalizeAssessment(p));

const profileVectors = new Map<string, number[]>();
function vectorFor(sys: HistoricalSystem): number[] {
  let v = profileVectors.get(sys.id);
  if (!v) {
    v = featureVector(toFull(sys.profile));
    profileVectors.set(sys.id, v);
  }
  return v;
}

function weightedSimilarity(
  x: number[],
  y: number[],
  weights: Partial<Record<FeatureName, number>>,
  sameLabel: boolean,
): number {
  let num = 0;
  let den = 0;
  FEATURES.forEach((f, i) => {
    const w = weights[f] ?? 0;
    if (!w) return;
    num += w * (x[i] - y[i]) ** 2;
    den += w;
  });
  num += LABEL_WEIGHT * (sameLabel ? 0 : 1);
  den += LABEL_WEIGHT;
  return 1 - Math.sqrt(num / den);
}

function explain(
  kind: MatchKind,
  sys: HistoricalSystem,
  x: number[],
  weights: Partial<Record<FeatureName, number>>,
  sameLabel: boolean,
  similarity: number,
): HistoricalMatch {
  const y = vectorFor(sys);
  const diffs = FEATURES.map((f, i) => ({ f, w: weights[f] ?? 0, d: Math.abs(x[i] - y[i]) }))
    .filter(r => r.w > 0 && r.f !== 'offworld');
  const parallels = diffs
    .filter(r => r.d <= 0.15)
    .sort((a, b) => b.w - a.w)
    .slice(0, 3)
    .map(r => FEATURE_LABELS[r.f]);
  const differences = diffs
    .filter(r => r.d >= 0.35)
    .sort((a, b) => b.w * b.d - a.w * a.d)
    .slice(0, 3)
    .map(r => `${FEATURE_LABELS[r.f]} (${x[FEATURES.indexOf(r.f)] > y[FEATURES.indexOf(r.f)] ? 'higher' : 'lower'} in your nation)`);
  const label = kind === 'government' ? sys.profile.politicalStructure : sys.profile.economicModel;
  if (sameLabel && label) parallels.unshift(`Same ${kind === 'government' ? 'political structure' : 'economic model'} (${label})`);
  const system = kind === 'government' ? sys.government : sys.economy;
  const reasoning =
    `${sys.civilization} (${sys.period}): ${sys.summary} ` +
    (parallels.length ? `Closest on ${parallels.slice(0, 3).join(', ').toLowerCase()}.` : 'No single feature lines up closely; this is the least-distant match.');
  return {
    id: sys.id,
    civilization: sys.civilization,
    period: sys.period,
    system,
    similarity: Math.round(similarity * 100) / 100,
    reasoning,
    parallels,
    differences,
  };
}

function rank(kind: MatchKind, d: AssessmentData, pool: HistoricalSystem[]): HistoricalMatch[] {
  const x = featureVector(d);
  const weights = kind === 'government' ? W_GOV : W_ECON;
  return pool
    .map(sys => {
      const same = kind === 'government'
        ? sys.profile.politicalStructure === d.politicalStructure
        : sys.profile.economicModel === d.economicModel;
      return { sys, same, s: weightedSimilarity(x, vectorFor(sys), weights, same) };
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, 3)
    .map(r => explain(kind, r.sys, x, weights, r.same, r.s));
}

function matchSet(d: AssessmentData, pool: HistoricalSystem[]): MatchSet {
  const gov = rank('government', d, pool);
  const econ = rank('economy', d, pool);
  return { government: gov[0], economy: econ[0], runnersUp: { government: gov.slice(1), economy: econ.slice(1) } };
}

export const OFFWORLD_LOCATION = 'Planetary colony';

/** The user's design moved off-world (Mars): same institutions, hostile habitat. */
export function offworldVariant(input: AssessmentData): AssessmentData {
  const d = toFull(input);
  if (d.location === OFFWORLD_LOCATION || d.location.startsWith('Space station')) return d;
  return { ...d, location: OFFWORLD_LOCATION };
}

export function matchHistorical(input: AssessmentData): HistoricalAnalysis {
  const d = toFull(input);
  const designedOffworld = featureVector(d)[FEATURES.indexOf('offworld')] === 1;
  const earthPool = HISTORICAL_SYSTEMS.filter(s => !s.offworldAnalogue);
  const frontierPool = HISTORICAL_SYSTEMS.filter(s => s.offworldAnalogue);
  const asDesigned = matchSet(d, designedOffworld ? frontierPool : earthPool);
  const offworld = matchSet(offworldVariant(d), frontierPool);
  const g = asDesigned.government;
  const e = asDesigned.economy;
  const summary =
    `Politically your nation is closest to ${g.civilization} (${g.system.toLowerCase()}); ` +
    `economically to ${e.civilization} (${e.system.toLowerCase()}). ` +
    `Moved to Mars, its nearest historical analogue is ${offworld.government.civilization}.`;
  return {
    source: 'offline',
    asDesigned,
    offworld,
    summary,
    caveats: [
      'Offline match: a distance calculation over a curated set of about 35 historical systems, not a historian\'s judgement.',
      'Mars analogues are isolated, supply-dependent settlements on Earth or in orbit; no society has yet governed itself on another planet.',
    ],
  };
}
