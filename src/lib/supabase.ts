import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Single shared Supabase client.
 *
 * Previously ten modules each called createClient() with the env vars. When
 * the vars were missing (local dev, preview builds) createClient threw at
 * import time and the whole app white-screened. When the configured project
 * disappeared, every call hung until it failed.
 *
 * Now: one client, created only when both vars are present. Callers check
 * `isBackendConfigured` and fall back to local storage when it is false.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isBackendConfigured = Boolean(url && anonKey);

export const supabase: SupabaseClient | null = isBackendConfigured
  ? createClient(url!, anonKey!)
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error('Online accounts are not configured on this deployment.');
  }
  return supabase;
}
