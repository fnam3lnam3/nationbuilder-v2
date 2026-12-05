import { StabilityResult, HORIZONS } from '../model/stability';

const pct = (p: number) => `${Math.round(p * 100)}%`;
const years = (y: number) => (y > 1000 ? '1,000+ years' : `${Math.round(y).toLocaleString()} years`);

function Curve({ curve }: { curve: StabilityResult['curve'] }) {
  const w = 320, h = 120, pad = 24, left = 34;
  const x = (t: number) => left + (t / 100) * (w - left - pad / 2);
  const y = (s: number) => h - pad + -s * (h - pad * 1.6);
  const d = curve.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.survival).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="Survival probability over 100 years">
      <line x1={left} y1={h - pad} x2={w - pad / 2} y2={h - pad} stroke="#cbd5e1" />
      <line x1={left} y1={y(1)} x2={left} y2={h - pad} stroke="#cbd5e1" />
      {[0.5, 1].map(s => (
        <g key={s}>
          <line x1={left} x2={w - pad / 2} y1={y(s)} y2={y(s)} stroke="#e2e8f0" strokeDasharray="3 3" />
          <text x={left - 4} y={y(s) + 3} fontSize="9" textAnchor="end" fill="#64748b">{s * 100}%</text>
        </g>
      ))}
      {[0, 25, 50, 75, 100].map(t => (
        <text key={t} x={x(t)} y={h - pad + 12} fontSize="9" textAnchor="middle" fill="#64748b">{t}y</text>
      ))}
      <path d={d} fill="none" stroke="#2563eb" strokeWidth="2.5" />
    </svg>
  );
}

export default function SurvivalPanel({ result }: { result: StabilityResult }) {
  const s25 = result.survival[25];
  const tone = s25 >= 0.75 ? 'text-green-700' : s25 >= 0.5 ? 'text-amber-700' : 'text-red-700';
  return (
    <section className="bg-white rounded-lg p-6 shadow-sm border border-gray-200" aria-labelledby="odds-heading">
      <div className="flex flex-col md:flex-row md:items-start gap-6">
        <div className="md:w-1/3">
          <h3 id="odds-heading" className="text-lg font-semibold text-gray-900">Odds your founding order survives</h3>
          <p className={`text-5xl font-bold mt-3 ${tone}`}>{pct(s25)}</p>
          <p className="text-sm text-gray-600 mt-1">
            chance of lasting 25 years without collapse, coup, conquest or constitutional rupture
            <span className="block text-gray-500">80% range {pct(result.survival25Interval[0])}–{pct(result.survival25Interval[1])}</span>
          </p>
          <dl className="grid grid-cols-4 gap-2 mt-4 text-center">
            {HORIZONS.map(hz => (
              <div key={hz} className="bg-gray-50 rounded p-2">
                <dt className="text-xs text-gray-500">{hz} yrs</dt>
                <dd className="font-semibold text-gray-900">{pct(result.survival[hz])}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-gray-600 mt-3">Median lifespan: <strong>{years(result.medianLifetimeYears)}</strong></p>
        </div>
        <div className="md:w-1/3">
          <h4 className="text-sm font-medium text-gray-700 mb-2">Survival curve</h4>
          <Curve curve={result.curve} />
        </div>
        <div className="md:w-1/3 space-y-4">
          <div>
            <h4 className="text-sm font-medium text-red-700 mb-2">Biggest levers to cut risk</h4>
            {result.topRisks.length === 0 ? (
              <p className="text-sm text-gray-500">No single input moves the odds by more than half a point.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {result.topRisks.map(r => (
                  <li key={r.feature} className="flex justify-between gap-2">
                    <span className="text-gray-700">{r.label}</span>
                    <span className="text-red-700 font-medium whitespace-nowrap">−{r.effectIfImproved.toFixed(1)} pts</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {result.topStrengths.length > 0 && (
            <div>
              <h4 className="text-sm font-medium text-green-700 mb-2">Holding it together</h4>
              <ul className="list-disc list-inside text-sm text-gray-700">
                {result.topStrengths.map(s => <li key={s.feature}>{s.label}</li>)}
              </ul>
            </div>
          )}
        </div>
      </div>
      <p className="text-xs text-gray-500 mt-4">
        Linear capacity model + Weibull survival curve. Transparent and testable, not a forecast; see the methodology note in the repository (docs/probability-model.md).
      </p>
    </section>
  );
}
