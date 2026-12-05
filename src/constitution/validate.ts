import { AssessmentData } from '../types';
import { normalizeAssessment } from '../utils/normalizeAssessment';
import { Constitution } from './generate';

/**
 * Consistency checks for a generated constitution. Returns a list of
 * problems (empty = valid). Used by the tests over every combination of
 * political structure and economic model, and available to the UI.
 */
export function validateConstitution(k: Constitution, input: AssessmentData): string[] {
  const d = normalizeAssessment(input);
  const problems: string[] = [];
  const all = [k.preamble, ...k.articles.flatMap(a => a.clauses.map(c => c.text)), k.amendmentProcess, k.adoptionMechanism, k.lawmakingProcess].join('\n');

  // Structure
  k.articles.forEach((a, i) => {
    if (a.number !== i + 1) problems.push(`Article ${a.title} is numbered ${a.number}, expected ${i + 1}.`);
    if (!a.clauses.length) problems.push(`Article ${a.title} is empty.`);
    a.clauses.forEach(c => {
      if (!c.text.trim()) problems.push(`Empty clause ${c.id}.`);
      if (/\b(undefined|null|NaN)\b/.test(c.text)) problems.push(`Clause ${c.id} contains a placeholder.`);
      if (/\s{2,}/.test(c.text)) problems.push(`Clause ${c.id} has stray spacing.`);
    });
  });
  const ids = k.articles.flatMap(a => a.clauses.map(c => c.id));
  if (new Set(ids).size !== ids.length) problems.push('Duplicate clause ids.');
  if (/Uncertain\./.test(all)) problems.push('An uncertain choice was not resolved.');

  // Head of state is the same everywhere
  const hos = k.institutions.headOfState;
  if (!k.signatureBlock.includes(hos)) problems.push(`Signature block lacks the head of state (${hos}).`);
  if (!all.includes(hos)) problems.push(`Head of state (${hos}) is never named in the text.`);
  const wrongTitles: Record<string, RegExp> = {
    Monarch: /\bPresident\b(?! of the (Supreme Court|Corporate Chamber))|\bPrime Minister\b/,
    'Supreme Religious Leader': /\bPresident\b(?! of the Supreme Court)|\bMonarch\b|\bPrime Minister\b/,
    'Leader of the Nation': /\bMonarch\b|\bPrime Minister\b/,
    President: /\bMonarch\b/,
  };
  const wrong = wrongTitles[hos];
  if (wrong && hos === 'Monarch' && !/Prime Minister/.test(k.institutions.executive) && wrong.test(all)) problems.push('A monarchy mentions a president or prime minister.');
  if (wrong && hos !== 'Monarch' && wrong.test(all)) problems.push(`Text names an office that does not fit a ${hos}.`);

  // Democratic language only in democracies
  if (!k.institutions.democratic && /All public power comes from the people|free, secret/.test(all)) problems.push('Non-democratic constitution claims popular sovereignty or free elections.');

  // Every chosen legal option is reflected in some clause
  for (const opt of d.legalFramework) {
    if (!ids.length || !k.articles.some(a => a.clauses.some(c => c.from.includes(`legalFramework:${opt}`)))) {
      problems.push(`Legal choice not reflected: ${opt}.`);
    }
  }
  // Nothing asserted that was not chosen
  if (!d.legalFramework.includes('Capital punishment is available') && /death penalty/i.test(all)) problems.push('Mentions the death penalty without it being chosen.');
  if (!d.legalFramework.includes('Habeas corpus') && /brought promptly before a judge/.test(all)) problems.push('Asserts habeas corpus without it being chosen.');

  // Contradictions must be resolved and disclosed
  const habeas = d.legalFramework.includes('Habeas corpus');
  const detention = d.legalFramework.includes('Incarceration without being read your rights or told your charge');
  if (habeas && detention) {
    if (!k.notes.some(n => n.severity === 'conflict' && /habeas/i.test(n.message))) problems.push('Habeas corpus vs detention conflict not disclosed.');
    if (/may detain a person without first stating the charge/.test(all)) problems.push('Unqualified detention clause alongside habeas corpus.');
  }

  // Amendment text is single-sourced
  const amendmentArticle = k.articles.find(a => a.id === 'amendment');
  if (!amendmentArticle || amendmentArticle.clauses[0].text !== k.amendmentProcess) problems.push('Amendment article and amendment process differ.');

  // Citations: all verified by the registry
  for (const c of k.citations) if (c.status !== 'verified') problems.push(`Unverified citation: ${c.name}.`);
  const citedInText = all.match(/\(([^()]*?(?:Treaty|Agreement|Convention)[^()]*?), (\d{4})/g) ?? [];
  if (citedInText.length && !k.citations.length) problems.push('Text cites treaties that are not in the citation list.');

  return problems;
}
