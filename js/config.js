// Public by design: the project URL and the publishable key ship in every
// browser bundle. Row-level security in the tend schema protects the data.
export const SUPABASE_URL = 'https://nxekrfdagkdwhjuunsrl.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_hv-9Mb3Y36PklJ2Yo4KBhw_XEy3z5lP';
export const SCHEMA = 'tend';
export const SUPABASE_JS_VERSION = '2.116.0';
export const SYNC_FUNCTION = 'tend-sync';

// tend's own auth storage key: every app on adamnc02.github.io shares one
// origin and this Supabase project, so the default key would share another
// app's session.
export const AUTH_STORAGE_KEY = 'tend.auth';

// Sign-in returns to the app's own base URL (origin + directory), never the
// query or fragment. Live: https://adamnc02.github.io/tend/. Locally:
// http://localhost:8000/. Each must be in Supabase's Redirect URLs allow-list.
export function redirectTo() {
  return location.origin + location.pathname.replace(/[^/]*$/, '');
}

export const ISA_ALLOWANCE = 20000;
