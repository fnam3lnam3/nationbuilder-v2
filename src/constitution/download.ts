import { Constitution, constitutionToMarkdown, constitutionToText } from './generate';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'constitution';

export function downloadConstitution(k: Constitution, format: 'md' | 'txt') {
  const body = format === 'md' ? constitutionToMarkdown(k) : constitutionToText(k);
  const blob = new Blob([body], { type: format === 'md' ? 'text/markdown' : 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug(k.title)}.${format}`;
  a.click();
  URL.revokeObjectURL(url);
}
