import { useState } from 'react';
import { ChevronLeft, MessageSquare, ListChecks } from 'lucide-react';
import { AssessmentData } from '../types';
import { normalizeAssessment } from '../utils/normalizeAssessment';
import { EMPTY_INTAKE, pruneHidden, visibleQuestions, missingRequired } from '../intake/questions';
import ChatIntake from './intake/ChatIntake';
import FormIntake from './intake/FormIntake';

interface AssessmentFormProps {
  onComplete: (data: AssessmentData) => void;
  onBack: () => void;
  initialData?: AssessmentData | null;
}

type Mode = 'chat' | 'form';

/**
 * Nation intake. Two ways to answer the same questions (src/intake/questions.ts):
 * a guided chat (default; one question at a time with tap-to-answer chips) and a
 * classic step-by-step form. Answers are shared, so switching keeps progress.
 */
export default function AssessmentForm({ onComplete, onBack, initialData }: AssessmentFormProps) {
  const [data, setData] = useState<AssessmentData>(() => (initialData ? normalizeAssessment(initialData) : EMPTY_INTAKE));
  // Editing an existing nation: treat every question as answered so the chat opens on the summary.
  const [answered, setAnswered] = useState<string[]>(() => (initialData ? visibleQuestions(normalizeAssessment(initialData)).map(q => q.id) : []));
  const [mode, setMode] = useState<Mode>(() => {
    try {
      return (localStorage.getItem('nationbuilder.intakeMode') as Mode) || 'chat';
    } catch {
      return 'chat';
    }
  });

  const switchMode = (m: Mode) => {
    setMode(m);
    try {
      localStorage.setItem('nationbuilder.intakeMode', m);
    } catch {
      /* private mode */
    }
  };

  const finish = () => {
    const d = normalizeAssessment(pruneHidden(data));
    if (missingRequired(d).length) return;
    onComplete(d);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-10 border-b border-gray-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <button onClick={onBack} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm text-gray-600 hover:bg-gray-100">
            <ChevronLeft className="h-4 w-4" /> Back
          </button>
          <h1 className="truncate text-base font-semibold text-gray-900 sm:text-lg">Design your nation</h1>
          <div className="flex rounded-lg bg-gray-100 p-0.5" role="tablist" aria-label="How to answer">
            {([
              ['chat', 'Chat', MessageSquare],
              ['form', 'Form', ListChecks],
            ] as const).map(([m, label, Icon]) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => switchMode(m)}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-sm font-medium ${mode === m ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'}`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-4 pt-6">
        {mode === 'chat' ? (
          <ChatIntake value={data} onChange={setData} onFinish={finish} answered={answered} onAnswered={setAnswered} />
        ) : (
          <FormIntake value={data} onChange={setData} onFinish={finish} />
        )}
      </main>
    </div>
  );
}
