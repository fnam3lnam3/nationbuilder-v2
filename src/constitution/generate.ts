import { AssessmentData } from '../types';
import { normalizeAssessment, isOffworld } from '../utils/normalizeAssessment';
import { resolveChoices } from '../utils/resolveChoices';
import { checkAgainstRegistry, CheckedCitation, Citation } from '../analysis/treatyCheck';

/**
 * Constitution generator.
 *
 * Builds a constitution whose institutions follow from the chosen political
 * structure (a monarchy gets a monarch, not a president), whose rights follow
 * from the legal choices (nothing the user did not pick is asserted), and
 * which reports every contradiction in the inputs and how the text resolved
 * it. Treaty references are only included if they pass the treaty registry.
 *
 * Pure function; see validate.ts for the consistency checks run in tests.
 */

export interface Clause {
  id: string;
  text: string;
  /** Inputs this clause comes from, e.g. "legalFramework:Habeas corpus". */
  from: string[];
}

export interface Article {
  number: number;
  id: string;
  title: string;
  clauses: Clause[];
}

export interface DraftingNote {
  severity: 'conflict' | 'tension' | 'info';
  message: string;
  resolution: string;
}

export interface Institutions {
  headOfState: string;
  headOfStateSelection: string;
  executive: string;
  legislature: string;
  legislatureDetail: string;
  /** Short name for signature lines and cross-references, e.g. "National Assembly". */
  legislatureName: string;
  judiciary: string;
  democratic: boolean;
  /** Who can veto/override courts: matters for judicial review wording. */
  courtsCanStrikeDownLaws: boolean;
}

export interface Constitution {
  title: string;
  preamble: string;
  articles: Article[];
  institutions: Institutions;
  amendmentProcess: string;
  adoptionMechanism: string;
  lawmakingProcess: string;
  signatureBlock: string[];
  citations: CheckedCitation[];
  notes: DraftingNote[];
  /** Assessment as interpreted (uncertain picks resolved). */
  basis: { politicalStructure: string; economicModel: string; recommended: string[] };
}

export interface Policies {
  ethical?: string;
  economic?: string;
  judicial?: string;
  environmental?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const has = (list: string[], x: string) => list.includes(x);
const listText = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
const fmt = (n: number) => n.toLocaleString('en-US');

/** Cube-root law (Taagepera): assembly size ≈ population^(1/3). Clamped to a workable range. */
export function assemblySize(population: number): number {
  const n = Math.round(Math.cbrt(Math.max(1, population)));
  const size = Math.min(600, Math.max(5, n));
  return size % 2 ? size : size + 1; // odd, so votes cannot tie
}

/** Signatures for a citizen petition/initiative: 2% of the population, at least 10. */
export const petitionThreshold = (population: number) => Math.max(10, Math.round(population * 0.02));

const sanitizePolicy = (s?: string) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, 1200);

// ---------------------------------------------------------------------------
// Institutions per political structure
// ---------------------------------------------------------------------------

export function institutionsFor(structure: string, population: number): Institutions {
  const seats = assemblySize(population);
  const bicameral = population >= 5_000_000;
  const elected = `${fmt(seats)} members elected for four-year terms by proportional representation`;
  switch (structure) {
    case 'Direct democracy':
      return {
        headOfState: 'Chair of the Executive Council',
        headOfStateSelection: 'is chosen by the Council from among its members for a one-year term, not renewable consecutively',
        executive: 'an Executive Council of seven members elected by the People\'s Assembly',
        legislature: population <= 10_000 ? 'the People\'s Assembly of all adult citizens' : 'the People\'s Assembly, acting by national vote',
        legislatureName: 'People\'s Assembly',
        legislatureDetail:
          population <= 10_000
            ? 'Every adult citizen may attend, speak and vote.'
            : `Laws are decided by national vote. A Preparatory Council of ${fmt(seats)} citizens chosen by lot for one-year terms drafts proposals and sets the voting calendar.`,
        judiciary: 'a Supreme Court and lower courts',
        democratic: true,
        courtsCanStrikeDownLaws: true,
      };
    case 'Representative democracy':
      return {
        headOfState: 'President',
        headOfStateSelection: 'is elected by the legislature for a single seven-year term and has mainly ceremonial duties',
        executive: 'a Prime Minister and Cabinet who must keep the confidence of the legislature',
        legislature: bicameral ? 'a Parliament of two chambers' : 'a single-chamber National Assembly',
        legislatureName: bicameral ? 'Parliament' : 'National Assembly',
        legislatureDetail: bicameral
          ? `The House of Representatives has ${elected}. The Senate represents the regions equally and may delay, but not block, ordinary laws.`
          : `The National Assembly has ${elected}.`,
        judiciary: 'a Constitutional Court, a Supreme Court and lower courts',
        democratic: true,
        courtsCanStrikeDownLaws: true,
      };
    case 'Constitutional monarchy':
      return {
        headOfState: 'Monarch',
        headOfStateSelection: 'succeeds to the throne under a law of succession passed by Parliament and acts on the advice of ministers',
        executive: 'a Prime Minister and Cabinet who must keep the confidence of Parliament',
        legislature: bicameral ? 'a Parliament of two chambers' : 'a single-chamber Parliament',
        legislatureName: 'Parliament',
        legislatureDetail: bicameral
          ? `The House of Commons has ${elected}. An appointed upper house may revise and delay, but not block, laws passed by the Commons.`
          : `Parliament has ${elected}.`,
        judiciary: 'a Supreme Court and lower courts',
        democratic: true,
        courtsCanStrikeDownLaws: true,
      };
    case 'Monarchy':
      return {
        headOfState: 'Monarch',
        headOfStateSelection: 'succeeds to the throne by hereditary succession within the royal house',
        executive: 'the Monarch, assisted by ministers the Monarch appoints and dismisses',
        legislature: 'a Royal Council',
        legislatureName: 'Royal Council',
        legislatureDetail: `The Royal Council of ${fmt(Math.min(seats, 101))} members appointed by the Monarch advises on laws. Laws are made by royal decree.`,
        judiciary: 'royal courts whose judges the Monarch appoints',
        democratic: false,
        courtsCanStrikeDownLaws: false,
      };
    case 'Theocracy':
      return {
        headOfState: 'Supreme Religious Leader',
        headOfStateSelection: 'is chosen for life by the Council of Clergy from among its senior members',
        executive: 'a Government appointed by and answerable to the Supreme Religious Leader',
        legislature: 'a Consultative Assembly under a Council of Clergy',
        legislatureName: 'Consultative Assembly',
        legislatureDetail: `The Consultative Assembly has ${fmt(seats)} members chosen from candidates approved by the Council of Clergy. No law takes effect until the Council certifies it consistent with religious law.`,
        judiciary: 'religious courts and civil courts, with final appeal to the Council of Clergy',
        democratic: false,
        courtsCanStrikeDownLaws: false,
      };
    case 'Fascism':
      return {
        headOfState: 'Leader of the Nation',
        headOfStateSelection: 'is designated by the National Party and serves without fixed term',
        executive: 'the Leader of the Nation and ministers the Leader appoints',
        legislature: 'a Corporate Chamber',
        legislatureName: 'Corporate Chamber',
        legislatureDetail: `The Corporate Chamber of ${fmt(seats)} members represents state-recognised corporations of employers, workers and professions; its members are appointed, and it approves laws proposed by the Leader.`,
        judiciary: 'courts whose judges are appointed by the Leader',
        democratic: false,
        courtsCanStrikeDownLaws: false,
      };
    case 'Martial law/Anarchic':
      return {
        headOfState: 'Chair of the Provisional Military Council',
        headOfStateSelection: 'is elected by the Provisional Military Council from among its officers',
        executive: 'the Provisional Military Council',
        legislature: 'the Provisional Military Council, acting by decree',
        legislatureName: 'Provisional Military Council',
        legislatureDetail: 'The Council governs by decree until civilian institutions are established under the transition article.',
        judiciary: 'military tribunals for security offences and civil courts for other matters',
        democratic: false,
        courtsCanStrikeDownLaws: false,
      };
    case 'Socialism or Mutualism':
      return {
        headOfState: 'Chair of the Presidium',
        headOfStateSelection: 'is elected by the Congress of Councils for a five-year term',
        executive: 'a Presidium elected by and answerable to the Congress of Councils',
        legislature: 'the Congress of Councils',
        legislatureName: 'Congress of Councils',
        legislatureDetail: `The Congress has ${fmt(seats)} delegates chosen by local and workplace councils, who may recall their delegates at any time.`,
        judiciary: 'people\'s courts and a Supreme Court elected by the Congress',
        democratic: true,
        courtsCanStrikeDownLaws: false,
      };
    case 'Populism':
      return {
        headOfState: 'President',
        headOfStateSelection: 'is directly elected by the people for a five-year term, renewable once',
        executive: 'the President, who appoints and leads the Cabinet',
        legislature: 'a single-chamber National Assembly',
        legislatureName: 'National Assembly',
        legislatureDetail: `The National Assembly has ${elected}. The President may put any bill directly to a national referendum.`,
        judiciary: 'a Constitutional Court and lower courts',
        democratic: true,
        courtsCanStrikeDownLaws: true,
      };
    case 'AI-run':
      return {
        headOfState: 'Chair of the Human Oversight Board',
        headOfStateSelection: 'is elected by the Human Oversight Board from among its members for a two-year term',
        executive: 'a public administrative AI system that carries out policy within limits set by law, supervised by the Human Oversight Board',
        legislature: 'a Citizens\' Assembly that sets goals and limits for the administrative system',
        legislatureName: 'Citizens\' Assembly',
        legislatureDetail: `The Citizens' Assembly has ${fmt(seats)} members chosen by lot for two-year terms. The Human Oversight Board of nine members is elected by the Assembly and may suspend any automated decision.`,
        judiciary: 'courts with power to review and overturn automated decisions',
        democratic: true,
        courtsCanStrikeDownLaws: true,
      };
    default:
      return institutionsFor('Representative democracy', population);
  }
}

// ---------------------------------------------------------------------------
// Rule texts
// ---------------------------------------------------------------------------

const ECONOMY: Record<string, string> = {
  'Free market': 'Private property and freedom of contract are protected. The state regulates only to prevent fraud, force and monopoly.',
  'Regulated market': 'Private enterprise operates under laws protecting consumers, workers and the environment, enforced by independent regulators.',
  Communistic: 'The means of production are owned in common and allocated by a public plan. Personal possessions are protected.',
  Feudal: 'Land is held from the sovereign in return for service. Landholders owe dues to the sovereign and protection to those who work their land.',
  Barter: 'Goods and services are exchanged directly. The state keeps public stores for emergencies and does not issue currency.',
  'AI-managed': 'Production targets and prices are set by a public planning system under human oversight. Its rules and decisions are published and may be appealed.',
  'Mixed system': 'Private enterprise and public ownership coexist. Utilities and core infrastructure are publicly owned.',
  Dirigisme: 'The state directs investment in strategic industries through national planning and public banks; private firms operate in all other sectors.',
  Georgism: 'Land and natural resources belong to the people. Holders of land pay an annual tax on its unimproved value, which is the main source of public revenue.',
  Colonialism: 'Rights to the territory\'s land, resources and trade are held under charter by the founding power, which administers them and answers to its home government.',
  Corporatism: 'Employers, workers and professions are organised into recognised corporations that negotiate wages, prices and output with the state.',
  'Hydraulic despotism': 'The state owns and controls water and irrigation works. Access to water and land depends on labour service and tribute to the state.',
  Distributism: 'Ownership of land and productive property is spread widely. The law favours small proprietors, family firms and cooperatives, and limits concentration of ownership.',
  Potlach: 'Customary obligations of public giving and reciprocity are recognised. Rank and authority are confirmed by giving wealth away at public ceremonies.',
  'Social Credit': 'A National Credit Office pays every citizen a regular dividend and adjusts the supply of credit so that purchasing power matches production.',
  Anarchy: 'There is no central economic authority. Voluntary associations and their federations organise production and exchange.',
};

const SOCIAL: Record<string, string> = {
  Individualism: 'The state respects the autonomy of each person to choose their own path, within the law.',
  Communalism: 'Local communities share responsibility for the welfare of their members and manage common goods together.',
  'Caste heritage': 'Social rank is inherited by birth into recognised hereditary groups.',
  'Merit-based': 'Public offices and appointments are filled by open competition on merit.',
  'Wealth-based': 'Rank and influence follow wealth; the law places no limit on private accumulation.',
  'Knowledge-based': 'Councils of qualified experts must be consulted on laws in their fields.',
  'Seniority-based': 'Precedence in public bodies follows age and length of service.',
  'Ethical acts-based': 'Public honours and advancement recognise service to the community and ethical conduct.',
};

const HEALTH: Record<string, string> = {
  'Universal access': 'every resident has access to health care regardless of ability to pay',
  'Privatized payment': 'health care is provided by private providers and paid for by patients or private insurance',
  'Preventive care': 'public health and preventive care are funded by the state',
  'Mental-health services': 'mental health care is provided on equal terms with physical health care',
  'Emergency response': 'emergency medical care is never refused',
  'Research-based medicine': 'treatments offered by public services must be supported by evidence',
  'Cultural medicine': 'traditional and cultural medicine may be practised under safety rules',
};

const EDUCATION: Record<string, string> = {
  'Universal public': 'free public schooling is available to every child',
  Private: 'private schools may operate under public standards',
  'Apprenticeship under a master': 'apprenticeship under a recognised master is a lawful path to qualification',
  'Virtual-remote': 'education may be delivered remotely with equal recognition',
};

const SECURITY: Record<string, string> = {
  'Professional military': 'professional armed forces',
  'Citizen militia': 'a citizen militia in which adult citizens may be required to serve',
  'Police force': 'a police service',
  'Border security': 'a border service',
  Cybersecurity: 'a cyber defence agency',
  'Intelligence services': 'intelligence services',
  'Emergency response': 'civil emergency services',
};

const RESOURCES: Record<string, string> = {
  'Water management': 'water supply',
  'Energy distribution': 'energy distribution',
  'Food security': 'food reserves',
  'Waste management': 'waste management',
  'Natural resource extraction': 'licensing of natural resource extraction',
  'Environmental protection': 'environmental protection',
  'Infrastructure maintenance': 'maintenance of public infrastructure',
};

// ---------------------------------------------------------------------------
// Generator
// ---------------------------------------------------------------------------

export function generateConstitution(input: AssessmentData, policies: Policies = {}, nationName?: string): Constitution {
  const raw = normalizeAssessment(input);
  const resolved = resolveChoices(raw);
  const d: AssessmentData = { ...raw, politicalStructure: resolved.politicalStructure, economicModel: resolved.economicModel };
  const legal = d.legalFramework;
  const inst = institutionsFor(d.politicalStructure, d.population);
  const notes: DraftingNote[] = [];
  const recommended: string[] = [];
  if (resolved.politicalWasRecommended) recommended.push(`political structure (${d.politicalStructure})`);
  if (resolved.economicWasRecommended) recommended.push(`economic model (${d.economicModel})`);
  if (recommended.length) {
    notes.push({
      severity: 'info',
      message: `You asked us to recommend the ${listText(recommended)}.`,
      resolution: 'The constitution is drafted on that recommendation. Change the choice in your design to redraft it.',
    });
  }

  const name = nationName?.trim() || 'the Nation';
  const Name = name.charAt(0).toUpperCase() + name.slice(1);
  const offworld = isOffworld(d.location);
  const petition = petitionThreshold(d.population);
  const articles: Article[] = [];
  const add = (id: string, title: string, clauses: (Clause | null | false | undefined)[]) => {
    const kept = clauses.filter(Boolean) as Clause[];
    if (kept.length) articles.push({ number: articles.length + 1, id, title, clauses: kept });
  };
  const c = (id: string, text: string, ...from: string[]): Clause => ({ id, text, from });

  // ---- contradictions in the legal choices ----
  const habeas = has(legal, 'Habeas corpus');
  const detention = has(legal, 'Incarceration without being read your rights or told your charge');
  const execFinal = has(legal, 'Executive power as final authority');
  const appeals = has(legal, 'Ability to appeal judicial judgments');
  if (habeas && detention) {
    notes.push({
      severity: 'conflict',
      message: 'You chose both habeas corpus and detention without being told the charge. They cannot both be the rule.',
      resolution: 'Habeas corpus is the rule. Detention without charge is allowed only during a declared emergency, for at most 72 hours, and a court must then review it.',
    });
  }
  if (execFinal && (appeals || inst.courtsCanStrikeDownLaws)) {
    notes.push({
      severity: 'tension',
      message: 'You made executive power the final authority but also gave courts power to review decisions.',
      resolution: 'Courts may review executive acts, but on matters of national security the executive has the final word.',
    });
  }
  if (!inst.democratic && legal.some(l => l.startsWith('Referendum'))) {
    notes.push({
      severity: 'tension',
      message: `A ${d.politicalStructure.toLowerCase()} does not normally hand law-making to voters, but you chose referendum powers.`,
      resolution: 'Referendums are included, but their results bind only if the head of state proclaims them.',
    });
  }
  if (inst.democratic && has(d.socialOrganization, 'Caste heritage')) {
    notes.push({
      severity: 'tension',
      message: 'Inherited caste sits uneasily with equal citizenship in a democracy.',
      resolution: 'Hereditary groups are recognised for cultural and ceremonial purposes only; they carry no legal privilege.',
    });
  }
  if (d.politicalStructure === 'Theocracy' && d.religiousDiversity >= 5) {
    notes.push({
      severity: 'tension',
      message: 'A theocracy with a religiously diverse population is a known source of instability.',
      resolution: 'Other faiths may worship privately and govern their own family law, but the state religion governs public life.',
    });
  }
  if (!inst.democratic && (habeas || has(legal, 'Trial by peers') || appeals)) {
    notes.push({
      severity: 'info',
      message: `Courts in a ${d.politicalStructure.toLowerCase()} are not independent of the ruler, so protections like habeas corpus depend on the ruler's restraint.`,
      resolution: 'The protections you chose are written in. The text does not claim courts can overrule the ruler.',
    });
  }

  // ---- preamble ----
  const values: string[] = [];
  if (has(d.socialOrganization, 'Individualism')) values.push('individual liberty');
  if (has(d.socialOrganization, 'Communalism')) values.push('shared responsibility');
  if (has(d.socialOrganization, 'Merit-based') || has(d.socialOrganization, 'Knowledge-based')) values.push('reward for talent and learning');
  if (has(legal, 'Habeas corpus') || has(legal, 'Trial by peers')) values.push('the rule of law');
  if (d.environmentalChallenges.length) values.push('care for the land that sustains us');
  if (!values.length) values.push('order and the common good');
  const preamble = inst.democratic
    ? `We, the people of ${name}, committed to ${listText(values)}, adopt this Constitution to govern ourselves and to secure these commitments for those who come after us.`
    : `In the name of ${d.politicalStructure === 'Theocracy' ? 'the faith' : d.politicalStructure === 'Fascism' ? 'the Nation' : d.politicalStructure === 'Martial law/Anarchic' ? 'public order' : 'the Crown'} and for the sake of ${listText(values)}, this Constitution is proclaimed for ${name}.`;

  // ---- 1. The State ----
  add('state', 'The State', [
    c('state.form', `${Name} is ${d.politicalStructure === 'Direct democracy' ? 'a direct democracy' : d.politicalStructure === 'Representative democracy' ? 'a parliamentary republic' : d.politicalStructure === 'Constitutional monarchy' ? 'a constitutional monarchy' : d.politicalStructure === 'Monarchy' ? 'a monarchy' : d.politicalStructure === 'Theocracy' ? 'a theocratic state' : d.politicalStructure === 'Fascism' ? 'a single-party corporate state' : d.politicalStructure === 'Martial law/Anarchic' ? 'under provisional military government' : d.politicalStructure === 'Socialism or Mutualism' ? 'a federation of self-governing councils' : d.politicalStructure === 'Populism' ? 'a presidential republic' : 'a republic administered by a public AI system under human oversight'}.`, 'politicalStructure'),
    c('state.sovereignty', inst.democratic ? 'All public power comes from the people and is exercised under this Constitution.' : `Sovereign power rests with the ${inst.headOfState} and is exercised under this Constitution.`, 'politicalStructure'),
    d.languages > 1 && c('state.languages', `${Name} has ${d.languages} official languages. Laws are published in each, and every person may deal with public bodies in any of them.`, 'languages'),
    d.politicalStructure === 'Theocracy'
      ? c('state.religion', 'The state has an established religion, whose law is a source of legislation.', 'politicalStructure')
      : c('state.religion', 'There is no state religion. The state treats all beliefs equally.', 'politicalStructure', 'religiousDiversity'),
  ]);

  // ---- 2. Rights ----
  const rights: (Clause | false)[] = [];
  if (inst.democratic) {
    rights.push(c('rights.equality', 'All persons are equal before the law.', 'politicalStructure'));
    rights.push(c('rights.freedoms', 'Everyone has freedom of expression, assembly, association and belief, limited only by laws necessary to protect the rights of others.', 'politicalStructure'));
  } else if (d.politicalStructure === 'Theocracy') {
    rights.push(c('rights.freedoms', 'Expression and assembly are free within the bounds of the established religion.', 'politicalStructure'));
  } else if (d.politicalStructure === 'Fascism') {
    rights.push(c('rights.freedoms', 'Individual freedoms are exercised in the service of the Nation and may be limited by law in its interest. Political parties other than the National Party are not permitted.', 'politicalStructure'));
  } else if (d.politicalStructure === 'Martial law/Anarchic') {
    rights.push(c('rights.freedoms', 'Public assembly and publication may be restricted by decree while provisional government lasts.', 'politicalStructure'));
  } else {
    rights.push(c('rights.freedoms', 'Subjects may petition the Monarch and may speak and worship freely so far as royal law allows.', 'politicalStructure'));
  }
  if (habeas) {
    rights.push(c('rights.habeas', detention
      ? 'No one may be detained without being told the charge and brought promptly before a judge, who must release them if the detention is unlawful. During a declared emergency a person may be held without charge for no more than 72 hours before a court reviews the detention.'
      : 'No one may be detained without being told the charge and brought promptly before a judge, who must release them if the detention is unlawful.', 'legalFramework:Habeas corpus', ...(detention ? ['legalFramework:Incarceration without being read your rights or told your charge'] : [])));
  } else if (detention) {
    rights.push(c('rights.detention', 'The authorities may detain a person without first stating the charge or informing them of their rights.', 'legalFramework:Incarceration without being read your rights or told your charge'));
  }
  add('rights', 'Rights and Freedoms', rights);

  // ---- 3. Citizenship and society ----
  add('society', 'Citizenship and Society', [
    ...d.socialOrganization.filter(s => SOCIAL[s]).map(s =>
      s === 'Caste heritage' && inst.democratic
        ? c('society.caste', 'Hereditary groups are recognised for cultural and ceremonial purposes; membership carries no legal privilege or disability.', 'socialOrganization:Caste heritage')
        : c(`society.${s}`, SOCIAL[s], `socialOrganization:${s}`),
    ),
    has(legal, 'Eligibility for holding elected roles is based upon more than age') &&
      c('society.eligibility', 'Candidates for public office must meet qualifications set by law in addition to minimum age and citizenship.', 'legalFramework:Eligibility for holding elected roles is based upon more than age'),
  ]);

  // ---- 4. Legislature ----
  add('legislature', 'The Legislature', [
    c('legislature.body', `Legislative power is exercised by ${inst.legislature}. ${inst.legislatureDetail}`, 'politicalStructure', 'population'),
    has(legal, 'Ability to lobby lawmakers directly') && c('legislature.petition', 'Every person may petition and meet lawmakers directly. Meetings with paid advocates are published in a public register.', 'legalFramework:Ability to lobby lawmakers directly'),
  ]);

  // ---- 5. Executive ----
  add('executive', 'The Executive and Head of State', [
    c('executive.head', `The head of state is the ${inst.headOfState}, who ${inst.headOfStateSelection}.`, 'politicalStructure'),
    c('executive.government', `Executive power is exercised by ${inst.executive}.`, 'politicalStructure'),
    execFinal && c('executive.final', 'On matters of national security the decision of the executive is final.', 'legalFramework:Executive power as final authority'),
    d.politicalStructure === 'AI-run' && c('executive.ai', 'Every person affected by an automated decision has the right to an explanation and to review by a human official.', 'politicalStructure'),
  ]);

  // ---- 6. Judiciary ----
  const trialBy = has(legal, 'Trial by peers') ? 'a jury of their peers' : inst.democratic ? 'an impartial court of professional judges' : 'a court';
  add('judiciary', 'Justice and the Courts', [
    c('judiciary.courts', `Judicial power is exercised by ${inst.judiciary}.${inst.courtsCanStrikeDownLaws ? ' Judges are independent and may be removed only for misconduct, by a two-thirds vote of the legislature.' : ''}`, 'politicalStructure'),
    inst.courtsCanStrikeDownLaws && c('judiciary.review', execFinal ? 'Courts may set aside laws and official acts that breach this Constitution, except executive decisions on national security.' : 'Courts may set aside laws and official acts that breach this Constitution.', 'politicalStructure'),
    c('judiciary.trial', `Anyone charged with a crime has the right to be tried by ${trialBy}.`, 'legalFramework:Trial by peers'),
    has(legal, 'Sentencing by peers') && c('judiciary.sentencing', 'Sentences for serious crimes are decided with the participation of lay citizens.', 'legalFramework:Sentencing by peers'),
    appeals && c('judiciary.appeal', 'Every judgment may be appealed at least once to a higher court.', 'legalFramework:Ability to appeal judicial judgments'),
    has(legal, 'Ability to appeal police actions') && c('judiciary.police', 'An independent body investigates complaints against the police and may refer officers for prosecution.', 'legalFramework:Ability to appeal police actions'),
    // Only what the user chose is asserted: no death-penalty clause unless it was picked.
    has(legal, 'Capital punishment is available') &&
      c('judiciary.death', 'The death penalty may be imposed only for the most serious crimes, by final judgment of a competent court, and never on persons who were under 18 at the time of the crime.', 'legalFramework:Capital punishment is available'),
  ]);

  // ---- 7. Accountability ----
  add('accountability', 'Accountability and Participation', [
    has(legal, 'Punishment for graft') && c('accountability.graft', 'An independent Anti-Corruption Commission investigates bribery and abuse of office. Officials must declare their assets each year.', 'legalFramework:Punishment for graft'),
    has(legal, 'Referendum can make law') && c('accountability.initiative', `${fmt(petition)} citizens may propose a law by petition. It is put to a national vote and${inst.democratic ? '' : ', if the head of state proclaims the result,'} becomes law if a majority approves.`, 'legalFramework:Referendum can make law'),
    has(legal, 'Referendum is available to remove an elected official') && c('accountability.recall', `${fmt(petition)} citizens may petition to recall an elected official; the official is removed if a majority votes for recall.`, 'legalFramework:Referendum is available to remove an elected official'),
    inst.democratic && d.politicalStructure !== 'Direct democracy' && c('accountability.elections', 'Elections are free, secret and held at fixed intervals under an independent electoral commission.', 'politicalStructure'),
  ]);

  // ---- 8. Economy ----
  const econ = ECONOMY[d.economicModel];
  const res = d.resourceManagement.map(r => RESOURCES[r]).filter(Boolean);
  add('economy', 'Economy and Resources', [
    !!econ && c('economy.model', econ, 'economicModel'),
    res.length > 0 && c('economy.resources', `The state is responsible for ${listText(res)}.`, 'resourceManagement'),
  ]);

  // ---- 9. Public services ----
  const health = d.healthcare.map(h => HEALTH[h]).filter(Boolean);
  const edu = d.educationSystem.map(e => EDUCATION[e]).filter(Boolean);
  add('services', 'Education and Health', [
    edu.length > 0 && c('services.education', `In education, ${listText(edu)}.`, 'educationSystem'),
    health.length > 0 && c('services.health', `In health, ${listText(health)}.`, 'healthcare'),
  ]);

  // ---- 10. Security and emergencies ----
  const sec = d.security.map(s => SECURITY[s]).filter(Boolean);
  const civilian = inst.democratic;
  add('security', 'Security and Emergencies', [
    sec.length > 0 && c('security.forces', `${Name} maintains ${listText(sec)}${civilian ? ', all under civilian control and the law' : `, under the command of the ${inst.headOfState}`}.`, 'security'),
    d.security.includes('Intelligence services') && civilian && c('security.oversight', 'A committee of the legislature oversees the intelligence services and is told of all their operations.', 'security:Intelligence services'),
    c('security.emergency', civilian
      ? 'The executive may declare a state of emergency for up to 30 days. The legislature must approve any extension, and courts remain open throughout.'
      : `The ${inst.headOfState} may declare a state of emergency and govern by decree while it lasts.`, 'politicalStructure'),
  ]);

  // ---- 11. Environment ----
  add('environment', 'Environment', [
    d.environmentalChallenges.length > 0 && c('environment.challenges', `The state must plan for and report each year on ${listText(d.environmentalChallenges.map(x => x.toLowerCase()))}.`, 'environmentalChallenges'),
    d.resourceManagement.includes('Environmental protection') && c('environment.future', 'Present generations hold the land, water and air in trust for future generations.', 'resourceManagement:Environmental protection'),
  ]);

  // ---- 12. Beyond Earth / under the sea: cited only if the registry verifies ----
  const citations: CheckedCitation[] = [];
  const cite = (ci: Citation) => {
    const r = checkAgainstRegistry(ci);
    if (!r || r.status !== 'verified') return undefined;
    if (!citations.some(x => x.id === r.id && x.article === r.article)) citations.push(r);
    return r;
  };
  if (offworld) {
    const ost2 = cite({ name: 'Outer Space Treaty', year: 1967, article: 'Article II', relevance: 'No national appropriation of celestial bodies.' });
    const ost6 = cite({ name: 'Outer Space Treaty', year: 1967, article: 'Article VI', relevance: 'States are responsible for national activities in space, including private ones.' });
    const ost8 = cite({ name: 'Outer Space Treaty', year: 1967, article: 'Article VIII', relevance: 'The state of registry keeps jurisdiction over its objects and personnel.' });
    const ost9 = cite({ name: 'Outer Space Treaty', year: 1967, article: 'Article IX', relevance: 'Due regard for others and avoiding harmful contamination.' });
    const rescue = cite({ name: 'Rescue Agreement', year: 1968, relevance: 'Duty to help astronauts in distress.' });
    add('beyond-earth', 'Status Beyond Earth', [
      ost2 && c('space.claims', `${Name} claims no sovereignty over the celestial body or region of space it occupies. Its authority extends to its own habitats, vehicles and residents (Outer Space Treaty, 1967, Article II).`, 'location'),
      ost6 && ost8 && c('space.responsibility', `The Earth state or states that registered ${name}'s habitats and vehicles remain internationally responsible for its activities and keep jurisdiction over them (Outer Space Treaty, 1967, Articles VI and VIII). ${Name} will agree its self-government with them by treaty.`, 'location'),
      ost9 && c('space.contamination', `${Name} must avoid harmful contamination of its environment and of Earth, and give due regard to the activities of others (Outer Space Treaty, 1967, Article IX).`, 'location'),
      rescue && c('space.rescue', `${Name} must help any astronaut in distress and return them safely (Rescue Agreement, 1968).`, 'location'),
      c('space.life-support', 'Air, water, power and pressure are public trusts. No person may be deprived of them as a penalty or for debt.', 'location'),
    ]);
  } else if (d.location === 'Underwater') {
    const a136 = cite({ name: 'United Nations Convention on the Law of the Sea', year: 1982, article: 'Article 136', relevance: 'The deep seabed and its resources are the common heritage of mankind.' });
    const a137 = cite({ name: 'United Nations Convention on the Law of the Sea', year: 1982, article: 'Article 137', relevance: 'No state may claim sovereignty over the deep seabed.' });
    add('seabed', 'Status of the Seabed', [
      a136 && a137 && c('sea.area', `Where ${name} lies on the seabed beyond any state's national jurisdiction, it claims no sovereignty over the seabed or its minerals, which are the common heritage of mankind (UN Convention on the Law of the Sea, 1982, Articles 136 and 137).`, 'location'),
      c('sea.life-support', 'Air, water, power and pressure are public trusts. No person may be deprived of them as a penalty or for debt.', 'location'),
    ]);
  }

  // ---- 13. Additional provisions (user's own text) ----
  const custom: [keyof Policies, string][] = [
    ['ethical', 'Ethical framework'],
    ['economic', 'Economic policy'],
    ['judicial', 'Judicial procedure'],
    ['environmental', 'Environmental stewardship'],
  ];
  add('additional', 'Additional Provisions', custom.map(([k, label]) => {
    const t = sanitizePolicy(policies[k]);
    return t ? c(`additional.${k}`, `${label}: ${t}`, `customPolicies:${k}`) : null;
  }));

  // ---- amendment, lawmaking, adoption (one source of truth each) ----
  const amendmentProcess = (() => {
    switch (d.politicalStructure) {
      case 'Direct democracy':
        return `An amendment may be proposed by ${fmt(petition)} citizens or by the Executive Council. It takes effect if approved by two-thirds of those voting in a national vote, with at least half of all voters taking part.`;
      case 'Representative democracy':
      case 'Constitutional monarchy':
      case 'Populism':
        return 'An amendment must pass the legislature by a two-thirds majority and then be approved by a majority in a national referendum.';
      case 'Socialism or Mutualism':
        return 'An amendment must pass the Congress of Councils by a two-thirds majority and be ratified by a majority of local councils.';
      case 'AI-run':
        return 'An amendment must pass the Citizens\' Assembly by a two-thirds majority, be approved unanimously by the Human Oversight Board, and be approved in a national referendum. No amendment may remove the right to human review of automated decisions.';
      case 'Monarchy':
        return 'The Monarch may amend this Constitution by royal decree after consulting the Royal Council.';
      case 'Theocracy':
        return 'The Supreme Religious Leader may amend this Constitution with the consent of the Council of Clergy.';
      case 'Fascism':
        return 'The Leader of the Nation may amend this Constitution with the approval of the Corporate Chamber.';
      default:
        return 'The Provisional Military Council may amend this Constitution by unanimous decree. Once civilian institutions are established, amendments follow the procedure they adopt.';
    }
  })();
  const lawmakingProcess = inst.democratic
    ? d.politicalStructure === 'Direct democracy'
      ? `Proposals come from the Executive Council or from ${fmt(petition)} citizens. ${d.population <= 10_000 ? 'The People\'s Assembly debates and votes on them' : 'The Preparatory Council drafts them and they are decided by national vote'}; a simple majority passes a law${inst.courtsCanStrikeDownLaws ? ', subject to review by the courts' : ''}.`
      : `Bills are introduced by ${d.politicalStructure === 'Populism' ? 'the President or' : 'the government or'} any member of the ${inst.legislatureName}, examined in committee, and passed by a simple majority.${d.population >= 5_000_000 && ['Representative democracy', 'Constitutional monarchy'].includes(d.politicalStructure) ? ' The second chamber may delay a bill for up to six months.' : ''} The head of state signs passed bills into law.${inst.courtsCanStrikeDownLaws ? ' Courts may set aside laws that breach this Constitution.' : ''}`
    : `Laws are issued by ${d.politicalStructure === 'Martial law/Anarchic' ? 'decree of the Provisional Military Council' : `the ${inst.headOfState}`}${d.politicalStructure === 'Theocracy' ? ' after the Council of Clergy certifies them' : d.politicalStructure === 'Fascism' ? ' with the approval of the Corporate Chamber' : d.politicalStructure === 'Monarchy' ? ' after consulting the Royal Council' : ''}.`;
  const adoptionMechanism = inst.democratic
    ? d.politicalStructure === 'Socialism or Mutualism'
      ? 'This Constitution takes effect when ratified by a majority of local and workplace councils.'
      : 'This Constitution takes effect when approved by a majority in a national referendum in which at least half of all voters take part.'
    : d.politicalStructure === 'Martial law/Anarchic'
      ? 'This Constitution takes effect on proclamation by the Provisional Military Council. Elections for a constituent assembly must be held within two years.'
      : `This Constitution takes effect on proclamation by the ${inst.headOfState}.`;

  add('amendment', 'Amendment', [c('amendment.process', amendmentProcess, 'politicalStructure')]);
  add('adoption', 'Adoption', [c('adoption.process', adoptionMechanism, 'politicalStructure')]);

  const signatureBlock = inst.democratic
    ? [inst.headOfState, ...(inst.executive.includes('Prime Minister') ? ['Prime Minister'] : []), `Presiding Officer of the ${inst.legislatureName}`, inst.courtsCanStrikeDownLaws ? 'Chief Justice' : 'President of the Supreme Court']
    : [inst.headOfState, ...(d.politicalStructure === 'Theocracy' ? ['Chair of the Council of Clergy'] : d.politicalStructure === 'Fascism' ? ['President of the Corporate Chamber'] : d.politicalStructure === 'Monarchy' ? ['Lord Chancellor of the Royal Council'] : [])];

  return {
    title: `Constitution of ${Name}`,
    preamble,
    articles,
    institutions: inst,
    amendmentProcess,
    adoptionMechanism,
    lawmakingProcess,
    signatureBlock: [...new Set(signatureBlock)],
    citations,
    notes,
    basis: { politicalStructure: d.politicalStructure, economicModel: d.economicModel, recommended },
  };
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export function constitutionToMarkdown(k: Constitution): string {
  const lines = [`# ${k.title}`, '', '## Preamble', '', k.preamble, ''];
  for (const a of k.articles) {
    lines.push(`## Article ${a.number}. ${a.title}`, '');
    a.clauses.forEach((cl, i) => lines.push(`${i + 1}. ${cl.text}`));
    lines.push('');
  }
  lines.push('## How laws are made', '', k.lawmakingProcess, '');
  if (k.citations.length) {
    lines.push('## Treaties referred to', '');
    k.citations.forEach(ci => lines.push(`- ${ci.name} (${ci.year})${ci.article ? `, ${ci.article}` : ''}: ${ci.cited.relevance ?? ''}`));
    lines.push('');
  }
  lines.push('## Signatures', '');
  k.signatureBlock.forEach(s => lines.push(`_________________________  `, s, ''));
  if (k.notes.length) {
    lines.push('---', '', '### Drafting notes', '');
    k.notes.forEach(n => lines.push(`- **${n.severity}**: ${n.message} ${n.resolution}`));
    lines.push('');
  }
  return lines.join('\n');
}

export function constitutionToText(k: Constitution): string {
  return constitutionToMarkdown(k)
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/ {2}$/gm, '');
}
