// ?sample → in-memory sample data (no sign-in, nothing sent anywhere).
// Otherwise → the tend schema on Supabase.
// Not ?demo: in tend, "Demo" already means the Trading 212 paper account.
import { createSampleAdapter } from './sample-adapter.js';
import { createSupabaseAdapter } from './supabase.js';

export function isSample() {
  return new URLSearchParams(location.search).has('sample');
}

export function createAdapter() {
  return isSample() ? createSampleAdapter() : createSupabaseAdapter();
}
