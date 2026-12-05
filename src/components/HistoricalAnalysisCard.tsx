import React, { useEffect, useState } from 'react';
import { Landmark, Coins, Rocket, Sparkles, Cpu, ScrollText, ShieldCheck } from 'lucide-react';
import { AssessmentData } from '../types';
import { HistoricalAnalysis, HistoricalMatch, matchHistorical } from '../analysis/historicalMatch';
import { getHistoricalAnalysis } from '../lib/aiAnalysis';

interface Props {
  assessment: AssessmentData;
  nationName?: string;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

function MatchBlock({ icon, label, m }: { icon: React.ReactNode; label: string; m: HistoricalMatch }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
        {icon}
        {label}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-lg font-semibold text-gray-900">{m.civilization}</h4>
        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700" title="How closely your design matches">
          {pct(m.similarity)} match
        </span>
      </div>
      <p className="text-sm text-gray-500">{m.period}</p>
      <p className="mt-1 text-sm font-medium text-gray-800">{m.system}</p>
      <p className="mt-2 text-sm leading-relaxed text-gray-700">{m.reasoning}</p>
      {(m.parallels.length > 0 || m.differences.length > 0) && (
        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          {m.parallels.length > 0 && (
            <div>
              <p className="font-medium text-green-700">Alike</p>
              <ul className="mt-1 list-disc pl-5 text-gray-700">{m.parallels.map(p => <li key={p}>{p}</li>)}</ul>
            </div>
          )}
          {m.differences.length > 0 && (
            <div>
              <p className="font-medium text-amber-700">Different</p>
              <ul className="mt-1 list-disc pl-5 text-gray-700">{m.differences.map(p => <li key={p}>{p}</li>)}</ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RunnersUp({ items }: { items: HistoricalMatch[] }) {
  if (!items.length) return null;
  return (
    <p className="mt-2 text-xs text-gray-500">
      Also close: {items.map(i => `${i.civilization} (${pct(i.similarity)})`).join(', ')}
    </p>
  );
}

export default function HistoricalAnalysisCard({ assessment, nationName }: Props) {
  // Show the instant offline match first, then swap in the AI answer.
  const [analysis, setAnalysis] = useState<HistoricalAnalysis>(() => matchHistorical(assessment));
  const [loading, setLoading] = useState(true);

  // Key on content, not identity: parents often pass a fresh object each render.
  const designKey = JSON.stringify(assessment);
  useEffect(() => {
    let live = true;
    setAnalysis(matchHistorical(assessment));
    setLoading(true);
    getHistoricalAnalysis(assessment, nationName).then(a => {
      if (live) {
        setAnalysis(a);
        setLoading(false);
      }
    });
    return () => {
      live = false;
    };
  }, [designKey, nationName]); // eslint-disable-line react-hooks/exhaustive-deps

  const ai = analysis.source === 'claude';
  return (
    <section className="rounded-xl border border-gray-200 bg-gray-50 p-4 sm:p-6" aria-busy={loading}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xl font-semibold text-gray-900">Closest in history</h3>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${ai ? 'bg-purple-100 text-purple-800' : 'bg-gray-200 text-gray-700'}`}
        >
          {ai ? <Sparkles className="h-3.5 w-3.5" /> : <Cpu className="h-3.5 w-3.5" />}
          {loading ? 'Asking the historian…' : ai ? 'AI analysis' : 'Offline match'}
        </span>
      </div>
      <p className="mt-2 text-sm text-gray-700">{analysis.summary}</p>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <MatchBlock icon={<Landmark className="h-4 w-4" />} label="Government" m={analysis.asDesigned.government} />
          <RunnersUp items={analysis.asDesigned.runnersUp.government} />
        </div>
        <div>
          <MatchBlock icon={<Coins className="h-4 w-4" />} label="Economy" m={analysis.asDesigned.economy} />
          <RunnersUp items={analysis.asDesigned.runnersUp.economy} />
        </div>
      </div>

      <h4 className="mt-6 flex items-center gap-2 text-base font-semibold text-gray-900">
        <Rocket className="h-4 w-4" /> If you built it on Mars
      </h4>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <MatchBlock icon={<Landmark className="h-4 w-4" />} label="Government analogue" m={analysis.offworld.government} />
        <MatchBlock icon={<Coins className="h-4 w-4" />} label="Economic analogue" m={analysis.offworld.economy} />
      </div>

      {(analysis.treaties?.length ?? 0) > 0 && (
        <div className="mt-6">
          <h4 className="flex items-center gap-2 text-base font-semibold text-gray-900">
            <ScrollText className="h-4 w-4" /> Treaties cited
          </h4>
          <ul className="mt-2 space-y-2">
            {analysis.treaties!.map(t => (
              <li key={`${t.name}-${t.year}`} className="rounded-lg border border-gray-200 bg-white p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-gray-900">
                    {t.name}
                    {t.year ? ` (${t.year})` : ''}
                    {t.article ? `, ${t.article}` : ''}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${t.status === 'ai-verified' ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'}`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {t.status === 'verified' ? 'Verified' : t.status === 'corrected' ? 'Verified, corrected' : 'Checked by AI reviewer'}
                  </span>
                </div>
                {t.cited.relevance && <p className="mt-1 text-gray-700">{t.cited.relevance}</p>}
                {t.notes.length > 0 && <p className="mt-1 text-xs text-gray-500">{t.notes.join(' ')}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {analysis.citationReview && analysis.citationReview.dropped.length + analysis.citationReview.flagged.length > 0 && (
        <p className="mt-3 text-xs text-gray-500">
          {analysis.citationReview.dropped.length > 0 &&
            `Removed ${analysis.citationReview.dropped.length} citation(s) that could not be verified: ${analysis.citationReview.dropped.map(d => d.name).join(', ')}. `}
          {analysis.citationReview.flagged.length > 0 && `Marked as unverified: ${analysis.citationReview.flagged.join(', ')}.`}
        </p>
      )}

      {analysis.caveats.length > 0 && (
        <ul className="mt-4 space-y-1 text-xs text-gray-500">{analysis.caveats.map(c => <li key={c}>{c}</li>)}</ul>
      )}
    </section>
  );
}
