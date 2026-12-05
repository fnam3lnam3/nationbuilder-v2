import { TREATIES, TreatyRecord } from '../data/treaties';
import type { HistoricalAnalysis, HistoricalMatch, MatchSet } from './historicalMatch';

/**
 * Treaty citation red-team.
 *
 * Every treaty the app is about to show is checked before it reaches the user:
 *   1. Registry check: name/alias lookup in src/data/treaties.ts, then year and
 *      article number checks. Wrong years are corrected, impossible article
 *      numbers are removed, and the user is told.
 *   2. Anything not in the registry goes to a reviewer (a second, adversarial
 *      Claude call on the server; see netlify/lib/treatyRedTeam.ts) that must
 *      positively confirm the instrument exists.
 *   3. Structured citations that are still unconfirmed are dropped. Mentions in
 *      prose are removed if the reviewer calls them fabricated or misattributed,
 *      and marked "(citation unverified)" if nobody could confirm them.
 */

export interface Citation {
  name: string;
  year?: number;
  article?: string;
  /** What the citation is used to support. */
  relevance?: string;
}

export type CitationStatus = 'verified' | 'corrected' | 'ai-verified';

export interface CheckedCitation {
  cited: Citation;
  status: CitationStatus;
  /** Registry id when it matched the registry. */
  id?: string;
  name: string;
  year: number;
  article?: string;
  kind: TreatyRecord['kind'];
  notes: string[];
}

export type Verdict = 'verified' | 'misattributed' | 'fabricated' | 'not_a_citation' | 'unsure';
export interface ReviewVerdict {
  index: number;
  verdict: Verdict;
  correctName?: string;
  correctYear?: number;
  note?: string;
}
export type Reviewer = (items: Citation[]) => Promise<ReviewVerdict[]>;

export interface CitationReview {
  checked: number;
  dropped: { name: string; reason: string }[];
  corrected: { name: string; notes: string[] }[];
  flagged: string[];
  reviewer: 'registry-only' | 'registry+ai';
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

export function normalizeName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[‐-―]/g, '-')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9-]+/g, ' ')
    .replace(/\b(the|a|an)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Aliases that name more than one real treaty; a year is needed to pick one. */
const AMBIGUOUS = new Set(['treaty of paris']);

interface Key {
  key: string;
  rec: TreatyRecord;
  acronym: boolean;
}
const KEYS: Key[] = TREATIES.flatMap(rec =>
  [rec.name, ...rec.aliases].map(n => ({ key: normalizeName(n), rec, acronym: /^[A-Z]{2,6}$/.test(n) })),
);

export function findTreaty(name: string, year?: number): TreatyRecord | undefined {
  const n = normalizeName(name.replace(/\(\d{4}\)/, ''));
  if (!n) return undefined;
  if (AMBIGUOUS.has(n)) {
    const hit = TREATIES.find(t => [t.name, ...t.aliases].some(a => normalizeName(a.replace(/\(\d{4}\)/, '')) === n) && (t.year === year || t.inForce === year));
    return hit;
  }
  const exact = KEYS.find(k => k.key === n);
  if (exact) return exact.rec;
  // "1967 Outer Space Treaty", "the UN Charter's ..." — a full alias inside the citation.
  const contained = KEYS.filter(k => !k.acronym && k.key.length >= 8 && !AMBIGUOUS.has(k.key) && ` ${n} `.includes(` ${k.key} `)).sort(
    (a, b) => b.key.length - a.key.length,
  );
  return contained[0]?.rec;
}

const articleNumber = (a?: string) => {
  const m = a?.match(/\d+/);
  return m ? Number(m[0]) : undefined;
};

/** Registry check only. Returns undefined when the registry does not know it. */
export function checkAgainstRegistry(c: Citation): CheckedCitation | undefined {
  const rec = findTreaty(c.name, c.year);
  if (!rec) return undefined;
  const notes: string[] = [];
  let article = c.article?.trim() || undefined;
  if (c.year && c.year !== rec.year && c.year !== rec.inForce) {
    notes.push(`Year corrected from ${c.year} to ${rec.year}.`);
  }
  const n = articleNumber(article);
  if (article && rec.articles && n && n > rec.articles) {
    notes.push(`Article ${n} does not exist (the ${rec.name} has ${rec.articles} articles); reference removed.`);
    article = undefined;
  }
  if (rec.kind !== 'treaty') {
    const label = rec.kind === 'non-binding' ? 'a non-binding agreement' : rec.kind === 'declaration' ? 'a declaration' : 'a charter';
    notes.push(`Not a treaty: ${label}.`);
  }
  if (normalizeName(c.name) !== normalizeName(rec.name) && !rec.aliases.some(a => normalizeName(a) === normalizeName(c.name))) {
    notes.push(`Cited as "${c.name}".`);
  }
  const corrected = notes.some(x => x.startsWith('Year corrected') || x.startsWith('Article'));
  return { cited: c, status: corrected ? 'corrected' : 'verified', id: rec.id, name: rec.name, year: rec.year, article, kind: rec.kind, notes };
}

// ---------------------------------------------------------------------------
// Finding citations in prose
// ---------------------------------------------------------------------------

const KEYWORD = '(?:Treaty|Treaties|Convention|Covenant|Protocol|Agreement|Accords?|Pact|Statute)';
const CAP = "[A-Z][\\w'’–-]*";
/** First word after the keyword ("Treaty of …", "Convention on …"). "and" is not allowed here so
 *  "the X Treaty and the Y Treaty" stays two citations. */
const FIRST_LINK = '(?:of|on|for|against|to|concerning|relating\\s+to|between|de|du)';
const LINK = '(?:of|on|for|against|to|the|and|in|de|du)';
/** A capitalised word that is not itself an instrument keyword. */
const NAME_WORD = `(?!${KEYWORD}\\b)${CAP}`;
const PROSE_RE = new RegExp(
  `(?:(\\b\\d{4})\\s+)?((?:${NAME_WORD}\\s+){0,6}${KEYWORD}(?:\\s+${FIRST_LINK}\\s+(?:the\\s+)?${NAME_WORD}(?:\\s+(?:${LINK}\\s+)*${NAME_WORD})*(?:\\s+${KEYWORD})?)?)(?:\\s*\\((\\d{4})\\))?`,
  'g',
);
/** Sentence starters / generic words that are not part of a name. */
const LEADING_NOISE = /^(?:(?:The|A|An|This|That|Its|Their|Under|By|Via|Per|And|Signed|Like|Unlike|After|Before|Since)\s+)+/;

export interface Mention {
  text: string;
  name: string;
  year?: number;
}

export function extractMentions(text: string): Mention[] {
  const out: Mention[] = [];
  const seen = new Set<string>();
  const push = (m: Mention) => {
    const k = normalizeName(m.name);
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push(m);
  };
  for (const m of text.matchAll(PROSE_RE)) {
    const name = m[2].replace(LEADING_NOISE, '').trim();
    const year = Number(m[3] ?? m[1]) || undefined;
    // "the Convention on the Rights of the Child and the Outer Space Treaty" is two citations,
    // but "… of Human Rights and Fundamental Freedoms" is one: split only when the right-hand
    // side has its own keyword and the whole is not a registry name.
    const parts = KEYS.some(k => k.key === normalizeName(name))
      ? [name]
      : name.split(/\s+and\s+(?:the\s+)?/).reduce<string[]>((acc, part) => {
          if (acc.length && !new RegExp(`\\b${KEYWORD}\\b`).test(part)) acc[acc.length - 1] += ` and ${part}`;
          else acc.push(part);
          return acc;
        }, []);
    parts.forEach((part, i) => {
      // A bare keyword ("the Treaty", "an Agreement") is not a citation.
      if (new RegExp(`^${KEYWORD}$`).test(part)) return;
      push({ text: parts.length === 1 ? m[0].trim() : part, name: part, year: i === parts.length - 1 ? year : undefined });
    });
  }
  // Registry names that the keyword pattern cannot see (Magna Carta, UDHR, UN Charter, acronyms).
  for (const k of KEYS) {
    const src = [k.rec.name, ...k.rec.aliases].find(a => normalizeName(a) === k.key)!;
    const re = k.acronym
      ? new RegExp(`\\b${src}\\b`)
      : new RegExp(`\\b${src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}\\b`, 'i');
    const hit = text.match(re);
    // Skip names already covered, including ones nested in a longer citation
    // ("… to the Antarctic Treaty" inside the Madrid Protocol's full name).
    if (hit && !out.some(o => findTreaty(o.name, o.year)?.id === k.rec.id || o.text.toLowerCase().includes(hit[0].toLowerCase()))) {
      push({ text: hit[0], name: hit[0] });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Full pass over an analysis
// ---------------------------------------------------------------------------

const matchStrings = (m: HistoricalMatch) => [m.reasoning, m.system, ...m.parallels, ...m.differences];
const setStrings = (s: MatchSet) => [
  ...matchStrings(s.government),
  ...matchStrings(s.economy),
  ...s.runnersUp.government.flatMap(matchStrings),
  ...s.runnersUp.economy.flatMap(matchStrings),
];

function mapStrings(a: HistoricalAnalysis, f: (s: string) => string): HistoricalAnalysis {
  const mm = (m: HistoricalMatch): HistoricalMatch => ({
    ...m,
    reasoning: f(m.reasoning),
    system: f(m.system),
    parallels: m.parallels.map(f).filter(Boolean),
    differences: m.differences.map(f).filter(Boolean),
  });
  const ms = (s: MatchSet): MatchSet => ({
    government: mm(s.government),
    economy: mm(s.economy),
    runnersUp: { government: s.runnersUp.government.map(mm), economy: s.runnersUp.economy.map(mm) },
  });
  return { ...a, asDesigned: ms(a.asDesigned), offworld: ms(a.offworld), summary: f(a.summary), caveats: a.caveats.map(f).filter(Boolean) };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function removeSentencesWith(text: string, needle: string): string {
  const parts = text.split(/(?<=[.!?])\s+/);
  const kept = parts.filter(p => !p.toLowerCase().includes(needle.toLowerCase()));
  return kept.join(' ').trim();
}

function flagMention(text: string, needle: string): string {
  return text.replace(new RegExp(`${escapeRe(needle)}(?!\\s*\\(citation unverified\\))`, 'g'), `${needle} (citation unverified)`);
}

export async function redTeamAnalysis(
  analysis: HistoricalAnalysis,
  structured: Citation[] = [],
  reviewer?: Reviewer,
): Promise<HistoricalAnalysis> {
  const review: CitationReview = { checked: 0, dropped: [], corrected: [], flagged: [], reviewer: reviewer ? 'registry+ai' : 'registry-only' };

  // 1. Collect everything cited: the structured list plus mentions in prose.
  const allText = [analysis.summary, ...analysis.caveats, ...setStrings(analysis.asDesigned), ...setStrings(analysis.offworld)].join('\n');
  const mentions = extractMentions(allText);
  const sameName = (a: string, b: string) => normalizeName(a) === normalizeName(b);
  const candidates: { c: Citation; mention?: Mention; structured: boolean }[] = [
    ...structured.map(c => ({ c, mention: mentions.find(m => sameName(m.name, c.name)), structured: true })),
    ...mentions
      .filter(m => !structured.some(s => normalizeName(s.name) === normalizeName(m.name)))
      .map(m => ({ c: { name: m.name, year: m.year }, mention: m, structured: false })),
  ];
  review.checked = candidates.length;

  // 2. Registry pass.
  const registry = candidates.map(x => checkAgainstRegistry(x.c));
  const unknown = candidates.map((x, i) => ({ ...x, i })).filter(x => !registry[x.i]);

  // 3. Adversarial review for the rest.
  let verdicts: ReviewVerdict[] = [];
  if (reviewer && unknown.length) {
    try {
      verdicts = await reviewer(unknown.map(u => u.c));
    } catch {
      verdicts = [];
    }
  }

  const confirmed: CheckedCitation[] = [];
  let out = analysis;
  candidates.forEach((x, i) => {
    const reg = registry[i];
    if (reg) {
      if (!confirmed.some(c => c.id === reg.id)) confirmed.push(reg);
      if (reg.status === 'corrected') review.corrected.push({ name: reg.name, notes: reg.notes });
      return;
    }
    const v = verdicts.find(vv => vv.index === unknown.findIndex(u => u.i === i));
    if (v?.verdict === 'not_a_citation') return; // e.g. "Constitutional Convention" (an event)
    if (v?.verdict === 'verified') {
      const corrected = v.correctName ? checkAgainstRegistry({ ...x.c, name: v.correctName, year: v.correctYear ?? x.c.year }) : undefined;
      confirmed.push(
        corrected ?? {
          cited: x.c,
          status: 'ai-verified',
          name: v.correctName || x.c.name,
          year: v.correctYear ?? x.c.year ?? 0,
          article: x.c.article,
          kind: 'treaty',
          notes: ['Not in the built-in registry; confirmed by the AI reviewer.', ...(v.note ? [v.note] : [])],
        },
      );
      return;
    }
    const reason =
      v?.verdict === 'fabricated' ? 'Reviewer could not find any such instrument.'
      : v?.verdict === 'misattributed' ? `Misattributed${v.note ? `: ${v.note}` : '.'}`
      : reviewer ? 'Reviewer could not confirm it.' : 'Not in the registry and no reviewer available.';
    const definite = v?.verdict === 'fabricated' || v?.verdict === 'misattributed';
    if (x.mention) {
      const needle = x.mention.name;
      out = mapStrings(out, s => (definite ? removeSentencesWith(s, needle) : flagMention(s, needle)));
    }
    // Structured citations never survive unconfirmed; prose mentions are flagged unless clearly wrong.
    if (x.structured || definite) review.dropped.push({ name: x.c.name, reason });
    else review.flagged.push(x.c.name);
  });

  // Wrong years in prose: replace "(1966)" style years next to a corrected treaty.
  for (const c of review.corrected) {
    const rec = TREATIES.find(t => t.name === c.name);
    if (!rec) continue;
    out = mapStrings(out, s =>
      s.replace(new RegExp(`(\\b\\d{4})(\\s+(?:the\\s+)?${escapeRe(rec.name)})`, 'g'), (m, y, rest) =>
        Number(y) === rec.year || Number(y) === rec.inForce ? m : `${rec.year}${rest}`,
      ),
    );
  }

  return { ...out, treaties: confirmed, citationReview: review };
}
