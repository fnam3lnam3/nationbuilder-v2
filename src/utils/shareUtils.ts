import { normalizeAssessment } from './normalizeAssessment';

export interface SharedNationData {
  name: string;
  assessmentData: any;
  customPolicies?: any;
  createdAt: string;
}

/**
 * Unicode-safe base64url. Plain btoa() throws on any character outside
 * Latin-1, so sharing a nation named e.g. "Ísland" or "新国家" crashed.
 * base64url also avoids '+' and '/' being mangled in query strings.
 */
export function encodeSharePayload(data: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  let bin = '';
  bytes.forEach(b => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSharePayload<T = any>(encoded: string): T {
  const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/').replace(/ /g, '+');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function buildShareUrl(origin: string, nation: { name: string; assessmentData: any; customPolicies?: any; createdAt?: any }): string {
  const payload = {
    name: nation.name,
    assessmentData: nation.assessmentData,
    customPolicies: nation.customPolicies || {},
    createdAt: nation.createdAt ? new Date(nation.createdAt).toISOString() : new Date().toISOString(),
  };
  return `${origin}/?shared=${encodeSharePayload(payload)}`;
}

export function parseSharedParam(sharedData: string): SharedNationData | null {
  try {
    const decoded = decodeSharePayload<any>(sharedData);
    if (!decoded || typeof decoded.name !== 'string' || !decoded.assessmentData) return null;
    return {
      name: decoded.name.slice(0, 120),
      assessmentData: normalizeAssessment(decoded.assessmentData),
      customPolicies: decoded.customPolicies || {},
      createdAt: decoded.createdAt || new Date().toISOString(),
    };
  } catch (error) {
    console.error('Error parsing shared nation:', error);
    return null;
  }
}

export const parseSharedNationFromUrl = async (url: string): Promise<SharedNationData | null> => {
  try {
    const sharedData = new URL(url).searchParams.get('shared');
    return sharedData ? parseSharedParam(sharedData) : null;
  } catch {
    return null;
  }
};
