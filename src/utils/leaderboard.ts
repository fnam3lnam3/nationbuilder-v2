import { SavedNation, AssessmentData } from '../types';
import { localNations } from '../lib/localNations';
import { TEMPLATE_NATIONS } from './templateNations';
import { ARCHETYPE_NATIONS } from './archetypeNations';
import { ARCHETYPE_TEMPLATES } from './archetypeTemplates';
import { normalizeAssessment, isOffworld } from './normalizeAssessment';
import { supabase, isBackendConfigured } from '../lib/supabase';


export interface LeaderboardEntry {
  id: string;
  name: string;
  username: string;
  score: number;
  assessmentData: AssessmentData;
  customPolicies?: any;
  createdAt: Date;
  category: LeaderboardCategory;
  /** Where the entry came from: built-in historical archive, this device, or the online board. */
  source: 'archive' | 'device' | 'online';
}

export type LeaderboardCategory = 'utopian' | 'dystopian' | 'martian';
export type Leaderboards = Record<LeaderboardCategory, LeaderboardEntry[]>;

// Scoring algorithms for different categories
export const calculateUtopianScore = (data: AssessmentData): number => {
  let score = 0;
  
  // High education and technology levels
  score += data.educationLevel * 10;
  score += data.technologyLevel * 10;
  
  // Abundant resources
  score += data.resources * 8;
  
  // Democratic governance
  if (data.politicalStructure === 'Direct democracy' || data.politicalStructure === 'Representative democracy') {
    score += 50;
  }
  
  // Universal systems
  if (data.educationSystem.includes('Universal public')) score += 30;
  if (data.healthcare.includes('Universal access')) score += 30;
  
  // Environmental sustainability
  if (data.environmentalChallenges.length <= 2) score += 40;
  
  // Social harmony indicators
  if (data.languages <= 3) score += 20;
  if (data.religiousDiversity <= 5) score += 20;
  
  // Legal framework
  if (data.legalFramework.includes('Habeas corpus')) score += 15;
  if (data.legalFramework.includes('Trial by peers')) score += 15;
  
  return Math.min(1000, score); // Cap at 1000
};

export const calculateDystopianScore = (data: AssessmentData): number => {
  let score = 0;
  
  // Authoritarian governance
  if (data.politicalStructure === 'Fascism' || data.politicalStructure === 'Martial law/Anarchic') {
    score += 100;
  }
  
  // Resource scarcity
  score += (10 - data.resources) * 15;
  
  // Environmental challenges
  score += data.environmentalChallenges.length * 20;
  
  // Low education/technology (creates dependency)
  if (data.educationLevel <= 4) score += 50;
  if (data.technologyLevel >= 8) score += 30; // High tech can enable surveillance
  
  // Social control indicators
  if (data.legalFramework.includes('Executive power as final authority')) score += 40;
  if (data.legalFramework.includes('Incarceration without being read your rights or told your charge')) score += 60;
  if (data.legalFramework.includes('Capital punishment is available')) score += 20;
  
  // Lack of rights
  if (!data.legalFramework.includes('Habeas corpus')) score += 30;
  if (!data.legalFramework.includes('Ability to appeal judicial judgments')) score += 25;
  
  // Economic control
  if (data.economicModel === 'Communistic' || data.economicModel === 'AI-managed') score += 40;
  
  return Math.min(1000, score);
};

export const calculateMartianScore = (data: AssessmentData): number => {
  let score = 0;
  
  // Space-based location
  if (data.location === 'Space station or space-traveling community') {
    score += 200;
  } else if (data.location === 'Planetary colony') {
    score += 150;
  }
  
  // High technology requirement
  score += data.technologyLevel * 15;
  
  // Resource management critical
  if (data.resourceManagement.includes('Water management')) score += 30;
  if (data.resourceManagement.includes('Energy distribution')) score += 30;
  if (data.resourceManagement.includes('Food security')) score += 30;
  
  // Environmental challenges typical of Mars
  if (data.environmentalChallenges.includes('harsh climate')) score += 40;
  if (data.environmentalChallenges.includes('Limited space')) score += 30;
  if (data.environmentalChallenges.includes('High radiation')) score += 50;
  
  // Small population (typical of colonies)
  if (data.population <= 1000000) score += 50;
  
  // Advanced healthcare needed
  if (data.healthcare.includes('Research-based medicine')) score += 25;
  if (data.healthcare.includes('Emergency response')) score += 25;
  
  // Education for survival
  if (data.educationLevel >= 7) score += 40;
  
  // Cooperative social organization
  if (Array.isArray(data.socialOrganization) && data.socialOrganization.includes('Communalism')) {
    score += 30;
  }
  
  return Math.min(1000, score);
};

export type CandidateNation = Omit<LeaderboardEntry, 'score' | 'category'>;

/** Scores on each board's own scale (each capped at 1000). */
export function scoreAll(data: AssessmentData): Record<LeaderboardCategory, number> {
  return {
    utopian: calculateUtopianScore(data),
    dystopian: calculateDystopianScore(data),
    martian: calculateMartianScore(data),
  };
}

/**
 * Put each nation on exactly one board, then rank each board.
 *
 * Fixes three bugs in the old version:
 *  - every nation was ranked on BOTH the utopian and the dystopian board, so
 *    the same nation could be "#1 utopia" and "#1 dystopia" at once;
 *  - the Mars board used a separate query path that ignored the category the
 *    nation had just been assigned;
 *  - Earth nations could win the Mars board on technology alone.
 *
 * Rule: off-world nations (planetary colony / space station) go to Mars
 * Pioneers. Earth-bound and other nations go to whichever of Utopian or
 * Dystopian they score higher on. Ties go to Utopian. Sort is by score, then
 * name, so the order is stable.
 */
export function rankLeaderboards(nations: CandidateNation[], limit: number): Leaderboards {
  const boards: Leaderboards = { utopian: [], dystopian: [], martian: [] };
  const seen = new Set<string>();
  for (const n of nations) {
    if (seen.has(n.id)) continue;
    seen.add(n.id);
    const data = normalizeAssessment(n.assessmentData);
    const scores = scoreAll(data);
    let category: LeaderboardCategory;
    if (isOffworld(data.location)) category = 'martian';
    else category = scores.dystopian > scores.utopian ? 'dystopian' : 'utopian';
    boards[category].push({ ...n, assessmentData: data, category, score: scores[category] });
  }
  for (const key of Object.keys(boards) as LeaderboardCategory[]) {
    boards[key] = boards[key]
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
      .slice(0, limit);
  }
  return boards;
}

const ARCHIVE_USER = 'Nationbuilder Archive';

/** Built-in historical and archetype nations so the boards are never empty. */
export function archiveNations(): CandidateNation[] {
  const seenNames = new Set<string>();
  const out: CandidateNation[] = [];
  const add = (id: string, name: string, assessmentData: AssessmentData, customPolicies: any) => {
    if (seenNames.has(name)) return;
    seenNames.add(name);
    out.push({ id, name, username: ARCHIVE_USER, assessmentData, customPolicies, createdAt: new Date(0), source: 'archive' });
  };
  TEMPLATE_NATIONS.forEach((t, i) => add(`archive-template-${i}`, t.name, t.assessmentData, t.customPolicies));
  ARCHETYPE_NATIONS.forEach(a => add(`archive-${a.id}`, a.name, a.assessmentData, a.customPolicies));
  Object.values(ARCHETYPE_TEMPLATES).forEach(a => add(`archive-tpl-${a.id}`, a.name, a.assessmentData, {}));
  return out;
}

function deviceNations(): CandidateNation[] {
  return localNations
    .list()
    .filter(n => n.onLeaderboard)
    .map(n => ({
      id: n.id,
      name: n.name,
      username: n.ownerName?.trim() || 'You (this device)',
      assessmentData: n.assessmentData,
      customPolicies: n.customPolicies,
      createdAt: n.createdAt,
      source: 'device' as const,
    }));
}

/**
 * Opted-in nations from the online board. Reads through a SECURITY DEFINER
 * function (see migration 20261204000000_fix_leaderboards.sql) because row
 * level security only lets a user read their OWN saved_nations rows: the old
 * direct table query returned nothing for everyone else's nations, which is
 * why the boards were empty even before the database went away.
 */
async function onlineNations(limit: number): Promise<CandidateNation[]> {
  if (!isBackendConfigured || !supabase) return [];
  try {
    const { data, error } = await supabase.rpc('get_leaderboard_nations', { p_limit: limit });
    if (error) throw error;
    return (data || []).map((row: any) => ({
      id: row.id,
      name: row.name,
      username: row.username || 'Anonymous',
      assessmentData: normalizeAssessment(row.assessment_data),
      customPolicies: row.custom_policies || {},
      createdAt: new Date(row.created_at),
      source: 'online' as const,
    }));
  } catch (error) {
    console.warn('Online leaderboard unavailable; showing archive and device nations only.', error);
    return [];
  }
}

export async function getLeaderboards(limit = 5): Promise<Leaderboards> {
  const online = await onlineNations(500);
  return rankLeaderboards([...online, ...deviceNations(), ...archiveNations()], limit);
}

/** Kept for existing callers. */
export const getLeaderboardEntries = () => getLeaderboards(5);
export const getExpandedLeaderboardEntries = () => getLeaderboards(30);

/** Where each of the given nations currently sits on the boards (top 30). */
export async function getPositions(nationIds: string[]): Promise<Array<{ id: string; category: LeaderboardCategory; rank: number; score: number }>> {
  const boards = await getLeaderboards(30);
  const wanted = new Set(nationIds);
  const out: Array<{ id: string; category: LeaderboardCategory; rank: number; score: number }> = [];
  for (const category of Object.keys(boards) as LeaderboardCategory[]) {
    boards[category].forEach((e, i) => {
      if (wanted.has(e.id)) out.push({ id: e.id, category, rank: i + 1, score: e.score });
    });
  }
  return out;
}

export const getNationById = async (nationId: string): Promise<SavedNation | null> => {
  const archived = archiveNations().find(n => n.id === nationId);
  if (archived) {
    return {
      id: archived.id,
      name: archived.name,
      assessmentData: normalizeAssessment(archived.assessmentData),
      customPolicies: archived.customPolicies,
      createdAt: archived.createdAt,
    };
  }
  const local = localNations.get(nationId);
  if (local) return local;
  if (!isBackendConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.rpc('get_leaderboard_nation', { p_nation_id: nationId });
    const row = Array.isArray(data) ? data[0] : data;
    if (error || !row) return null;
    return {
      id: row.id,
      name: row.name,
      assessmentData: normalizeAssessment(row.assessment_data),
      customPolicies: row.custom_policies || {},
      createdAt: new Date(row.created_at),
    };
  } catch (error) {
    console.error('Error fetching nation by ID:', error);
    return null;
  }
};
