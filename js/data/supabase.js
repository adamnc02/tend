// Supabase adapter: the tend schema over PostgREST (silver-octo-invention
// docs/tend-SUPABASE.md). Reads only, except settings and the allow-list.
// Trading 212 data is written by the tend-sync Edge Function, never by the app.
import { SUPABASE_URL, SUPABASE_ANON_KEY, SCHEMA, SUPABASE_JS_VERSION, SYNC_FUNCTION, AUTH_STORAGE_KEY, redirectTo } from '../config.js';
import { londonDay } from '../model.js';
import { researchView } from '../research.js';

const ATTEMPT_KEY = 'tend:auth:attempt';
const n = (v) => (v == null ? null : Number(v));

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.supabase?.createClient) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load ' + src));
    document.head.appendChild(s);
  });
}

export function isNetworkError(err) {
  if (!err) return false;
  if (navigator.onLine === false) return true;
  return /Failed to fetch|NetworkError|Load failed|network|fetch failed/i.test(String(err.message || err)) && !err.code;
}

// A PostgREST error from the smoke test, as an app state.
function classify(error) {
  if (!error) return null;
  if (error.code === 'PGRST106') return { state: 'not-exposed' };
  if (['PGRST205', 'PGRST202', '42P01', '42883', '3F000'].includes(error.code)) return { state: 'not-setup', message: `${error.code}: ${error.message}` };
  if (isNetworkError(error)) return { state: 'offline' };
  if (error.code === '42501') return { state: 'not-owner' };
  return { state: 'error', message: `${error.code || 'error'}: ${error.message}` };
}

function must({ data, error }, what) {
  if (error) throw Object.assign(new Error(`${what}: ${error.message}`), { code: error.code });
  return data;
}

export function createSupabaseAdapter() {
  let client = null;
  const toUser = (u) => (u ? { id: u.id, name: u.user_metadata?.full_name || u.email || 'Signed in', email: u.email || null } : null);

  return {
    kind: 'supabase',

    async start() {
      try {
        await loadScript(`./vendor/supabase-js-${SUPABASE_JS_VERSION}.umd.js`);
      } catch (e) {
        return { state: 'offline', message: e.message };
      }
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        db: { schema: SCHEMA },
        auth: { storageKey: AUTH_STORAGE_KEY, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
      const { data } = await client.auth.getSession();
      const session = data?.session;
      if (!session) return { state: navigator.onLine === false ? 'offline' : 'signed-out', authNote: readAttempt() };
      try { sessionStorage.removeItem(ATTEMPT_KEY); } catch { /* private mode */ }
      const user = toUser(session.user);

      // Smoke test: a real call into the tend schema. PGRST106 means tend is
      // missing from Exposed schemas, which nothing else would report.
      const smoke = await client.from('settings').select('key').limit(1);
      const bad = classify(smoke.error);
      if (bad) return { ...bad, user };
      const own = await client.rpc('is_owner');
      const badOwn = classify(own.error);
      if (badOwn) return { ...badOwn, user };
      if (own.data !== true) return { state: 'not-owner', user };
      return { state: 'ready', user };
    },

    async signIn() {
      try { sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify({ at: new Date().toISOString() })); } catch { /* private mode */ }
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectTo() } });
      if (error) throw error;
    },

    async signOut() {
      // 'local': the default ('global') would sign the same Google user out of
      // every other app on this project, on every device.
      await client.auth.signOut({ scope: 'local' });
    },

    async load(mode) {
      const today = londonDay();
      const yearAgo = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
      const weekAgo = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);

      const accounts = must(await client.from('accounts').select('id, mode, kind, label').eq('mode', mode).order('id'), 'accounts');
      const ids = accounts.map((a) => a.id);
      const none = ids.length === 0;
      const q = (t, cols) => client.from(t).select(cols).in('account_id', none ? ['-'] : ids);

      const researchP = loadResearch(client);
      const [state, pos, daily, prices, moves, cfg, settingsRows, runs, changes] = await Promise.all([
        q('account_state', '*'),
        q('positions', '*'),
        q('daily_values', 'account_id, day, total_value').gte('day', yearAgo).order('day').limit(5000),
        q('daily_prices', 'account_id, ticker, day, current_price').gte('day', weekAgo).lt('day', today).order('day').limit(5000),
        q('cash_movements', 'account_id, type, amount, at').order('at').limit(10000),
        client.from('instrument_config').select('ticker, slice, target_weight, instruments(short_name, name)').order('ticker'),
        client.from('settings').select('key, value'),
        client.from('sync_runs').select('started_at, finished_at, status, detail').order('started_at', { ascending: false }).limit(1),
        client.from('settings_change').select('at, key, label').order('at', { ascending: false }).limit(300),
      ]);

      const research = await researchP;
      const stateBy = new Map(must(state, 'account_state').map((s) => [s.account_id, s]));
      const prev = new Map();
      for (const p of must(prices, 'daily_prices')) prev.set(`${p.account_id}|${p.ticker}`, n(p.current_price));

      const accts = accounts.map((a) => {
        const s = stateBy.get(a.id) || {};
        return {
          id: a.id, kind: a.kind, label: a.label,
          totalValue: n(s.total_value), cash: s.synced_at ? n(s.cash_available) + n(s.cash_in_pies) : null,
          reserved: s.synced_at ? n(s.cash_reserved) : null,
          syncedAt: s.synced_at || null, lastError: s.last_error || null, lastErrorAt: s.last_error_at || null,
        };
      }).filter((a) => a.syncedAt);

      const positions = must(pos, 'positions').map((p) => ({
        accountId: p.account_id, ticker: p.ticker, symbol: p.short_name || p.ticker.replace(/l?_EQ$/, ''), name: p.name || p.ticker,
        quantity: n(p.quantity), value: n(p.value), currentPrice: n(p.current_price), prevPrice: prev.get(`${p.account_id}|${p.ticker}`) ?? null,
      }));

      const settings = Object.fromEntries(must(settingsRows, 'settings').map((r) => [r.key, r.value]));
      const run = must(runs, 'sync_runs')[0] || null;
      const accountErr = accts.find((a) => a.lastError && (!a.syncedAt || a.lastErrorAt > a.syncedAt));
      const lastGood = accts.map((a) => a.syncedAt).sort().pop() || null;

      return {
        mode, settings,
        accounts: accts,
        configuredAccounts: accounts.length,
        positions,
        dailyValues: must(daily, 'daily_values').map((d) => ({ accountId: d.account_id, day: d.day, totalValue: n(d.total_value) })),
        movements: must(moves, 'cash_movements').map((m) => ({ accountId: m.account_id, type: m.type, amount: n(m.amount), at: m.at })),
        instruments: must(cfg, 'instrument_config').map((c) => ({
          ticker: c.ticker, slice: c.slice, targetWeight: n(c.target_weight),
          symbol: c.instruments?.short_name || c.ticker.replace(/l?_EQ$/, ''), name: c.instruments?.name || '',
        })),
        sync: {
          at: lastGood,
          status: accountErr ? 'error' : lastGood ? 'ok' : 'never',
          message: accountErr?.lastError || null,
          runStatus: run?.status || null,
        },
        // The research engine's results are the same in Live and Demo.
        research,
        // Later phases: recommendations, orders and trading results don't exist yet.
        recommendations: [], autoTrades: [], results: null, demoSummary: null,
        activity: must(changes, 'settings_change').map((c) => ({ at: c.at, mode: 'settings', status: 'changed', event: 'Changed', detail: c.label, slice: null, strategy: null, band: null })),
      };
    },

    async refresh() {
      const { data, error } = await client.functions.invoke(SYNC_FUNCTION, { body: { mode: 'manual' } });
      if (error) {
        let msg = error.message;
        try { const body = await error.context?.json?.(); if (body?.error) msg = body.error; } catch { /* keep msg */ }
        return { ok: false, message: msg };
      }
      return { ok: data?.status === 'ok' || data?.status === 'skipped', message: data?.message || null, skipped: data?.status === 'skipped' };
    },

    // settings.value is the only column the app may update (column grant);
    // never .upsert() here (MIGRATION-LESSONS §72). The change is logged by a
    // trigger, with `label` as the human-readable line in Activity.
    async saveSetting(key, value, label) {
      const { error } = await client.rpc('set_setting', { p_key: key, p_value: value, p_label: label || key });
      if (error) throw error;
    },

    async saveInstrument(row, label) {
      const { error } = await client.rpc('set_instrument', {
        p_ticker: row.ticker, p_slice: row.slice, p_target_weight: row.slice === 'core' ? row.targetWeight ?? null : null, p_label: label || row.ticker,
      });
      if (error) throw error;
    },

    async removeInstrument(ticker, label) {
      const { error } = await client.rpc('remove_instrument', { p_ticker: ticker, p_label: label || ticker });
      if (error) throw error;
    },

    async searchInstruments(qs) {
      const s = qs.trim().replace(/[%_,()]/g, '');
      if (s.length < 2) return [];
      const rows = must(await client.from('instruments').select('ticker, short_name, name, type')
        .or(`short_name.ilike.${s}%,name.ilike.%${s}%`).in('type', ['ETF', 'STOCK']).limit(20), 'instruments');
      return rows.map((r) => ({ ticker: r.ticker, symbol: r.short_name || r.ticker, name: r.name }));
    },

    async approve() { throw new Error('Live approvals arrive in Phase 3.'); },
    async reject() { throw new Error('Live approvals arrive in Phase 3.'); },
  };
}

// The research tables (written by tend-research; the owner reads them). A
// failure here shows on the Results screen instead of failing the whole load.
async function loadResearch(client) {
  try {
    const [runs, strategies, backtests, reviews] = await Promise.all([
      client.from('research_runs').select('started_at, finished_at, status, detail').neq('status', 'running')
        .order('id', { ascending: false }).limit(1),
      client.from('strategies').select('id, slice, kind, benchmark, description'),
      client.from('backtest_runs').select(`id, strategy_id, created_at, data_from, data_to, n_folds, years_tested,
        oos_return_pct, benchmark_return_pct, excess_return_pct, hit_rate_pct, max_drawdown_pct, n_signals,
        consistency_pct, cost_drag_pct, turnover_pct,
        scores(excess_pts, hit_rate_pts, drawdown_pts, sample_pts, consistency_pts, costs_pts, total, band, sample_capped),
        backtest_folds(fold, test_to, strategy_return_pct, benchmark_return_pct, n_signals)`)
        .order('created_at', { ascending: false }).limit(200),
      client.from('critic_reviews').select('strategy_id, verdict, flags, text, model, created_at')
        .order('created_at', { ascending: false }).limit(500),
    ]);
    const strats = must(strategies, 'strategies');
    const benches = [...new Set(strats.map((s) => s.benchmark).filter((b) => b && b !== 'core'))];
    const symbols = benches.length
      ? must(await client.from('market_symbols').select('symbol, name').in('symbol', benches), 'market_symbols') : [];
    return researchView({
      run: must(runs, 'research_runs')[0] || null, strategies: strats,
      backtests: must(backtests, 'backtest_runs'), reviews: must(reviews, 'critic_reviews'), symbols,
    });
  } catch (e) {
    return { run: null, strategies: [], error: e.message };
  }
}

function readAttempt() {
  try {
    const raw = sessionStorage.getItem(ATTEMPT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(ATTEMPT_KEY);
    return 'Sign-in did not complete. Check that this address is in Supabase’s Redirect URLs allow-list.';
  } catch { return null; }
}
