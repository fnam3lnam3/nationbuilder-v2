import { AssessmentData } from '../types';

/** The original option label had a typo; old saved nations still carry it. */
export const SPACE_LOCATION = 'Space station or space-traveling community';
const LEGACY_SPACE_LOCATION = 'Space station or space-traveling coommunity';

export const DEFAULT_ASSESSMENT: AssessmentData = {
  population: 1_000_000,
  territory: 50_000,
  resources: 5,
  climate: [],
  languages: 1,
  religiousDiversity: 3,
  educationLevel: 5,
  technologyLevel: 5,
  location: '',
  environmentalChallenges: [],
  economicModel: '',
  politicalStructure: '',
  socialOrganization: [],
  educationSystem: [],
  healthcare: [],
  security: [],
  resourceManagement: [],
  legalFramework: [],
};

const ARRAY_FIELDS = [
  'climate',
  'environmentalChallenges',
  'socialOrganization',
  'educationSystem',
  'healthcare',
  'security',
  'resourceManagement',
  'legalFramework',
] as const;

const clamp = (n: unknown, lo: number, hi: number, fallback: number) => {
  const v = typeof n === 'number' ? n : Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(hi, Math.max(lo, v));
};

/**
 * Coerce any stored / shared / partially-filled assessment into a valid
 * AssessmentData. Saved rows from older versions had string-valued
 * socialOrganization, missing arrays, and the misspelled space location;
 * each of those used to crash a render somewhere.
 */
export function normalizeAssessment(input: Partial<AssessmentData> | null | undefined): AssessmentData {
  const src: any = input ?? {};
  const out: any = { ...DEFAULT_ASSESSMENT, ...src };
  for (const f of ARRAY_FIELDS) {
    const v = src[f];
    out[f] = Array.isArray(v) ? v.filter((x: unknown) => typeof x === 'string') : typeof v === 'string' && v ? [v] : [];
  }
  out.population = Math.round(clamp(src.population, 1, 20_000_000_000, DEFAULT_ASSESSMENT.population));
  out.territory = Math.round(clamp(src.territory, 1, 900_000_000, DEFAULT_ASSESSMENT.territory));
  out.resources = clamp(src.resources, 1, 10, DEFAULT_ASSESSMENT.resources);
  out.languages = Math.round(clamp(src.languages, 1, 50, DEFAULT_ASSESSMENT.languages));
  out.religiousDiversity = clamp(src.religiousDiversity, 0, 10, DEFAULT_ASSESSMENT.religiousDiversity);
  out.educationLevel = clamp(src.educationLevel, 1, 10, DEFAULT_ASSESSMENT.educationLevel);
  out.technologyLevel = clamp(src.technologyLevel, 1, 10, DEFAULT_ASSESSMENT.technologyLevel);
  out.location = typeof src.location === 'string' ? src.location : '';
  if (out.location === LEGACY_SPACE_LOCATION) out.location = SPACE_LOCATION;
  out.economicModel = typeof src.economicModel === 'string' ? src.economicModel : '';
  out.politicalStructure = typeof src.politicalStructure === 'string' ? src.politicalStructure : '';
  return out as AssessmentData;
}

export const isOffworld = (location: string) =>
  location === 'Planetary colony' || location === SPACE_LOCATION || location === LEGACY_SPACE_LOCATION;
