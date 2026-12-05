import { AlertTriangle, Info, ScrollText, FileDown, FileText } from 'lucide-react';
import { Constitution } from '../constitution/generate';
import { downloadConstitution } from '../constitution/download';

const NOTE_STYLE = {
  conflict: 'border-red-200 bg-red-50 text-red-900',
  tension: 'border-amber-200 bg-amber-50 text-amber-900',
  info: 'border-blue-200 bg-blue-50 text-blue-900',
} as const;

export default function ConstitutionView({ constitution: k }: { constitution: Constitution }) {
  return (
    <article className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-2xl font-bold text-gray-900">{k.title}</h3>
          <p className="mt-1 text-sm text-gray-500">
            {k.basis.politicalStructure} · {k.basis.economicModel} · {k.articles.length} articles
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => downloadConstitution(k, 'md')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <FileDown className="h-4 w-4" /> Markdown
          </button>
          <button
            onClick={() => downloadConstitution(k, 'txt')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <FileText className="h-4 w-4" /> Text
          </button>
        </div>
      </header>

      {k.notes.length > 0 && (
        <section className="mt-6 space-y-2" aria-label="Drafting notes">
          <h4 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Drafting notes</h4>
          {k.notes.map(n => (
            <div key={n.message} className={`flex gap-2 rounded-lg border p-3 text-sm ${NOTE_STYLE[n.severity]}`}>
              {n.severity === 'info' ? <Info className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
              <p>
                <span className="font-medium">{n.message}</span> {n.resolution}
              </p>
            </div>
          ))}
        </section>
      )}

      <section className="mt-6">
        <h4 className="text-lg font-semibold text-gray-800">Preamble</h4>
        <p className="mt-2 italic leading-relaxed text-gray-700">{k.preamble}</p>
      </section>

      {k.articles.map(a => (
        <section key={a.id} className="mt-6 border-t border-gray-200 pt-6">
          <h4 className="text-lg font-semibold text-gray-800">
            Article {a.number}. {a.title}
          </h4>
          <ol className="mt-2 list-decimal space-y-2 pl-6 leading-relaxed text-gray-700">
            {a.clauses.map(c => (
              <li key={c.id}>{c.text}</li>
            ))}
          </ol>
        </section>
      ))}

      <section className="mt-6 border-t border-gray-200 pt-6">
        <h4 className="text-lg font-semibold text-gray-800">How laws are made</h4>
        <p className="mt-2 leading-relaxed text-gray-700">{k.lawmakingProcess}</p>
      </section>

      {k.citations.length > 0 && (
        <section className="mt-6 border-t border-gray-200 pt-6">
          <h4 className="flex items-center gap-2 text-lg font-semibold text-gray-800">
            <ScrollText className="h-5 w-5" /> Treaties referred to
          </h4>
          <ul className="mt-2 space-y-1 text-sm text-gray-700">
            {k.citations.map(c => (
              <li key={`${c.id}-${c.article}`}>
                <span className="font-medium">
                  {c.name} ({c.year}){c.article ? `, ${c.article}` : ''}
                </span>
                {c.cited.relevance ? `: ${c.cited.relevance}` : ''}{' '}
                <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-800">verified</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6 border-t border-gray-200 pt-6">
        <h4 className="text-lg font-semibold text-gray-800">Signatures</h4>
        <div className="mt-6 grid grid-cols-1 gap-8 sm:grid-cols-2">
          {k.signatureBlock.map(role => (
            <div key={role} className="text-center">
              <div className="mb-2 border-b border-gray-400 pb-8" />
              <p className="text-sm text-gray-600">{role}</p>
            </div>
          ))}
        </div>
      </section>
    </article>
  );
}
