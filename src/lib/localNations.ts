import { AssessmentData, SavedNation } from '../types';
import { normalizeAssessment } from '../utils/normalizeAssessment';

/**
 * Device-local storage for nations. Used when the deployment has no online
 * backend configured, or when the visitor is not signed in, so the build →
 * results → save → leaderboard journey works without an account.
 */
const KEY = 'nationbuilder.localNations.v1';

type Stored = Omit<SavedNation, 'createdAt' | 'updatedAt'> & { createdAt: string; updatedAt: string };

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readAll(): Stored[] {
  const raw = storage()?.getItem(KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(rows: Stored[]) {
  storage()?.setItem(KEY, JSON.stringify(rows));
}

function hydrate(row: Stored): SavedNation {
  return {
    ...row,
    assessmentData: normalizeAssessment(row.assessmentData),
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
  };
}

function newId(): string {
  const c = (globalThis as any).crypto;
  if (c?.randomUUID) return `local-${c.randomUUID()}`;
  return `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const localNations = {
  list(): SavedNation[] {
    return readAll()
      .map(hydrate)
      .sort((a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0));
  },

  get(id: string): SavedNation | null {
    const row = readAll().find(r => r.id === id);
    return row ? hydrate(row) : null;
  },

  create(name: string, assessmentData: AssessmentData, customPolicies: Record<string, string> = {}): SavedNation {
    const now = new Date().toISOString();
    const row: Stored = {
      id: newId(),
      name,
      assessmentData,
      customPolicies,
      createdAt: now,
      updatedAt: now,
      onLeaderboard: false,
      ownerName: undefined,
    };
    writeAll([row, ...readAll()]);
    return hydrate(row);
  },

  update(id: string, patch: Partial<Pick<SavedNation, 'name' | 'assessmentData' | 'customPolicies' | 'onLeaderboard' | 'ownerName'>>): boolean {
    const rows = readAll();
    const i = rows.findIndex(r => r.id === id);
    if (i < 0) return false;
    rows[i] = { ...rows[i], ...patch, updatedAt: new Date().toISOString() } as Stored;
    writeAll(rows);
    return true;
  },

  remove(id: string): boolean {
    const rows = readAll();
    const next = rows.filter(r => r.id !== id);
    writeAll(next);
    return next.length !== rows.length;
  },
};
