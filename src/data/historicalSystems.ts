import { AssessmentData } from '../types';

/**
 * Curated reference set of historical governmental + economic systems.
 *
 * Two uses:
 *  1. Grounding for the Sonnet analysis (sent in the prompt as "records";
 *     the model may go beyond the list but must reason from the user's inputs).
 *  2. The offline matcher: each profile is a partial AssessmentData, turned
 *     into the same 16-feature vector as the stability model and compared
 *     by cosine similarity.
 *
 * `offworldAnalogue` marks isolated, supply-dependent or frontier settlements
 * that historians and space-policy writers use as analogues for Mars
 * colonies (remote, hostile environment, dependent on a distant metropole).
 *
 * Profiles are deliberately coarse (1–10 scales); summaries are short,
 * uncontroversial descriptions.
 */
export interface HistoricalSystem {
  id: string;
  civilization: string;
  period: string;
  government: string;
  economy: string;
  summary: string;
  offworldAnalogue?: boolean;
  profile: Partial<AssessmentData>;
}

export const HISTORICAL_SYSTEMS: HistoricalSystem[] = [
  {
    id: 'athens', civilization: 'Athens', period: 'c. 508–322 BCE', government: 'Direct democracy (citizen assembly, sortition)', economy: 'Slave-holding trade and silver-mining economy',
    summary: 'Male citizens voted directly in the Assembly and juries were chosen by lot; citizenship was narrow and slavery widespread.',
    profile: { population: 300_000, resources: 5, educationLevel: 5, technologyLevel: 3, languages: 1, religiousDiversity: 1, politicalStructure: 'Direct democracy', economicModel: 'Free market', socialOrganization: ['Caste heritage', 'Wealth-based'], legalFramework: ['Trial by peers', 'Sentencing by peers', 'Referendum can make law', 'Referendum is available to remove an elected official'], location: 'Earth-based' },
  },
  {
    id: 'roman-republic', civilization: 'Roman Republic', period: '509–27 BCE', government: 'Mixed constitution: consuls, Senate, popular assemblies', economy: 'Agrarian slave economy with expanding Mediterranean trade',
    summary: 'Annual elected magistrates checked by a Senate of the elite and tribunes of the plebs; conquest fed a slave-based estate economy.',
    profile: { population: 4_000_000, resources: 7, educationLevel: 4, technologyLevel: 4, languages: 3, religiousDiversity: 3, politicalStructure: 'Representative democracy', economicModel: 'Feudal', socialOrganization: ['Wealth-based', 'Caste heritage', 'Seniority-based'], legalFramework: ['Ability to appeal judicial judgments', 'Trial by peers'], security: ['Citizen militia', 'Professional military'], location: 'Earth-based' },
  },
  {
    id: 'roman-empire', civilization: 'Roman Empire (Principate)', period: '27 BCE–284 CE', government: 'Autocratic principate behind republican forms', economy: 'Monetised imperial economy with tax-and-grain redistribution',
    summary: 'Emperors held real power while keeping republican offices; a standing army, roads and a common currency integrated a multi-ethnic empire.',
    profile: { population: 60_000_000, resources: 8, educationLevel: 4, technologyLevel: 4, languages: 8, religiousDiversity: 6, politicalStructure: 'Monarchy', economicModel: 'Regulated market', socialOrganization: ['Wealth-based', 'Caste heritage'], security: ['Professional military', 'Border security'], resourceManagement: ['Water management', 'Food security', 'Infrastructure maintenance'], legalFramework: ['Executive power as final authority', 'Capital punishment is available'], location: 'Earth-based' },
  },
  {
    id: 'han-china', civilization: 'Han China', period: '206 BCE–220 CE', government: 'Centralised bureaucratic empire', economy: 'Agrarian state with salt and iron monopolies',
    summary: 'An emperor governed through a Confucian-trained bureaucracy; the state monopolised salt and iron and taxed a vast peasant base.',
    profile: { population: 57_000_000, resources: 7, educationLevel: 4, technologyLevel: 4, languages: 3, religiousDiversity: 3, politicalStructure: 'Monarchy', economicModel: 'Dirigisme', socialOrganization: ['Knowledge-based', 'Seniority-based'], resourceManagement: ['Water management', 'Food security'], legalFramework: ['Executive power as final authority', 'Capital punishment is available', 'Punishment for graft'], location: 'Earth-based' },
  },
  {
    id: 'imperial-exam-song', civilization: 'Song China', period: '960–1279', government: 'Civil-service monarchy (imperial examinations)', economy: 'Commercialised agrarian economy with paper money',
    summary: 'Officials were recruited largely by competitive examination; markets, printing and paper currency flourished under imperial rule.',
    profile: { population: 100_000_000, resources: 7, educationLevel: 6, technologyLevel: 5, languages: 3, religiousDiversity: 3, politicalStructure: 'Monarchy', economicModel: 'Mixed system', socialOrganization: ['Merit-based', 'Knowledge-based'], legalFramework: ['Punishment for graft', 'Executive power as final authority'], location: 'Earth-based' },
  },
  {
    id: 'egypt-new-kingdom', civilization: 'New Kingdom Egypt', period: 'c. 1550–1070 BCE', government: 'Divine kingship (theocratic monarchy)', economy: 'Redistributive temple-and-palace economy on Nile irrigation',
    summary: 'The pharaoh ruled as a god-king; temples and the state stored and redistributed grain from a flood-irrigated river valley.',
    profile: { population: 3_000_000, resources: 6, educationLevel: 2, technologyLevel: 3, languages: 1, religiousDiversity: 1, politicalStructure: 'Theocracy', economicModel: 'Hydraulic despotism', socialOrganization: ['Caste heritage'], resourceManagement: ['Water management', 'Food security'], climate: ['Arid'], environmentalChallenges: ['Water scarcity'], location: 'Earth-based' },
  },
  {
    id: 'inca', civilization: 'Inca Empire', period: 'c. 1438–1533', government: 'Absolute monarchy with divine ruler', economy: 'Moneyless command economy based on labour tax (mit\'a) and state storehouses',
    summary: 'The Sapa Inca ruled through a decimal administrative hierarchy; labour service replaced money and state storehouses fed the population.',
    profile: { population: 10_000_000, resources: 6, educationLevel: 2, technologyLevel: 3, languages: 6, religiousDiversity: 2, politicalStructure: 'Monarchy', economicModel: 'Communistic', socialOrganization: ['Caste heritage', 'Communalism'], resourceManagement: ['Food security', 'Infrastructure maintenance', 'Water management'], environmentalChallenges: ['harsh climate'], location: 'Earth-based' },
  },
  {
    id: 'medieval-feudal', civilization: 'High-medieval France and England', period: 'c. 1000–1300', government: 'Feudal monarchy', economy: 'Manorial feudalism',
    summary: 'Land was held in exchange for military service; serfs owed labour to lords, and kings depended on powerful vassals.',
    profile: { population: 5_000_000, resources: 5, educationLevel: 2, technologyLevel: 3, languages: 2, religiousDiversity: 1, politicalStructure: 'Monarchy', economicModel: 'Feudal', socialOrganization: ['Caste heritage', 'Seniority-based'], security: ['Citizen militia'], legalFramework: ['Capital punishment is available', 'Executive power as final authority'], location: 'Earth-based' },
  },
  {
    id: 'venice', civilization: 'Republic of Venice', period: '697–1797', government: 'Oligarchic merchant republic (elected Doge, Great Council)', economy: 'Maritime trading economy with state-run galley convoys',
    summary: 'A closed patrician council elected the Doge and ran a trade empire; the state built ships at the Arsenal and leased convoy slots to merchants.',
    profile: { population: 150_000, resources: 3, educationLevel: 6, technologyLevel: 5, languages: 2, religiousDiversity: 2, politicalStructure: 'Representative democracy', economicModel: 'Mixed system', socialOrganization: ['Wealth-based', 'Caste heritage'], climate: ['Coastal'], environmentalChallenges: ['Limited space'], legalFramework: ['Punishment for graft', 'Ability to appeal judicial judgments'], location: 'Earth-based' },
  },
  {
    id: 'iceland-commonwealth', civilization: 'Icelandic Commonwealth', period: '930–1262', government: 'Chieftain assembly (Althing) without a central executive', economy: 'Pastoral farming and household self-sufficiency',
    summary: 'Free farmers attached themselves to chieftains who met at the Althing to make law and settle disputes; there was no king or standing army.',
    profile: { population: 50_000, resources: 3, educationLevel: 4, technologyLevel: 3, languages: 1, religiousDiversity: 1, politicalStructure: 'Direct democracy', economicModel: 'Barter', socialOrganization: ['Individualism', 'Wealth-based'], climate: ['Arctic', 'Coastal'], environmentalChallenges: ['harsh climate', 'Food insecurity'], legalFramework: ['Trial by peers'], location: 'Earth-based' },
  },
  {
    id: 'swiss', civilization: 'Switzerland', period: '1848–present', government: 'Federal semi-direct democracy with collegial executive', economy: 'High-income regulated market economy',
    summary: 'Cantons keep wide autonomy, a seven-member council shares executive power, and citizens vote on laws and constitutional changes by referendum.',
    profile: { population: 8_700_000, resources: 4, educationLevel: 9, technologyLevel: 9, languages: 4, religiousDiversity: 3, politicalStructure: 'Direct democracy', economicModel: 'Regulated market', socialOrganization: ['Merit-based', 'Individualism'], educationSystem: ['Universal public'], healthcare: ['Universal access'], legalFramework: ['Habeas corpus', 'Ability to appeal judicial judgments', 'Ability to appeal police actions', 'Referendum can make law', 'Punishment for graft'], security: ['Citizen militia', 'Police force'], climate: ['Temperate', 'Landlocked'], location: 'Earth-based' },
  },
  {
    id: 'nordic', civilization: 'Nordic social democracies', period: '1945–present', government: 'Parliamentary democracy (often constitutional monarchy)', economy: 'Social market economy with universal welfare state',
    summary: 'Open market economies combined with high taxes, strong unions and universal public services.',
    profile: { population: 6_000_000, resources: 6, educationLevel: 9, technologyLevel: 9, languages: 1, religiousDiversity: 2, politicalStructure: 'Constitutional monarchy', economicModel: 'Mixed system', socialOrganization: ['Communalism', 'Merit-based'], educationSystem: ['Universal public'], healthcare: ['Universal access', 'Preventive care'], legalFramework: ['Habeas corpus', 'Ability to appeal judicial judgments', 'Ability to appeal police actions', 'Punishment for graft'], location: 'Earth-based' },
  },
  {
    id: 'usa-early', civilization: 'Early United States', period: '1789–1860', government: 'Federal constitutional republic', economy: 'Agrarian market economy (including slave plantations in the South)',
    summary: 'A written constitution separated powers and protected rights for white male citizens while slavery remained legal in half the states.',
    profile: { population: 10_000_000, resources: 9, educationLevel: 5, technologyLevel: 4, languages: 2, religiousDiversity: 4, politicalStructure: 'Representative democracy', economicModel: 'Free market', socialOrganization: ['Individualism', 'Wealth-based', 'Caste heritage'], legalFramework: ['Habeas corpus', 'Trial by peers', 'Ability to appeal judicial judgments', 'Ability to lobby lawmakers directly'], security: ['Citizen militia'], location: 'Earth-based' },
  },
  {
    id: 'gilded-age', civilization: 'Gilded Age United States', period: '1870–1900', government: 'Federal representative democracy', economy: 'Laissez-faire industrial capitalism',
    summary: 'Rapid industrialisation, weak regulation, powerful trusts and patronage politics.',
    profile: { population: 60_000_000, resources: 9, educationLevel: 5, technologyLevel: 6, languages: 4, religiousDiversity: 4, politicalStructure: 'Representative democracy', economicModel: 'Free market', socialOrganization: ['Individualism', 'Wealth-based'], legalFramework: ['Habeas corpus', 'Trial by peers', 'Ability to lobby lawmakers directly'], location: 'Earth-based' },
  },
  {
    id: 'meiji', civilization: 'Meiji Japan', period: '1868–1912', government: 'Constitutional monarchy with oligarchic cabinet', economy: 'State-led industrialisation (developmental state)',
    summary: 'A modernising oligarchy ruled in the emperor\'s name, built state factories and sold them to conglomerates, and introduced universal schooling.',
    profile: { population: 40_000_000, resources: 3, educationLevel: 6, technologyLevel: 5, languages: 1, religiousDiversity: 2, politicalStructure: 'Constitutional monarchy', economicModel: 'Dirigisme', socialOrganization: ['Merit-based', 'Seniority-based'], educationSystem: ['Universal public'], security: ['Professional military', 'Police force'], location: 'Earth-based' },
  },
  {
    id: 'ussr', civilization: 'Soviet Union', period: '1922–1991', government: 'One-party socialist state', economy: 'Centrally planned command economy',
    summary: 'The Communist Party monopolised power and Gosplan set production targets; the state owned nearly all productive property.',
    profile: { population: 250_000_000, resources: 9, educationLevel: 7, technologyLevel: 6, languages: 15, religiousDiversity: 4, politicalStructure: 'Socialism or Mutualism', economicModel: 'Communistic', socialOrganization: ['Communalism', 'Knowledge-based'], educationSystem: ['Universal public'], healthcare: ['Universal access'], security: ['Professional military', 'Police force', 'Intelligence services', 'Border security'], legalFramework: ['Executive power as final authority', 'Capital punishment is available', 'Incarceration without being read your rights or told your charge'], location: 'Earth-based' },
  },
  {
    id: 'fascist-italy', civilization: 'Fascist Italy', period: '1922–1943', government: 'Fascist one-party dictatorship', economy: 'Corporatist economy (state-brokered syndicates)',
    summary: 'Mussolini ruled through a single party; employers and workers were organised into state-controlled corporations.',
    profile: { population: 42_000_000, resources: 4, educationLevel: 5, technologyLevel: 5, languages: 1, religiousDiversity: 1, politicalStructure: 'Fascism', economicModel: 'Corporatism', socialOrganization: ['Seniority-based'], security: ['Professional military', 'Police force', 'Intelligence services'], legalFramework: ['Executive power as final authority', 'Incarceration without being read your rights or told your charge', 'Capital punishment is available'], location: 'Earth-based' },
  },
  {
    id: 'yugoslavia', civilization: 'Socialist Yugoslavia', period: '1950–1991', government: 'One-party federal socialist state', economy: 'Market socialism with workers\' self-management',
    summary: 'Enterprises were run by workers\' councils inside a one-party federation of six republics.',
    profile: { population: 22_000_000, resources: 6, educationLevel: 6, technologyLevel: 5, languages: 5, religiousDiversity: 4, politicalStructure: 'Socialism or Mutualism', economicModel: 'Distributism', socialOrganization: ['Communalism'], educationSystem: ['Universal public'], healthcare: ['Universal access'], legalFramework: ['Executive power as final authority'], location: 'Earth-based' },
  },
  {
    id: 'singapore', civilization: 'Singapore', period: '1965–present', government: 'Dominant-party parliamentary republic', economy: 'State-guided open market economy',
    summary: 'One party has governed since independence; a meritocratic civil service steers an open, trade-dependent economy with state-owned land and housing.',
    profile: { population: 5_800_000, resources: 2, educationLevel: 9, technologyLevel: 9, languages: 4, religiousDiversity: 5, politicalStructure: 'Representative democracy', economicModel: 'Georgism', socialOrganization: ['Merit-based'], educationSystem: ['Universal public'], healthcare: ['Preventive care', 'Privatized payment'], legalFramework: ['Punishment for graft', 'Capital punishment is available', 'Executive power as final authority'], environmentalChallenges: ['Limited space', 'Water scarcity'], climate: ['Tropical', 'Coastal'], location: 'Earth-based' },
  },
  {
    id: 'iran-islamic', civilization: 'Islamic Republic of Iran', period: '1979–present', government: 'Theocratic republic (guardianship of the jurist)', economy: 'State- and foundation-dominated oil economy',
    summary: 'Elected bodies operate under a Supreme Leader and clerical councils that vet candidates and laws.',
    profile: { population: 85_000_000, resources: 8, educationLevel: 6, technologyLevel: 6, languages: 5, religiousDiversity: 2, politicalStructure: 'Theocracy', economicModel: 'Corporatism', socialOrganization: ['Seniority-based', 'Ethical acts-based'], legalFramework: ['Capital punishment is available', 'Executive power as final authority'], location: 'Earth-based' },
  },
  {
    id: 'tokugawa', civilization: 'Tokugawa Japan', period: '1603–1868', government: 'Military shogunate over feudal domains', economy: 'Rice-based feudal economy with rigid status classes',
    summary: 'The shogun kept regional lords in check through hostage and travel rules; society was frozen into hereditary status groups and largely closed to foreign trade.',
    profile: { population: 30_000_000, resources: 4, educationLevel: 5, technologyLevel: 3, languages: 1, religiousDiversity: 2, politicalStructure: 'Martial law/Anarchic', economicModel: 'Feudal', socialOrganization: ['Caste heritage', 'Seniority-based'], legalFramework: ['Executive power as final authority', 'Capital punishment is available'], location: 'Earth-based' },
  },
  {
    id: 'ottoman', civilization: 'Ottoman Empire', period: '1453–1700', government: 'Sultanate with slave-recruited bureaucracy', economy: 'Tributary land-grant (timar) economy with long-distance trade',
    summary: 'The sultan ruled a multi-faith empire through recruited officials and let religious communities govern their own personal law.',
    profile: { population: 30_000_000, resources: 7, educationLevel: 3, technologyLevel: 4, languages: 8, religiousDiversity: 4, politicalStructure: 'Monarchy', economicModel: 'Feudal', socialOrganization: ['Merit-based', 'Caste heritage'], legalFramework: ['Executive power as final authority', 'Capital punishment is available'], location: 'Earth-based' },
  },
  {
    id: 'kibbutz', civilization: 'Israeli kibbutz movement', period: '1910–1980s', government: 'Communal direct democracy (general assembly)', economy: 'Collective ownership, no private property',
    summary: 'Members decided affairs in weekly assemblies and shared income, housing and child-rearing collectively.',
    profile: { population: 500, resources: 4, educationLevel: 7, technologyLevel: 5, languages: 2, religiousDiversity: 1, politicalStructure: 'Direct democracy', economicModel: 'Communistic', socialOrganization: ['Communalism', 'Ethical acts-based'], educationSystem: ['Universal public'], healthcare: ['Universal access'], location: 'Earth-based' },
  },
  {
    id: 'pnw-potlatch', civilization: 'Pacific Northwest Coast peoples (e.g. Kwakwaka\'wakw)', period: 'pre-1880s', government: 'Ranked chiefdoms', economy: 'Potlatch gift economy on abundant salmon and cedar',
    summary: 'Hereditary chiefs gained and confirmed status by giving away or destroying wealth at potlatch feasts.',
    profile: { population: 20_000, resources: 9, educationLevel: 3, technologyLevel: 2, languages: 3, religiousDiversity: 1, politicalStructure: 'Monarchy', economicModel: 'Potlach', socialOrganization: ['Caste heritage', 'Wealth-based'], climate: ['Temperate', 'Coastal'], location: 'Earth-based' },
  },
  {
    id: 'catalonia-1936', civilization: 'Revolutionary Catalonia', period: '1936–1939', government: 'Anarcho-syndicalist federation of collectives', economy: 'Worker- and peasant-run collectives',
    summary: 'Unions and village collectives took over factories and farms during the Spanish Civil War.',
    profile: { population: 2_900_000, resources: 5, educationLevel: 5, technologyLevel: 5, languages: 2, religiousDiversity: 1, politicalStructure: 'Martial law/Anarchic', economicModel: 'Anarchy', socialOrganization: ['Communalism'], location: 'Earth-based' },
  },
  {
    id: 'alberta-social-credit', civilization: 'Alberta (Social Credit government)', period: '1935–1971', government: 'Provincial parliamentary democracy', economy: 'Social Credit monetary programme (largely blocked) within a market economy',
    summary: 'A populist party promising citizen dividends governed for decades; most of its monetary reforms were struck down as outside provincial powers.',
    profile: { population: 1_000_000, resources: 8, educationLevel: 6, technologyLevel: 6, languages: 2, religiousDiversity: 3, politicalStructure: 'Populism', economicModel: 'Social Credit', socialOrganization: ['Individualism', 'Ethical acts-based'], legalFramework: ['Habeas corpus', 'Trial by peers'], location: 'Earth-based' },
  },
  {
    id: 'british-raj', civilization: 'British India', period: '1858–1947', government: 'Colonial viceroyalty', economy: 'Colonial extraction economy',
    summary: 'A viceroy appointed from London ruled with an elite civil service; revenue and raw materials flowed to the metropole.',
    profile: { population: 300_000_000, resources: 7, educationLevel: 2, technologyLevel: 4, languages: 15, religiousDiversity: 6, politicalStructure: 'Monarchy', economicModel: 'Colonialism', socialOrganization: ['Caste heritage', 'Wealth-based'], legalFramework: ['Executive power as final authority', 'Incarceration without being read your rights or told your charge'], location: 'Earth-based' },
  },
  // ---- off-world analogues: isolated, supply-dependent, hostile frontier ----
  {
    id: 'jamestown', civilization: 'Jamestown colony', period: '1607–1624', government: 'Chartered company council, then martial law', economy: 'Company-owned common store, then private tobacco plots',
    summary: 'A joint-stock company ran the colony from London; starvation led to martial law, and survival came only after private land and a cash crop.',
    offworldAnalogue: true,
    profile: { population: 1_000, resources: 4, educationLevel: 3, technologyLevel: 3, languages: 1, religiousDiversity: 1, politicalStructure: 'Martial law/Anarchic', economicModel: 'Colonialism', socialOrganization: ['Caste heritage', 'Wealth-based'], environmentalChallenges: ['Food insecurity', 'harsh climate'], location: 'Planetary colony' },
  },
  {
    id: 'plymouth', civilization: 'Plymouth Colony', period: '1620–1691', government: 'Self-governing compact (Mayflower Compact), elected governor', economy: 'Common-stock farming, then private allotments; debt to investors',
    summary: 'Settlers bound themselves by a written compact before landing and elected their own governor, while owing their London backers.',
    offworldAnalogue: true,
    profile: { population: 500, resources: 4, educationLevel: 4, technologyLevel: 3, languages: 1, religiousDiversity: 1, politicalStructure: 'Direct democracy', economicModel: 'Communistic', socialOrganization: ['Ethical acts-based', 'Communalism'], environmentalChallenges: ['Food insecurity', 'harsh climate'], location: 'Planetary colony' },
  },
  {
    id: 'colonial-australia', civilization: 'New South Wales penal colony', period: '1788–1823', government: 'Military governor with near-absolute authority', economy: 'Government stores and convict labour',
    summary: 'A naval governor ruled a convict settlement eight months\' sail from Britain, rationing imported stores until local farming took hold.',
    offworldAnalogue: true,
    profile: { population: 10_000, resources: 4, educationLevel: 2, technologyLevel: 3, languages: 1, religiousDiversity: 1, politicalStructure: 'Martial law/Anarchic', economicModel: 'Colonialism', socialOrganization: ['Caste heritage'], environmentalChallenges: ['Food insecurity', 'Water scarcity'], legalFramework: ['Executive power as final authority', 'Capital punishment is available'], location: 'Planetary colony' },
  },
  {
    id: 'hudsons-bay', civilization: 'Hudson\'s Bay Company territories', period: '1670–1870', government: 'Chartered-company rule', economy: 'Fur-trade monopoly with posts supplied by annual ships',
    summary: 'A London company held monopoly rights over a vast subarctic region, governing small trading posts that depended on a yearly supply ship.',
    offworldAnalogue: true,
    profile: { population: 5_000, resources: 6, educationLevel: 3, technologyLevel: 3, languages: 4, religiousDiversity: 2, politicalStructure: 'Monarchy', economicModel: 'Corporatism', socialOrganization: ['Seniority-based'], environmentalChallenges: ['harsh climate', 'Food insecurity'], climate: ['Arctic'], location: 'Planetary colony' },
  },
  {
    id: 'antarctic-treaty-stations', civilization: 'Antarctic research stations', period: '1959–present', government: 'National station leaders under an international treaty regime', economy: 'Fully state-funded, supply-dependent, non-commercial',
    summary: 'Small crews live under station commanders in an extreme environment, entirely supplied from outside; territorial claims are frozen by treaty.',
    offworldAnalogue: true,
    profile: { population: 4_000, resources: 1, educationLevel: 9, technologyLevel: 8, languages: 10, religiousDiversity: 3, politicalStructure: 'Representative democracy', economicModel: 'Mixed system', socialOrganization: ['Knowledge-based', 'Merit-based'], healthcare: ['Universal access', 'Emergency response'], resourceManagement: ['Energy distribution', 'Food security', 'Water management', 'Waste management'], environmentalChallenges: ['harsh climate', 'Limited space', 'Energy scarcity'], location: 'Space station or space-traveling community' },
  },
  {
    id: 'iss', civilization: 'International Space Station', period: '1998–present', government: 'Commander-led crew under an intergovernmental agreement', economy: 'Publicly funded, fully resupplied from Earth',
    summary: 'A small multinational crew follows a commander and mission control, under an agreement that applies each partner\'s law to its own modules and nationals.',
    offworldAnalogue: true,
    profile: { population: 7, resources: 1, educationLevel: 10, technologyLevel: 10, languages: 2, religiousDiversity: 2, politicalStructure: 'AI-run', economicModel: 'AI-managed', socialOrganization: ['Knowledge-based', 'Merit-based'], healthcare: ['Emergency response', 'Research-based medicine'], resourceManagement: ['Energy distribution', 'Water management', 'Food security', 'Waste management'], environmentalChallenges: ['High radiation', 'Limited space'], location: 'Space station or space-traveling community' },
  },
  {
    id: 'pitcairn', civilization: 'Pitcairn Island', period: '1790–present', government: 'Island council under a distant administrator', economy: 'Subsistence with shipping-dependent imports',
    summary: 'A tiny, isolated community founded by mutineers that governs itself through a council and relies on infrequent ships.',
    offworldAnalogue: true,
    profile: { population: 50, resources: 3, educationLevel: 4, technologyLevel: 4, languages: 1, religiousDiversity: 1, politicalStructure: 'Direct democracy', economicModel: 'Barter', socialOrganization: ['Communalism', 'Seniority-based'], environmentalChallenges: ['Limited space', 'Food insecurity'], location: 'Planetary colony' },
  },
];
