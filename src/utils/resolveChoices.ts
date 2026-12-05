import { AssessmentData } from '../types';

export const UNCERTAIN_POLITICAL = 'Uncertain. You recommend!';
export const UNCERTAIN_ECONOMIC = 'Uncertain. You pick!';

/**
 * The form offers "Uncertain. You recommend!" / "Uncertain. You pick!" but
 * nothing downstream handled them: the constitution literally read
 * "The nation shall be governed through uncertain. you recommend!".
 * Resolve them to a concrete recommendation from the other inputs.
 */
export function recommendPolitical(d: AssessmentData): string {
  if (d.population < 20_000 && d.educationLevel >= 6) return 'Direct democracy';
  if (d.educationLevel >= 6 && d.technologyLevel >= 5) return 'Representative democracy';
  if (d.environmentalChallenges.length >= 5 && d.resources <= 3) return 'Constitutional monarchy';
  return 'Representative democracy';
}

export function recommendEconomic(d: AssessmentData): string {
  if (d.population < 5_000 && d.socialOrganization.includes('Communalism')) return 'Distributism';
  if (d.resources <= 3 && d.environmentalChallenges.length >= 4) return 'Dirigisme';
  if (d.technologyLevel >= 8 && d.educationLevel >= 7) return 'Mixed system';
  if (d.resources >= 8 && d.technologyLevel <= 5) return 'Georgism';
  return 'Regulated market';
}

export interface ResolvedChoices {
  politicalStructure: string;
  economicModel: string;
  politicalWasRecommended: boolean;
  economicWasRecommended: boolean;
}

export function resolveChoices(d: AssessmentData): ResolvedChoices {
  const politicalWasRecommended = !d.politicalStructure || d.politicalStructure === UNCERTAIN_POLITICAL;
  const economicWasRecommended = !d.economicModel || d.economicModel === UNCERTAIN_ECONOMIC;
  return {
    politicalStructure: politicalWasRecommended ? recommendPolitical(d) : d.politicalStructure,
    economicModel: economicWasRecommended ? recommendEconomic(d) : d.economicModel,
    politicalWasRecommended,
    economicWasRecommended,
  };
}

/** Assessment with the "uncertain" picks replaced by concrete recommendations. */
export function withResolvedChoices(d: AssessmentData): AssessmentData {
  const r = resolveChoices(d);
  return { ...d, politicalStructure: r.politicalStructure, economicModel: r.economicModel };
}
