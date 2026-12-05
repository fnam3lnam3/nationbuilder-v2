import { AssessmentData } from '../types';
import { SPACE_LOCATION, isOffworld } from '../utils/normalizeAssessment';
import { UNCERTAIN_POLITICAL, UNCERTAIN_ECONOMIC } from '../utils/resolveChoices';

/**
 * One definition of every intake question, used by both the guided chat and
 * the classic form, so the two can never drift apart.
 *
 * Question design notes:
 *  - Place comes first: it changes the wording of later questions (a Mars
 *    colony has "habitat area", not "territory") and hides ones that do not
 *    apply (climate on a space station).
 *  - Huge ranges (population, area) are asked as orders of magnitude, which
 *    is how people actually think about them, with an exact number allowed.
 *  - 1–10 scales are asked as five described levels instead of a bare slider,
 *    so "7 out of 10 education" means the same thing to everyone.
 */

export type FieldKey = keyof AssessmentData;

export interface Choice {
  value: string | number;
  label: string;
  hint?: string;
}

interface Base {
  id: string;
  field: FieldKey;
  step: number; // classic-form step (1..5)
  /** Chat wording; may depend on earlier answers. */
  prompt: (d: AssessmentData) => string;
  /** Short label for the form and the review screen. */
  label: (d: AssessmentData) => string;
  help?: string;
  required?: boolean;
  /** Hide the question when it does not apply. */
  when?: (d: AssessmentData) => boolean;
}

export interface SingleQuestion extends Base { kind: 'single'; choices: Choice[] }
export interface MultiQuestion extends Base { kind: 'multi'; choices: Choice[]; min?: number }
/** A 1–10 scale asked as described levels. */
export interface LevelQuestion extends Base { kind: 'level'; choices: Choice[] }
/** Small integer counts. */
export interface CountQuestion extends Base { kind: 'count'; choices: Choice[]; min: number; max: number }
/** Values spanning many orders of magnitude. */
export interface MagnitudeQuestion extends Base { kind: 'magnitude'; choices: Choice[]; min: number; max: number; unit: (d: AssessmentData) => string }

export type Question = SingleQuestion | MultiQuestion | LevelQuestion | CountQuestion | MagnitudeQuestion;

export const STEP_TITLES = ['Place', 'People', 'Government', 'Rights & justice', 'Services'];

const offworld = (d: AssessmentData) => isOffworld(d.location);
const inSpace = (d: AssessmentData) => d.location === SPACE_LOCATION;
const virtual = (d: AssessmentData) => d.location === 'Virtual/Digital';

export const QUESTIONS: Question[] = [
  // ---------------- Step 1: Place ----------------
  {
    id: 'location', field: 'location', step: 1, kind: 'single', required: true,
    prompt: () => 'Let\'s found a nation. Where will it be?',
    label: () => 'Location',
    choices: [
      { value: 'Earth-based', label: 'On Earth' },
      { value: 'Underwater', label: 'Under the sea' },
      { value: 'Planetary colony', label: 'On another planet', hint: 'e.g. a Mars colony' },
      { value: SPACE_LOCATION, label: 'In space', hint: 'a station or ship' },
      { value: 'Virtual/Digital', label: 'Online only' },
    ],
  },
  {
    id: 'territory', field: 'territory', step: 1, kind: 'magnitude', min: 1, max: 900_000_000,
    prompt: d => (offworld(d) ? 'How much habitat area will you have?' : virtual(d) ? 'Roughly how big is its shared space, as an area?' : 'How much land will it have?'),
    label: d => (offworld(d) ? 'Habitat area' : 'Territory'),
    help: 'For scale: Singapore is about 730 km², the UK about 240,000 km², the USA about 9.8 million km².',
    unit: () => 'km²',
    choices: [
      { value: 1, label: '1 km²', hint: 'a village or habitat' },
      { value: 100, label: '100 km²', hint: 'a small town' },
      { value: 10_000, label: '10,000 km²', hint: 'about Lebanon' },
      { value: 250_000, label: '250,000 km²', hint: 'about the UK' },
      { value: 2_000_000, label: '2 million km²', hint: 'about Mexico' },
      { value: 10_000_000, label: '10 million km²', hint: 'about the USA' },
    ],
  },
  {
    id: 'climate', field: 'climate', step: 1, kind: 'multi',
    prompt: () => 'What is the land like? Pick any that apply.',
    label: () => 'Climate and terrain',
    when: d => !inSpace(d) && !virtual(d),
    choices: ['Temperate', 'Tropical', 'Arid', 'Arctic', 'Coastal', 'Landlocked', 'Landlocked with Navigable River'].map(v => ({ value: v, label: v })),
  },
  {
    id: 'resources', field: 'resources', step: 1, kind: 'level',
    prompt: d => (offworld(d) ? 'How self-sufficient can the settlement be with local resources?' : 'How rich in natural resources is it?'),
    label: () => 'Natural resources',
    choices: [
      { value: 1, label: 'Almost nothing', hint: 'must import nearly everything' },
      { value: 3, label: 'Scarce' },
      { value: 5, label: 'Enough to get by' },
      { value: 7, label: 'Plentiful' },
      { value: 10, label: 'Abundant', hint: 'large surplus to trade' },
    ],
  },
  {
    id: 'environmentalChallenges', field: 'environmentalChallenges', step: 1, kind: 'multi',
    prompt: () => 'Which environmental problems will it face? Pick any, or none.',
    label: () => 'Environmental challenges',
    choices: ['Polluted agricultural lands', 'Polluted urban lands', 'Water scarcity', 'Air quality issues', 'High radiation', 'Climate instability', 'Natural disasters', 'Limited space', 'Energy scarcity', 'harsh climate', 'Food insecurity'].map(v => ({
      value: v,
      label: v.charAt(0).toUpperCase() + v.slice(1),
    })),
  },

  // ---------------- Step 2: People ----------------
  {
    id: 'population', field: 'population', step: 2, kind: 'magnitude', min: 1, max: 10_000_000_000,
    prompt: () => 'How many people will live there?',
    label: () => 'Population',
    help: 'Pick the nearest size or type an exact number.',
    unit: () => 'people',
    choices: [
      { value: 100, label: '100', hint: 'a crew or band' },
      { value: 10_000, label: '10,000', hint: 'a town' },
      { value: 1_000_000, label: '1 million', hint: 'a city-state' },
      { value: 10_000_000, label: '10 million', hint: 'like Sweden' },
      { value: 100_000_000, label: '100 million', hint: 'like Egypt' },
      { value: 1_000_000_000, label: '1 billion', hint: 'like India' },
    ],
  },
  {
    id: 'languages', field: 'languages', step: 2, kind: 'count', min: 1, max: 50,
    prompt: () => 'How many main languages will people speak?',
    label: () => 'Languages',
    choices: [1, 2, 3, 5, 10, 20].map(n => ({ value: n, label: String(n) })),
  },
  {
    id: 'religiousDiversity', field: 'religiousDiversity', step: 2, kind: 'count', min: 0, max: 10,
    prompt: () => 'How many major religions or belief systems will there be?',
    label: () => 'Major religions',
    choices: [0, 1, 2, 3, 5, 10].map(n => ({ value: n, label: n === 0 ? 'None' : String(n) })),
  },
  {
    id: 'educationLevel', field: 'educationLevel', step: 2, kind: 'level',
    prompt: () => 'How educated are people when the nation starts?',
    label: () => 'Education level',
    choices: [
      { value: 2, label: 'Mostly unschooled' },
      { value: 4, label: 'Basic literacy' },
      { value: 6, label: 'Secondary school is normal' },
      { value: 8, label: 'University is common' },
      { value: 10, label: 'World-leading' },
    ],
  },
  {
    id: 'technologyLevel', field: 'technologyLevel', step: 2, kind: 'level',
    prompt: () => 'How advanced is its technology?',
    label: () => 'Technology level',
    choices: [
      { value: 2, label: 'Pre-industrial' },
      { value: 4, label: 'Industrial' },
      { value: 6, label: 'Modern' },
      { value: 8, label: 'Cutting-edge' },
      { value: 10, label: 'Beyond today\'s' },
    ],
  },
  {
    id: 'socialOrganization', field: 'socialOrganization', step: 2, kind: 'multi', required: true, min: 1,
    prompt: () => 'How do people get ahead in this society? Pick at least one.',
    label: () => 'How people get ahead',
    choices: [
      { value: 'Merit-based', label: 'Merit', hint: 'open competition' },
      { value: 'Knowledge-based', label: 'Expertise' },
      { value: 'Ethical acts-based', label: 'Good deeds' },
      { value: 'Seniority-based', label: 'Age and seniority' },
      { value: 'Wealth-based', label: 'Wealth' },
      { value: 'Caste heritage', label: 'Birth (caste)' },
      { value: 'Individualism', label: 'Everyone for themselves', hint: 'individualism' },
      { value: 'Communalism', label: 'Together as a community', hint: 'communalism' },
    ],
  },

  // ---------------- Step 3: Government ----------------
  {
    id: 'politicalStructure', field: 'politicalStructure', step: 3, kind: 'single', required: true,
    prompt: () => 'Who holds power?',
    label: () => 'Political structure',
    choices: [
      { value: 'Direct democracy', label: 'Direct democracy', hint: 'citizens vote on laws' },
      { value: 'Representative democracy', label: 'Representative democracy', hint: 'citizens elect lawmakers' },
      { value: 'Constitutional monarchy', label: 'Constitutional monarchy', hint: 'ceremonial monarch, elected parliament' },
      { value: 'Monarchy', label: 'Monarchy', hint: 'a ruler by birth' },
      { value: 'Theocracy', label: 'Theocracy', hint: 'religious leaders rule' },
      { value: 'Socialism or Mutualism', label: 'Council socialism', hint: 'workers\' and local councils' },
      { value: 'Populism', label: 'Strong elected president' },
      { value: 'Fascism', label: 'Single-party dictatorship' },
      { value: 'AI-run', label: 'AI-run', hint: 'AI administers, humans oversee' },
      { value: 'Martial law/Anarchic', label: 'Military rule' },
      { value: UNCERTAIN_POLITICAL, label: 'Not sure, recommend one' },
    ],
  },
  {
    id: 'economicModel', field: 'economicModel', step: 3, kind: 'single', required: true,
    prompt: () => 'How will the economy work?',
    label: () => 'Economic model',
    choices: [
      { value: 'Free market', label: 'Free market' },
      { value: 'Regulated market', label: 'Regulated market' },
      { value: 'Mixed system', label: 'Mixed', hint: 'private firms plus public utilities' },
      { value: 'Dirigisme', label: 'State-directed', hint: 'the state steers investment' },
      { value: 'Georgism', label: 'Land-value tax', hint: 'Georgism' },
      { value: 'Distributism', label: 'Widely spread ownership', hint: 'Distributism' },
      { value: 'Social Credit', label: 'Citizens\' dividend', hint: 'Social Credit' },
      { value: 'Corporatism', label: 'Corporatism', hint: 'sectors bargain with the state' },
      { value: 'Communistic', label: 'Common ownership', hint: 'central plan' },
      { value: 'AI-managed', label: 'AI-planned' },
      { value: 'Barter', label: 'Barter' },
      { value: 'Potlach', label: 'Gift economy', hint: 'potlatch' },
      { value: 'Feudal', label: 'Feudal' },
      { value: 'Colonialism', label: 'Chartered colony', hint: 'run for a founding power' },
      { value: 'Hydraulic despotism', label: 'State controls water and land' },
      { value: 'Anarchy', label: 'No central economy' },
      { value: UNCERTAIN_ECONOMIC, label: 'Not sure, pick one' },
    ],
  },

  // ---------------- Step 4: Rights & justice ----------------
  {
    id: 'legalFramework', field: 'legalFramework', step: 4, kind: 'multi',
    prompt: () => 'Which of these rights and powers should exist? Pick any.',
    label: () => 'Rights and powers',
    help: 'Some combinations conflict. The constitution will tell you how it resolved them.',
    choices: [
      { value: 'Habeas corpus', label: 'No detention without a judge', hint: 'habeas corpus' },
      { value: 'Trial by peers', label: 'Jury trials' },
      { value: 'Sentencing by peers', label: 'Citizens help decide sentences' },
      { value: 'Ability to appeal judicial judgments', label: 'Right to appeal court rulings' },
      { value: 'Ability to appeal police actions', label: 'Independent police complaints' },
      { value: 'Punishment for graft', label: 'Anti-corruption agency' },
      { value: 'Ability to lobby lawmakers directly', label: 'Lobby lawmakers directly' },
      { value: 'Referendum can make law', label: 'Citizens can make laws by vote' },
      { value: 'Referendum is available to remove an elected official', label: 'Citizens can recall officials' },
      { value: 'Eligibility for holding elected roles is based upon more than age', label: 'Qualifications to hold office' },
      { value: 'Executive power as final authority', label: 'Executive has the final word' },
      { value: 'Capital punishment is available', label: 'Death penalty' },
      { value: 'Incarceration without being read your rights or told your charge', label: 'Detention without stating the charge' },
    ],
  },
  {
    id: 'security', field: 'security', step: 4, kind: 'multi',
    prompt: () => 'What security services will it have?',
    label: () => 'Security',
    choices: ['Professional military', 'Citizen militia', 'Police force', 'Border security', 'Cybersecurity', 'Intelligence services', 'Emergency response'].map(v => ({ value: v, label: v })),
  },

  // ---------------- Step 5: Services ----------------
  {
    id: 'educationSystem', field: 'educationSystem', step: 5, kind: 'multi',
    prompt: () => 'How will children be educated?',
    label: () => 'Education system',
    choices: [
      { value: 'Universal public', label: 'Free public schools' },
      { value: 'Private', label: 'Private schools' },
      { value: 'Apprenticeship under a master', label: 'Apprenticeships' },
      { value: 'Virtual-remote', label: 'Remote learning' },
    ],
  },
  {
    id: 'healthcare', field: 'healthcare', step: 5, kind: 'multi',
    prompt: () => 'How will health care work?',
    label: () => 'Health care',
    choices: [
      { value: 'Universal access', label: 'Free for everyone' },
      { value: 'Privatized payment', label: 'Pay privately or insure' },
      { value: 'Preventive care', label: 'Public health and prevention' },
      { value: 'Mental-health services', label: 'Mental health care' },
      { value: 'Emergency response', label: 'Emergency care' },
      { value: 'Research-based medicine', label: 'Evidence-based only' },
      { value: 'Cultural medicine', label: 'Traditional medicine allowed' },
    ],
  },
  {
    id: 'resourceManagement', field: 'resourceManagement', step: 5, kind: 'multi',
    prompt: () => 'Which essentials will the state manage?',
    label: () => 'State-managed essentials',
    choices: ['Water management', 'Energy distribution', 'Food security', 'Waste management', 'Natural resource extraction', 'Environmental protection', 'Infrastructure maintenance'].map(v => ({ value: v, label: v })),
  },
];

export const visibleQuestions = (d: AssessmentData) => QUESTIONS.filter(q => !q.when || q.when(d));

export const EMPTY_INTAKE: AssessmentData = {
  population: 1_000_000,
  territory: 10_000,
  resources: 5,
  climate: [],
  languages: 1,
  religiousDiversity: 1,
  educationLevel: 6,
  technologyLevel: 6,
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

/** Clear answers to questions that no longer apply (e.g. climate after choosing "In space"). */
export function pruneHidden(d: AssessmentData): AssessmentData {
  const out = { ...d };
  for (const q of QUESTIONS) if (q.when && !q.when(d) && Array.isArray(out[q.field])) (out[q.field] as unknown as string[]) = [];
  return out;
}

export function missingRequired(d: AssessmentData): Question[] {
  return visibleQuestions(d).filter(q => {
    if (!q.required) return false;
    const v = d[q.field];
    if (Array.isArray(v)) return v.length < ((q as MultiQuestion).min ?? 1);
    return v === '' || v === undefined || v === null;
  });
}

/** Human-readable answer for review screens and chat bubbles. */
export function describeAnswer(q: Question, d: AssessmentData): string {
  const v = d[q.field];
  const labelFor = (x: string | number) => q.choices.find(c => c.value === x)?.label ?? String(x);
  if (Array.isArray(v)) return v.length ? v.map(labelFor).join(', ') : 'None';
  if (q.kind === 'magnitude') return `${Number(v).toLocaleString('en-US')} ${q.unit(d)}`;
  if (q.kind === 'level') {
    const nearest = [...q.choices].sort((a, b) => Math.abs(Number(a.value) - Number(v)) - Math.abs(Number(b.value) - Number(v)))[0];
    return nearest?.label ?? String(v);
  }
  return v === '' ? 'Not answered' : labelFor(v as string | number);
}

/** Log-scale slider helpers: position 0..1000 ↔ value in [min, max]. */
export const LOG_STEPS = 1000;
export function toLogPosition(value: number, min: number, max: number): number {
  const v = Math.min(max, Math.max(min, value));
  return Math.round(((Math.log10(v) - Math.log10(min)) / (Math.log10(max) - Math.log10(min))) * LOG_STEPS);
}
export function fromLogPosition(pos: number, min: number, max: number): number {
  const exp = Math.log10(min) + (pos / LOG_STEPS) * (Math.log10(max) - Math.log10(min));
  const raw = Math.pow(10, exp);
  // Round to 2 significant figures so the slider lands on readable numbers.
  const mag = Math.pow(10, Math.max(0, Math.floor(Math.log10(raw)) - 1));
  return Math.min(max, Math.max(min, Math.round(raw / mag) * mag));
}
