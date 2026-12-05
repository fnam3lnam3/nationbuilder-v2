import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { QUESTIONS, EMPTY_INTAKE, visibleQuestions, pruneHidden, missingRequired, describeAnswer, toLogPosition, fromLogPosition, LOG_STEPS } from '../intake/questions';
import { POLITICAL_INCLUSION, ECONOMIC_OPENNESS } from '../model/stability';
import { UNCERTAIN_POLITICAL, UNCERTAIN_ECONOMIC } from '../utils/resolveChoices';
import { SPACE_LOCATION } from '../utils/normalizeAssessment';
import AssessmentForm from '../components/AssessmentForm';
import { AssessmentData } from '../types';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('question model', () => {
  it('offers every political structure and economic model the scoring model knows', () => {
    const pol = QUESTIONS.find(q => q.id === 'politicalStructure')!.choices.map(c => c.value);
    const eco = QUESTIONS.find(q => q.id === 'economicModel')!.choices.map(c => c.value);
    expect(pol.sort()).toEqual([...Object.keys(POLITICAL_INCLUSION), UNCERTAIN_POLITICAL].sort());
    expect(eco.sort()).toEqual([...Object.keys(ECONOMIC_OPENNESS), UNCERTAIN_ECONOMIC].sort());
  });

  it('has unique ids, one question per field, and no duplicate choices', () => {
    expect(new Set(QUESTIONS.map(q => q.id)).size).toBe(QUESTIONS.length);
    expect(new Set(QUESTIONS.map(q => q.field)).size).toBe(QUESTIONS.length);
    for (const q of QUESTIONS) expect(new Set(q.choices.map(c => c.value)).size, q.id).toBe(q.choices.length);
  });

  it('covers every field of the assessment', () => {
    expect(QUESTIONS.map(q => q.field).sort()).toEqual(Object.keys(EMPTY_INTAKE).sort());
  });

  it('starts on defaults that are valid answers', () => {
    for (const q of QUESTIONS.filter(q => q.kind === 'level' || q.kind === 'magnitude' || q.kind === 'count')) {
      expect(q.choices.map(c => c.value), q.id).toContain(EMPTY_INTAKE[q.field]);
    }
  });

  it('hides climate in space and online, and prunes stale answers', () => {
    const space = { ...EMPTY_INTAKE, location: SPACE_LOCATION, climate: ['Arid'] };
    expect(visibleQuestions(space).some(q => q.id === 'climate')).toBe(false);
    expect(pruneHidden(space).climate).toEqual([]);
    expect(visibleQuestions({ ...EMPTY_INTAKE, location: 'Earth-based' }).some(q => q.id === 'climate')).toBe(true);
  });

  it('rewords questions for off-world nations', () => {
    const t = QUESTIONS.find(q => q.id === 'territory')!;
    expect(t.prompt({ ...EMPTY_INTAKE, location: 'Planetary colony' })).toMatch(/habitat/);
    expect(t.prompt({ ...EMPTY_INTAKE, location: 'Earth-based' })).toMatch(/land/);
  });

  it('requires location, government, economy and at least one social option', () => {
    expect(missingRequired(EMPTY_INTAKE).map(q => q.id).sort()).toEqual(['economicModel', 'location', 'politicalStructure', 'socialOrganization']);
  });

  it('describes answers in plain words', () => {
    const d = { ...EMPTY_INTAKE, educationLevel: 7, legalFramework: ['Habeas corpus'], population: 2500 };
    expect(describeAnswer(QUESTIONS.find(q => q.id === 'legalFramework')!, d)).toBe('No detention without a judge');
    expect(describeAnswer(QUESTIONS.find(q => q.id === 'population')!, d)).toBe('2,500 people');
    expect(['Secondary school is normal', 'University is common']).toContain(describeAnswer(QUESTIONS.find(q => q.id === 'educationLevel')!, d));
  });

  it('log-scale slider is monotonic, covers the range and lands on round numbers', () => {
    expect(fromLogPosition(0, 1, 1e10)).toBe(1);
    expect(fromLogPosition(LOG_STEPS, 1, 1e10)).toBe(1e10);
    let prev = 0;
    for (let p = 0; p <= LOG_STEPS; p += 50) {
      const v = fromLogPosition(p, 1, 1e10);
      expect(v).toBeGreaterThanOrEqual(prev);
      expect(String(v).replace(/0+$/, '').length).toBeLessThanOrEqual(2);
      prev = v;
    }
    expect(Math.abs(toLogPosition(1_000_000, 1, 1e10) - 600)).toBeLessThanOrEqual(1);
  });
});

describe('guided chat', () => {
  const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

  it('walks through the questions with taps and produces a complete design', () => {
    const onComplete = vi.fn();
    render(<AssessmentForm onComplete={onComplete} onBack={() => {}} />);
    expect(screen.getByText(/Where will it be\?/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Build my nation' }) as HTMLButtonElement).disabled).toBe(true);

    tap(/On another planet/);
    expect(screen.getByText(/habitat area/)).toBeTruthy(); // reworded for Mars
    tap(/^10,000 km²/);
    tap('None of these'); // climate
    tap(/^Scarce/);
    tap(/High radiation/);
    tap(/Done \(1\)/);
    tap(/^10,000\s*a town/);
    // Exact number for languages
    fireEvent.change(screen.getByLabelText('Exact number'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    tap(/^2$/); // religions
    tap(/University is common/);
    tap(/Cutting-edge/);
    tap(/^Merit/);
    tap(/Done \(1\)/);
    tap(/^Not sure, recommend one/);
    tap(/^Land-value tax/);

    // Required questions done: can build now with defaults for the rest.
    tap('Build now with defaults');
    expect(onComplete).toHaveBeenCalledTimes(1);
    const d: AssessmentData = onComplete.mock.calls[0][0];
    expect(d).toMatchObject({
      location: 'Planetary colony', territory: 10_000, resources: 3, population: 10_000, languages: 4, religiousDiversity: 2,
      educationLevel: 8, technologyLevel: 8, socialOrganization: ['Merit-based'], politicalStructure: UNCERTAIN_POLITICAL,
      economicModel: 'Georgism', environmentalChallenges: ['High radiation'], climate: [],
    });
  });

  it('can undo and edit an earlier answer', () => {
    render(<AssessmentForm onComplete={() => {}} onBack={() => {}} />);
    tap(/On Earth/);
    tap('Undo');
    expect(screen.getByText(/Where will it be\?/)).toBeTruthy();
    tap(/Under the sea/);
    fireEvent.click(screen.getByRole('button', { name: 'Change this answer' }));
    tap(/On Earth/);
    expect(screen.getAllByText('On Earth').length).toBeGreaterThan(0);
  });

  it('keeps answers when switching to the form', () => {
    render(<AssessmentForm onComplete={() => {}} onBack={() => {}} />);
    tap(/Under the sea/);
    fireEvent.click(screen.getByRole('tab', { name: /Form/ }));
    expect((screen.getByLabelText(/Under the sea/) as HTMLInputElement).checked).toBe(true);
  });
});

describe('classic form', () => {
  it('shows inline errors instead of alerts and blocks until answered', () => {
    localStorage.setItem('nationbuilder.intakeMode', 'form');
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    render(<AssessmentForm onComplete={() => {}} onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(screen.getByRole('alert').textContent).toMatch(/Please answer/);
    expect(alert).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(/On Earth/));
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(screen.getByText(/Step 2 of 5/)).toBeTruthy();
  });

  it('opens on the summary when editing an existing nation', () => {
    const existing = { ...EMPTY_INTAKE, location: 'Earth-based', politicalStructure: 'Monarchy', economicModel: 'Feudal', socialOrganization: ['Caste heritage'] };
    const onComplete = vi.fn();
    render(<AssessmentForm onComplete={onComplete} onBack={() => {}} initialData={existing} />);
    expect(screen.getByText(/That's everything I need/)).toBeTruthy();
    expect(screen.getByText(/Who holds power\?/)).toBeTruthy();
    expect(screen.getAllByText('Monarchy').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Build my nation' }));
    expect(onComplete.mock.calls[0][0].politicalStructure).toBe('Monarchy');
  });
});
