import { useState } from 'react';
import { ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react';
import { AssessmentData } from '../../types';
import { Question, STEP_TITLES, visibleQuestions, missingRequired, toLogPosition, fromLogPosition, LOG_STEPS } from '../../intake/questions';

interface Props {
  value: AssessmentData;
  onChange: (d: AssessmentData) => void;
  onFinish: () => void;
}

const card = 'cursor-pointer rounded-lg border px-3 py-2.5 text-sm transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500';
const cardIdle = 'border-gray-300 bg-white text-gray-800 hover:border-blue-400';
const cardOn = 'border-blue-600 bg-blue-50 text-blue-900 ring-1 ring-blue-600';

function Field({ q, value, set, error }: { q: Question; value: AssessmentData; set: (v: unknown) => void; error?: boolean }) {
  const v = value[q.field];
  const name = `q-${q.id}`;
  return (
    <fieldset className="space-y-3" id={name}>
      <legend className="text-base font-semibold text-gray-900">
        {q.label(value)}
        {q.required && <span className="ml-1 text-red-600" aria-hidden>*</span>}
      </legend>
      {q.help && <p className="-mt-1 text-sm text-gray-500">{q.help}</p>}

      {q.kind === 'magnitude' && (
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={LOG_STEPS}
              value={toLogPosition(Number(v), q.min, q.max)}
              onChange={e => set(fromLogPosition(Number(e.target.value), q.min, q.max))}
              aria-label={`${q.label(value)} (log scale)`}
              className="w-full accent-blue-600"
            />
            <input
              type="number"
              min={q.min}
              max={q.max}
              value={Number(v)}
              onChange={e => set(Math.min(q.max, Math.max(q.min, Math.round(Number(e.target.value) || q.min))))}
              aria-label={`${q.label(value)} in ${q.unit(value)}`}
              className="w-36 rounded-lg border border-gray-300 px-2 py-1.5 text-right text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {q.choices.map(c => (
              <button key={String(c.value)} type="button" onClick={() => set(c.value)} className={`rounded-full border px-2.5 py-1 text-xs ${v === c.value ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-300 text-gray-600 hover:bg-gray-100'}`}>
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {(q.kind === 'single' || q.kind === 'level' || q.kind === 'count') && (
        <div className={`grid gap-2 ${q.kind === 'single' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'}`}>
          {q.choices.map(c => {
            const id = `${name}-${c.value}`;
            const on = v === c.value;
            return (
              <div key={id}>
                <input id={id} type="radio" name={name} className="peer sr-only" checked={on} onChange={() => set(c.value)} />
                <label htmlFor={id} className={`${card} block h-full ${on ? cardOn : cardIdle}`}>
                  <span className="font-medium">{c.label}</span>
                  {c.hint && <span className="block text-xs text-gray-500">{c.hint}</span>}
                </label>
              </div>
            );
          })}
        </div>
      )}

      {q.kind === 'multi' && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {q.choices.map(c => {
            const id = `${name}-${c.value}`;
            const list = (v as string[]) ?? [];
            const on = list.includes(String(c.value));
            return (
              <div key={id}>
                <input
                  id={id}
                  type="checkbox"
                  className="peer sr-only"
                  checked={on}
                  onChange={() => set(on ? list.filter(x => x !== c.value) : [...list, c.value])}
                />
                <label htmlFor={id} className={`${card} flex h-full items-start gap-2 ${on ? cardOn : cardIdle}`}>
                  <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-400'}`} aria-hidden>
                    {on ? '✓' : ''}
                  </span>
                  <span>
                    <span className="font-medium">{c.label}</span>
                    {c.hint && <span className="block text-xs text-gray-500">{c.hint}</span>}
                  </span>
                </label>
              </div>
            );
          })}
        </div>
      )}

      {error && (
        <p className="flex items-center gap-1 text-sm text-red-600" role="alert">
          <AlertCircle className="h-4 w-4" /> Please answer this to continue.
        </p>
      )}
    </fieldset>
  );
}

export default function FormIntake({ value, onChange, onFinish }: Props) {
  const [step, setStep] = useState(1);
  const [showErrors, setShowErrors] = useState(false);
  const questions = visibleQuestions(value).filter(q => q.step === step);
  const missingHere = missingRequired(value).filter(q => q.step === step);
  const last = step === STEP_TITLES.length;

  const next = () => {
    if (missingHere.length) {
      setShowErrors(true);
      document.getElementById(`q-${missingHere[0].id}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      return;
    }
    setShowErrors(false);
    if (last) onFinish();
    else {
      setStep(step + 1);
      window.scrollTo?.({ top: 0 });
    }
  };

  return (
    <div>
      <ol className="mb-6 grid grid-cols-5 gap-1" aria-label="Steps">
        {STEP_TITLES.map((t, i) => (
          <li key={t}>
            <button
              type="button"
              onClick={() => setStep(i + 1)}
              aria-current={step === i + 1 ? 'step' : undefined}
              className="w-full text-left"
            >
              <span className={`block h-1.5 rounded-full ${i + 1 <= step ? 'bg-blue-600' : 'bg-gray-200'}`} />
              <span className={`mt-1 hidden text-xs sm:block ${i + 1 === step ? 'font-semibold text-blue-700' : 'text-gray-500'}`}>{t}</span>
            </button>
          </li>
        ))}
      </ol>
      <h2 className="mb-6 text-xl font-bold text-gray-900 sm:text-2xl">
        <span className="text-gray-400">Step {step} of {STEP_TITLES.length} · </span>
        {STEP_TITLES[step - 1]}
      </h2>

      <div className="space-y-8">
        {questions.map(q => (
          <Field key={q.id} q={q} value={value} set={v => onChange({ ...value, [q.field]: v })} error={showErrors && missingHere.includes(q)} />
        ))}
      </div>

      <div className="sticky bottom-0 mt-8 flex justify-between gap-3 border-t border-gray-200 bg-gray-50/95 py-3 backdrop-blur">
        <button
          type="button"
          onClick={() => setStep(Math.max(1, step - 1))}
          disabled={step === 1}
          className="inline-flex items-center gap-1 rounded-lg px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" /> Previous
        </button>
        <button type="button" onClick={next} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700">
          {last ? 'Generate Analysis' : 'Next'} {!last && <ChevronRight className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
