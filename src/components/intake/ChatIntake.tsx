import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CornerUpLeft, Pencil, Sparkles } from 'lucide-react';
import { AssessmentData } from '../../types';
import { Question, visibleQuestions, describeAnswer, missingRequired, MultiQuestion } from '../../intake/questions';

interface Props {
  value: AssessmentData;
  onChange: (d: AssessmentData) => void;
  onFinish: () => void;
  /** Ids already answered (kept by the parent so switching modes keeps progress). */
  answered: string[];
  onAnswered: (ids: string[]) => void;
}

const chipBase =
  'rounded-full border px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2';
const chipIdle = 'border-gray-300 bg-white text-gray-800 hover:border-blue-400 hover:bg-blue-50';
const chipOn = 'border-blue-600 bg-blue-600 text-white';

function Bot({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white" aria-hidden>
        <Sparkles className="h-4 w-4" />
      </div>
      <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-4 py-2.5 text-gray-900 shadow-sm ring-1 ring-gray-200">{children}</div>
    </div>
  );
}

function Me({ children, onEdit }: { children: React.ReactNode; onEdit?: () => void }) {
  return (
    <div className="flex items-center justify-end gap-2">
      {onEdit && (
        <button onClick={onEdit} className="rounded p-1 text-gray-400 hover:text-gray-700" aria-label="Change this answer">
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}
      <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-blue-600 px-4 py-2.5 text-white">{children}</div>
    </div>
  );
}

function QuestionInput({ q, value, onAnswer, isAnswered }: { q: Question; value: AssessmentData; onAnswer: (v: unknown) => void; isAnswered: boolean }) {
  // Unanswered questions show no pre-selection, so a default never looks like a choice.
  const current = isAnswered ? value[q.field] : undefined;
  const [picked, setPicked] = useState<string[]>(Array.isArray(current) ? (current as string[]) : []);
  const [exact, setExact] = useState('');
  useEffect(() => {
    setPicked(Array.isArray(current) ? (current as string[]) : []);
    setExact('');
  }, [q.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.kind === 'multi') {
    const min = (q as MultiQuestion).min ?? 0;
    const toggle = (v: string) => setPicked(p => (p.includes(v) ? p.filter(x => x !== v) : [...p, v]));
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label={q.label(value)}>
          {q.choices.map(c => {
            const on = picked.includes(String(c.value));
            return (
              <button key={String(c.value)} type="button" aria-pressed={on} onClick={() => toggle(String(c.value))} className={`${chipBase} ${on ? chipOn : chipIdle}`} title={c.hint}>
                {on && <Check className="-ml-1 mr-1 inline h-3.5 w-3.5" />}
                {c.label}
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={picked.length < min}
            onClick={() => onAnswer(picked)}
            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {picked.length ? `Done (${picked.length})` : min ? `Pick at least ${min}` : 'None of these'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label={q.label(value)}>
        {q.choices.map(c => {
          const on = current === c.value;
          return (
            <button key={String(c.value)} type="button" aria-pressed={on} onClick={() => onAnswer(c.value)} className={`${chipBase} ${on ? chipOn : chipIdle} text-left`}>
              <span>{c.label}</span>
              {c.hint && <span className={`block text-xs font-normal ${on ? 'text-blue-100' : 'text-gray-500'}`}>{c.hint}</span>}
            </button>
          );
        })}
      </div>
      {(q.kind === 'magnitude' || q.kind === 'count') && (
        <form
          className="flex max-w-xs gap-2"
          onSubmit={e => {
            e.preventDefault();
            const n = Number(exact.replace(/[,\s]/g, ''));
            if (Number.isFinite(n) && n >= q.min && n <= q.max) onAnswer(Math.round(n));
          }}
        >
          <label className="sr-only" htmlFor={`exact-${q.id}`}>Exact number</label>
          <input
            id={`exact-${q.id}`}
            inputMode="numeric"
            value={exact}
            onChange={e => setExact(e.target.value)}
            placeholder="Or type a number"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button type="submit" className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
            OK
          </button>
        </form>
      )}
    </div>
  );
}

export default function ChatIntake({ value, onChange, onFinish, answered, onAnswered }: Props) {
  const questions = useMemo(() => visibleQuestions(value), [value]);
  const [editing, setEditing] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const done = answered.filter(id => questions.some(q => q.id === id));
  const nextQ = editing ? questions.find(q => q.id === editing) : questions.find(q => !done.includes(q.id));
  const progress = Math.round((done.length / questions.length) * 100);
  const missing = missingRequired(value);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [done.length, editing]);

  const answer = (q: Question, v: unknown) => {
    onChange({ ...value, [q.field]: v });
    if (!done.includes(q.id)) onAnswered([...done, q.id]);
    setEditing(null);
  };
  const undo = () => {
    if (editing) return setEditing(null);
    onAnswered(done.slice(0, -1));
  };

  return (
    <div className="flex flex-col">
      <div className="mb-4">
        <div className="flex items-center justify-between text-xs text-gray-500">
          <span>{nextQ ? `Question ${Math.min(done.length + 1, questions.length)} of ${questions.length}` : 'All done'}</span>
          <span>{progress}%</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-200" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="space-y-3" aria-live="polite">
        {done.map(id => {
          const q = questions.find(x => x.id === id)!;
          return (
            <div key={id} className="space-y-2">
              <Bot>{q.prompt(value)}</Bot>
              <Me onEdit={() => setEditing(id)}>{describeAnswer(q, value)}</Me>
            </div>
          );
        })}

        {nextQ ? (
          <div className="space-y-3">
            <Bot>
              <p>{nextQ.prompt(value)}</p>
              {nextQ.help && <p className="mt-1 text-sm text-gray-500">{nextQ.help}</p>}
            </Bot>
            <div className="pl-9">
              <QuestionInput q={nextQ} value={value} isAnswered={done.includes(nextQ.id)} onAnswer={v => answer(nextQ, v)} />
            </div>
          </div>
        ) : (
          <Bot>
            <p className="font-medium">That's everything I need.</p>
            <p className="mt-1 text-sm text-gray-600">Tap the pencil next to any answer to change it, or build your nation now.</p>
          </Bot>
        )}
        <div ref={endRef} />
      </div>

      <div className="sticky bottom-0 mt-6 flex items-center justify-between gap-3 border-t border-gray-200 bg-gray-50/95 py-3 backdrop-blur">
        <button
          type="button"
          onClick={undo}
          disabled={!done.length && !editing}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-200 disabled:opacity-40"
        >
          <CornerUpLeft className="h-4 w-4" /> {editing ? 'Cancel' : 'Undo'}
        </button>
        <button
          type="button"
          onClick={onFinish}
          disabled={missing.length > 0}
          title={missing.length ? `Still needed: ${missing.map(q => q.label(value)).join(', ')}` : undefined}
          className="rounded-lg bg-green-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          {nextQ && missing.length === 0 ? 'Build now with defaults' : 'Build my nation'}
        </button>
      </div>
    </div>
  );
}
