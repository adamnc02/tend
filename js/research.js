// The research engine's results (tend-research), shaped for the Results screen.
// Pure functions: the Supabase adapter passes in rows, the sample passes in its
// own. Every figure is the research job's; nothing here computes a result.

export const STRATEGY_NAMES = {
  core_rebalance: 'Core rebalance',
  trend_filter: 'Trend filter',
  absolute_momentum: 'Absolute momentum',
  momentum_rotation: 'Momentum rotation',
  discount_reversion: 'Discount reversion',
};

export const VERDICTS = {
  no_concerns: { label: 'No concerns', cls: 'ok' },
  concerns: { label: 'Concerns', cls: 'note' },
  serious_concerns: { label: 'Serious concerns', cls: 'flagged' },
};

// The critic's warning flags (tend-research critic.FLAGS), as chip labels.
export const FLAG_LABELS = {
  lags_benchmark: 'Behind its benchmark',
  few_trades: 'Few trades',
  one_period: 'One good year',
  inconsistent: 'Inconsistent',
  deep_drawdown: 'Deep fall',
  high_costs: 'High costs',
  short_history: 'Short history',
  overfit: 'Looks overfitted',
};

const ORDER = ['core_rebalance', 'trend_filter', 'absolute_momentum', 'momentum_rotation', 'discount_reversion'];
const num = (v) => (v == null ? null : Number(v));
const one = (v) => (Array.isArray(v) ? v[0] || null : v || null);

// A reason the job left strategies out, in plain English. Unknown reasons are
// shown as the job wrote them.
export function leftOutText(reason) {
  const r = String(reason);
  const list = r.includes(':') ? r.slice(r.indexOf(':') + 1).trim() : '';
  if (r === 'no benchmark_symbol set') return 'No benchmark is chosen yet, so nothing can be scored.';
  if (r === 'no core instruments on the allow-list') return 'There are no core funds on the allow-list yet.';
  if (r.startsWith('core instruments without a target weight')) return `Some core funds have no target weight: ${list}.`;
  if (r.startsWith('core instruments without a price symbol')) return `tend can't find price history for these core funds: ${list}.`;
  if (r === 'no active instruments on the allow-list') return 'There are no active funds on the allow-list, so only the core rule was tested.';
  if (r.startsWith('discount_reversion not built')) return 'Discount reversion isn\'t tested: it needs a history of what each trust\'s holdings are worth, which the free price source lacks.';
  return r;
}

// The latest research run, for the "last run" line.
export function runView(run) {
  if (!run) return null;
  const d = run.detail || {};
  const notes = [];
  if (d.skipped) notes.push('Skipped: the kill switch is on.');
  if (d.error) notes.push(`The run stopped with an error: ${d.error}`);
  for (const t of d.unmapped || []) notes.push(`tend can't find price history for ${t}.`);
  for (const [sym, p] of Object.entries(d.prices || {})) if (p && p.error) notes.push(`Prices for ${sym} couldn't be fetched: ${p.error}`);
  for (const [id, s] of Object.entries(typeof d.strategies === 'object' && d.strategies ? d.strategies : {})) {
    if (s && s.error) notes.push(`${id} wasn't tested: ${s.error}`);
  }
  return {
    at: run.finished_at || run.started_at,
    status: run.status,
    leftOut: (d.left_out || []).map(leftOutText),
    notes,
  };
}

// The review shown for a strategy: its latest review by Claude, else its latest
// template review. Reviews come newest first or not; this sorts them.
export function pickReview(reviews) {
  const by = [...reviews].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const r = by.find((x) => x.model !== 'template') || by[0];
  if (!r) return null;
  return {
    verdict: r.verdict, flags: r.flags || [], text: r.text,
    byClaude: r.model !== 'template', model: r.model, at: r.created_at,
  };
}

// Rows from tend.strategies, tend.backtest_runs (with scores and folds
// embedded), tend.critic_reviews and tend.market_symbols → one entry per
// strategy that has a backtest, its latest backtest only.
export function researchView({ run = null, strategies = [], backtests = [], reviews = [], symbols = [] }) {
  const names = new Map(symbols.map((s) => [s.symbol, s.name]));
  const latest = new Map();
  for (const b of backtests) {
    const cur = latest.get(b.strategy_id);
    if (!cur || String(b.created_at) > String(cur.created_at) || (b.created_at === cur.created_at && b.id > cur.id)) latest.set(b.strategy_id, b);
  }
  const out = [];
  for (const s of strategies) {
    const b = latest.get(s.id);
    if (!b) continue;
    const sc = one(b.scores);
    const folds = (b.backtest_folds || []).slice().sort((x, y) => x.fold - y.fold).map((f) => ({
      to: f.test_to, mine: num(f.strategy_return_pct), bench: num(f.benchmark_return_pct),
      lead: f.strategy_return_pct == null || f.benchmark_return_pct == null ? null : num(f.strategy_return_pct) - num(f.benchmark_return_pct),
      signals: f.n_signals,
    }));
    out.push({
      id: s.id, kind: s.kind, name: STRATEGY_NAMES[s.kind] || s.kind, slice: s.slice, description: s.description,
      benchmark: s.benchmark === 'core' ? 'the core' : (names.get(s.benchmark) || s.benchmark),
      tested: {
        at: b.created_at, from: b.data_from, to: b.data_to, years: num(b.years_tested), windows: b.n_folds,
      },
      figures: {
        oos: num(b.oos_return_pct), bench: num(b.benchmark_return_pct), excess: num(b.excess_return_pct),
        hitRate: num(b.hit_rate_pct), maxDrawdown: num(b.max_drawdown_pct), signals: b.n_signals,
        consistency: num(b.consistency_pct), costDrag: num(b.cost_drag_pct), turnover: num(b.turnover_pct),
      },
      score: sc ? {
        band: { low: 'Low', medium: 'Medium', high: 'High' }[sc.band] || sc.band,
        total: sc.total,
        points: { excess: sc.excess_pts, hitRate: sc.hit_rate_pts, drawdown: sc.drawdown_pts, sample: sc.sample_pts, consistency: sc.consistency_pts, costs: sc.costs_pts },
        capped: sc.excess_pts === 0 ? 'benchmark' : sc.sample_capped ? 'sample' : null,
      } : null,
      folds,
      review: pickReview(reviews.filter((r) => r.strategy_id === s.id)),
    });
  }
  out.sort((a, b) => (a.slice === b.slice ? 0 : a.slice === 'core' ? -1 : 1) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.id.localeCompare(b.id));
  return { run: runView(run), strategies: out };
}
