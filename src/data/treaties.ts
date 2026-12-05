/**
 * Registry of real international instruments the app may cite.
 *
 * A citation is only shown to users if it matches an entry here (or passes the
 * AI red-team review, see netlify/lib/treatyRedTeam.ts). Years are the year
 * the text was signed/adopted; `inForce` is the year it took effect.
 * `articles` is the number of articles in the main text, used to catch
 * citations of articles that do not exist. Leave it out when unsure.
 *
 * `kind` matters: a declaration or a non-binding accord is not a treaty, and
 * the app says so instead of calling it one.
 */
export type InstrumentKind = 'treaty' | 'declaration' | 'non-binding' | 'charter';

export interface TreatyRecord {
  id: string;
  name: string;
  aliases: string[];
  year: number;
  inForce?: number;
  kind: InstrumentKind;
  articles?: number;
  subject: string;
}

export const TREATIES: TreatyRecord[] = [
  // ---- space ----
  { id: 'outer-space-treaty', name: 'Outer Space Treaty', aliases: ['Treaty on Principles Governing the Activities of States in the Exploration and Use of Outer Space, including the Moon and Other Celestial Bodies', 'OST'], year: 1967, inForce: 1967, kind: 'treaty', articles: 17, subject: 'Space is free for exploration by all states and not subject to national appropriation; states are responsible for their nationals\' activities in space.' },
  { id: 'rescue-agreement', name: 'Rescue Agreement', aliases: ['Agreement on the Rescue of Astronauts, the Return of Astronauts and the Return of Objects Launched into Outer Space', 'Astronaut Rescue Agreement'], year: 1968, inForce: 1968, kind: 'treaty', articles: 10, subject: 'Duty to assist and return astronauts and space objects.' },
  { id: 'liability-convention', name: 'Liability Convention', aliases: ['Convention on International Liability for Damage Caused by Space Objects', 'Space Liability Convention'], year: 1972, inForce: 1972, kind: 'treaty', articles: 28, subject: 'Launching states are liable for damage caused by their space objects.' },
  { id: 'registration-convention', name: 'Registration Convention', aliases: ['Convention on Registration of Objects Launched into Outer Space'], year: 1975, inForce: 1976, kind: 'treaty', articles: 12, subject: 'Registration of space objects with the UN.' },
  { id: 'moon-agreement', name: 'Moon Agreement', aliases: ['Agreement Governing the Activities of States on the Moon and Other Celestial Bodies', 'Moon Treaty'], year: 1979, inForce: 1984, kind: 'treaty', articles: 21, subject: 'Celestial bodies\' resources as the common heritage of mankind; few states are parties.' },
  { id: 'artemis-accords', name: 'Artemis Accords', aliases: [], year: 2020, kind: 'non-binding', subject: 'Non-binding principles for civil space exploration, including safety zones and resource extraction.' },
  { id: 'iss-iga', name: 'International Space Station Intergovernmental Agreement', aliases: ['ISS Intergovernmental Agreement', 'Space Station Intergovernmental Agreement', 'ISS IGA'], year: 1998, inForce: 2001, kind: 'treaty', subject: 'Framework for ISS cooperation; each partner keeps jurisdiction over its own elements and nationals.' },
  // ---- polar / commons ----
  { id: 'antarctic-treaty', name: 'Antarctic Treaty', aliases: [], year: 1959, inForce: 1961, kind: 'treaty', articles: 14, subject: 'Antarctica reserved for peaceful purposes and science; territorial claims frozen.' },
  { id: 'madrid-protocol', name: 'Protocol on Environmental Protection to the Antarctic Treaty', aliases: ['Madrid Protocol', 'Antarctic Environmental Protocol'], year: 1991, inForce: 1998, kind: 'treaty', subject: 'Bans mineral resource activities in Antarctica other than science.' },
  { id: 'svalbard-treaty', name: 'Svalbard Treaty', aliases: ['Spitsbergen Treaty', 'Treaty concerning the Archipelago of Spitsbergen'], year: 1920, inForce: 1925, kind: 'treaty', subject: 'Norwegian sovereignty over Svalbard with equal economic access for parties.' },
  { id: 'unclos', name: 'United Nations Convention on the Law of the Sea', aliases: ['UNCLOS', 'Law of the Sea Convention', 'Law of the Sea Treaty'], year: 1982, inForce: 1994, kind: 'treaty', articles: 320, subject: 'Maritime zones, navigation and the deep seabed as common heritage.' },
  // ---- UN system and treaty law ----
  { id: 'un-charter', name: 'Charter of the United Nations', aliases: ['UN Charter', 'United Nations Charter'], year: 1945, inForce: 1945, kind: 'treaty', articles: 111, subject: 'Founding treaty of the UN; limits on the use of force.' },
  { id: 'vclt', name: 'Vienna Convention on the Law of Treaties', aliases: ['VCLT'], year: 1969, inForce: 1980, kind: 'treaty', articles: 85, subject: 'How treaties are made, interpreted and ended.' },
  { id: 'vcdr', name: 'Vienna Convention on Diplomatic Relations', aliases: [], year: 1961, inForce: 1964, kind: 'treaty', articles: 53, subject: 'Diplomatic immunity and missions.' },
  // ---- human rights ----
  { id: 'udhr', name: 'Universal Declaration of Human Rights', aliases: ['UDHR'], year: 1948, kind: 'declaration', articles: 30, subject: 'Foundational statement of human rights adopted by the UN General Assembly (not itself a treaty).' },
  { id: 'iccpr', name: 'International Covenant on Civil and Political Rights', aliases: ['ICCPR'], year: 1966, inForce: 1976, kind: 'treaty', articles: 53, subject: 'Civil and political rights including fair trial, liberty and expression.' },
  { id: 'icescr', name: 'International Covenant on Economic, Social and Cultural Rights', aliases: ['ICESCR'], year: 1966, inForce: 1976, kind: 'treaty', articles: 31, subject: 'Rights to work, health, education and an adequate standard of living.' },
  { id: 'genocide-convention', name: 'Convention on the Prevention and Punishment of the Crime of Genocide', aliases: ['Genocide Convention'], year: 1948, inForce: 1951, kind: 'treaty', articles: 19, subject: 'Defines genocide and obliges states to prevent and punish it.' },
  { id: 'refugee-convention', name: 'Convention Relating to the Status of Refugees', aliases: ['Refugee Convention', '1951 Refugee Convention'], year: 1951, inForce: 1954, kind: 'treaty', articles: 46, subject: 'Defines refugees and the principle of non-refoulement.' },
  { id: 'cat', name: 'Convention against Torture and Other Cruel, Inhuman or Degrading Treatment or Punishment', aliases: ['Convention against Torture', 'UN Convention against Torture', 'CAT'], year: 1984, inForce: 1987, kind: 'treaty', articles: 33, subject: 'Absolute prohibition of torture.' },
  { id: 'cedaw', name: 'Convention on the Elimination of All Forms of Discrimination against Women', aliases: ['CEDAW'], year: 1979, inForce: 1981, kind: 'treaty', articles: 30, subject: 'Equality for women.' },
  { id: 'crc', name: 'Convention on the Rights of the Child', aliases: ['UNCRC', 'CRC'], year: 1989, inForce: 1990, kind: 'treaty', articles: 54, subject: 'Rights of children.' },
  { id: 'cerd', name: 'International Convention on the Elimination of All Forms of Racial Discrimination', aliases: ['ICERD', 'CERD'], year: 1965, inForce: 1969, kind: 'treaty', subject: 'Prohibits racial discrimination.' },
  { id: 'crpd', name: 'Convention on the Rights of Persons with Disabilities', aliases: ['CRPD'], year: 2006, inForce: 2008, kind: 'treaty', subject: 'Rights of disabled people.' },
  { id: 'echr', name: 'European Convention on Human Rights', aliases: ['Convention for the Protection of Human Rights and Fundamental Freedoms', 'ECHR'], year: 1950, inForce: 1953, kind: 'treaty', articles: 59, subject: 'Regional human rights treaty enforced by the European Court of Human Rights.' },
  { id: 'achr', name: 'American Convention on Human Rights', aliases: ['Pact of San José', 'Pact of San Jose'], year: 1969, inForce: 1978, kind: 'treaty', subject: 'Inter-American human rights treaty.' },
  { id: 'achpr', name: 'African Charter on Human and Peoples\' Rights', aliases: ['Banjul Charter'], year: 1981, inForce: 1986, kind: 'treaty', subject: 'African regional human rights treaty.' },
  // ---- war and weapons ----
  { id: 'geneva-conventions', name: 'Geneva Conventions', aliases: ['Geneva Conventions of 1949', 'Fourth Geneva Convention'], year: 1949, inForce: 1950, kind: 'treaty', subject: 'Protection of wounded soldiers, prisoners of war and civilians in armed conflict.' },
  { id: 'rome-statute', name: 'Rome Statute of the International Criminal Court', aliases: ['Rome Statute'], year: 1998, inForce: 2002, kind: 'treaty', articles: 128, subject: 'Creates the International Criminal Court.' },
  { id: 'npt', name: 'Treaty on the Non-Proliferation of Nuclear Weapons', aliases: ['Non-Proliferation Treaty', 'Nuclear Non-Proliferation Treaty', 'NPT'], year: 1968, inForce: 1970, kind: 'treaty', articles: 11, subject: 'Limits the spread of nuclear weapons.' },
  { id: 'ptbt', name: 'Partial Nuclear Test Ban Treaty', aliases: ['Partial Test Ban Treaty', 'Limited Test Ban Treaty', 'PTBT', 'LTBT'], year: 1963, inForce: 1963, kind: 'treaty', subject: 'Bans nuclear tests in the atmosphere, in space and under water.' },
  { id: 'bwc', name: 'Biological Weapons Convention', aliases: ['BWC'], year: 1972, inForce: 1975, kind: 'treaty', subject: 'Bans biological weapons.' },
  { id: 'cwc', name: 'Chemical Weapons Convention', aliases: ['CWC'], year: 1993, inForce: 1997, kind: 'treaty', subject: 'Bans chemical weapons.' },
  { id: 'kellogg-briand', name: 'Kellogg–Briand Pact', aliases: ['Kellogg-Briand Pact', 'Pact of Paris', 'General Treaty for Renunciation of War'], year: 1928, inForce: 1929, kind: 'treaty', subject: 'Renounced war as an instrument of national policy.' },
  { id: 'north-atlantic-treaty', name: 'North Atlantic Treaty', aliases: ['Washington Treaty', 'NATO Treaty'], year: 1949, inForce: 1949, kind: 'treaty', articles: 14, subject: 'Founds NATO; collective defence in Article 5.' },
  // ---- environment ----
  { id: 'unfccc', name: 'United Nations Framework Convention on Climate Change', aliases: ['UNFCCC'], year: 1992, inForce: 1994, kind: 'treaty', subject: 'Framework for international climate cooperation.' },
  { id: 'kyoto', name: 'Kyoto Protocol', aliases: [], year: 1997, inForce: 2005, kind: 'treaty', subject: 'Binding emission targets for developed countries.' },
  { id: 'paris-agreement', name: 'Paris Agreement', aliases: ['Paris Climate Agreement', 'Paris Climate Accord'], year: 2015, inForce: 2016, kind: 'treaty', articles: 29, subject: 'Limits warming to well below 2 °C through national pledges.' },
  { id: 'montreal-protocol', name: 'Montreal Protocol', aliases: ['Montreal Protocol on Substances that Deplete the Ozone Layer'], year: 1987, inForce: 1989, kind: 'treaty', subject: 'Phases out ozone-depleting substances.' },
  { id: 'cbd', name: 'Convention on Biological Diversity', aliases: ['CBD', 'Biodiversity Convention'], year: 1992, inForce: 1993, kind: 'treaty', subject: 'Conservation and sustainable use of biodiversity.' },
  // ---- trade and integration ----
  { id: 'gatt', name: 'General Agreement on Tariffs and Trade', aliases: ['GATT'], year: 1947, inForce: 1948, kind: 'treaty', subject: 'Reduced tariffs among members; precursor of the WTO.' },
  { id: 'marrakesh', name: 'Marrakesh Agreement Establishing the World Trade Organization', aliases: ['Marrakesh Agreement', 'WTO Agreement'], year: 1994, inForce: 1995, kind: 'treaty', subject: 'Creates the WTO.' },
  { id: 'treaty-of-rome', name: 'Treaty of Rome', aliases: ['Treaty establishing the European Economic Community', 'EEC Treaty'], year: 1957, inForce: 1958, kind: 'treaty', subject: 'Created the European Economic Community.' },
  { id: 'maastricht', name: 'Maastricht Treaty', aliases: ['Treaty on European Union'], year: 1992, inForce: 1993, kind: 'treaty', subject: 'Created the European Union.' },
  // ---- historical ----
  { id: 'westphalia', name: 'Peace of Westphalia', aliases: ['Treaty of Westphalia', 'Treaties of Westphalia', 'Treaty of Münster', 'Treaty of Osnabrück'], year: 1648, inForce: 1648, kind: 'treaty', subject: 'Ended the Thirty Years\' War; often linked to the idea of state sovereignty.' },
  { id: 'tordesillas', name: 'Treaty of Tordesillas', aliases: [], year: 1494, inForce: 1494, kind: 'treaty', subject: 'Divided newly found lands outside Europe between Portugal and Castile.' },
  { id: 'treaty-of-paris-1783', name: 'Treaty of Paris (1783)', aliases: ['Treaty of Paris'], year: 1783, inForce: 1784, kind: 'treaty', subject: 'Ended the American Revolutionary War. Several other treaties share the name; a year is needed.' },
  { id: 'congress-of-vienna', name: 'Final Act of the Congress of Vienna', aliases: ['Congress of Vienna', 'Vienna Final Act'], year: 1815, inForce: 1815, kind: 'treaty', subject: 'Reorganised Europe after the Napoleonic Wars.' },
  { id: 'versailles', name: 'Treaty of Versailles', aliases: [], year: 1919, inForce: 1920, kind: 'treaty', subject: 'Peace treaty ending the First World War with Germany.' },
  { id: 'nanking', name: 'Treaty of Nanking', aliases: ['Treaty of Nanjing'], year: 1842, inForce: 1843, kind: 'treaty', subject: 'Ended the First Opium War; ceded Hong Kong Island to Britain.' },
  { id: 'waitangi', name: 'Treaty of Waitangi', aliases: ['Te Tiriti o Waitangi'], year: 1840, inForce: 1840, kind: 'treaty', subject: 'Agreement between the British Crown and Māori chiefs.' },
  { id: 'magna-carta', name: 'Magna Carta', aliases: ['Magna Carta Libertatum', 'Great Charter'], year: 1215, kind: 'charter', subject: 'English royal charter limiting the king\'s power; a precursor of due process (not a treaty).' },
];
