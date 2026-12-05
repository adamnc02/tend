// Sample data for ?sample. Every figure, ticker, rationale and history here is
// invented to match the design handoff; none of it is advice or a real account.
// Dates are relative to "now" so expiry countdowns and "today" read correctly.
import { londonDay, round2, taxYear } from '../model.js';
import { sampleResearch } from './sample-research.js';

export const SAMPLE_SETTINGS = {
  kill_switch: false,
  split: { core: 80, active: 20 },
  drift_threshold_pts: 5,
  max_single_order_gbp: 1000,
  max_single_order_pct: 10,
  max_active_position_pct: 5,
  live_orders_per_day: 4,
  active_trades_per_month: 4,
  stale_price_minutes: 30,
  live_order_type: 'limit',
  recommendation_expiry_days: 3,
  confidence_bands: { medium_min: 6, high_min: 10 },
  isa_allowance: 20000,
  notifications: { new_live_rec: true, demo_trade: false, guardrail_block: true, monthly_review: true },
  // The research settings, as the Phase 2 migration seeds them.
  cost_model: { spread_bps: 10, fx_fee_pct: 0.15, trust_stamp_duty_pct: 0.5 },
  benchmark_symbol: 'VWRL.L',
  score_thresholds: { excess_pct: [0, 2], hit_rate_pct: [50, 60], max_drawdown_pct: [35, 20], min_signals: [20, 50], consistency_pct: [50, 70], cost_drag_pct: [1.0, 0.5] },
};

const INSTRUMENTS = [
  ['VWRPl_EQ', 'VWRP', 'Vanguard FTSE All-World', 'core', 60],
  ['VAGSl_EQ', 'VAGS', 'Vanguard Global Aggregate Bond', 'core', 30],
  ['VFEGl_EQ', 'VFEG', 'Vanguard FTSE Emerging Markets', 'core', 10],
  ['FCITl_EQ', 'FCIT', 'F&C Investment Trust', 'active', null],
  ['PCTl_EQ', 'PCT', 'Polar Capital Technology', 'active', null],
  ['JGGIl_EQ', 'JGGI', 'JPMorgan Global Growth & Income', 'active', null],
  ['SMTl_EQ', 'SMT', 'Scottish Mortgage', 'active', null],
  ['CTYl_EQ', 'CTY', 'City of London Investment Trust', 'active', null],
  ['ATSTl_EQ', 'ATST', 'Alliance Witan', 'active', null],
  ['MNKSl_EQ', 'MNKS', 'Monks Investment Trust', 'active', null],
  ['BNKRl_EQ', 'BNKR', 'Bankers Investment Trust', 'active', null],
  ['TMPLl_EQ', 'TMPL', 'Temple Bar Investment Trust', 'active', null],
].map(([ticker, symbol, name, slice, targetWeight]) => ({ ticker, symbol, name, slice, targetWeight }));

const bySymbol = Object.fromEntries(INSTRUMENTS.map((i) => [i.symbol, i]));

// A deterministic random walk, so the sample chart is the same on every load.
function walk(seed, n, start, end, vol) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; };
  const raw = [start];
  for (let i = 1; i < n; i++) raw.push(raw[i - 1] * (1 + rnd() * vol + 0.0002));
  // Bend the walk so it lands exactly on `end`.
  const drift = end - raw[n - 1];
  return raw.map((v, i) => round2(v + (drift * i) / (n - 1)));
}

function dayOffset(today, n) {
  return new Date(Date.parse(today + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
}

function at(daysAgo, hh, mm, now) {
  const d = new Date(now.getTime() - daysAgo * 86400000);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
}

function positions(rows, accountIds) {
  return rows.map(([symbol, acc, value, todayPct, price]) => {
    const i = bySymbol[symbol];
    return {
      accountId: accountIds[acc], ticker: i.ticker, symbol, name: i.name,
      value, currentPrice: price, prevPrice: price / (1 + todayPct / 100),
      quantity: round2(value / price),
    };
  });
}

function confidenceInputs(v) {
  const keys = [
    ['oos_return', 'Out-of-sample vs benchmark'],
    ['hit_rate', 'Hit rate after costs'],
    ['max_drawdown', 'Max drawdown'],
    ['sample_size', 'Sample size'],
    ['consistency', 'Consistency'],
    ['costs', 'Costs included'],
  ];
  return keys.map(([key, label], i) => ({ key, label, value: v[i][0], score: v[i][1] }));
}

export function buildSample(now = new Date()) {
  const today = londonDay(now);
  const ty = taxYear(today);

  // ------------------------------------------------------------------ live
  const liveAccounts = [
    { id: 'live-isa', kind: 'isa', label: 'ISA', cash: 980.40, totalValue: 45822.16 },
    { id: 'live-invest', kind: 'invest', label: 'Invest', cash: 200.00, totalValue: 2388.20 },
  ];
  const livePositions = positions([
    ['VWRP', 0, 23460.20, 0.4, 118.20],
    ['VAGS', 0, 11050.80, -0.1, 23.64],
    ['VFEG', 0, 3589.00, 0.9, 57.10],
    ['FCIT', 0, 2301.40, 0.3, 11.24],
    ['PCT', 0, 2245.16, 1.4, 4.06],
    ['JGGI', 0, 2195.20, 0.2, 5.84],
    ['SMT', 1, 2188.20, -0.6, 9.88],
  ], ['live-isa', 'live-invest']);

  const liveTotal = 48210.36;
  const yearVals = walk(7, 365, 41200, liveTotal - 212.40, 0.012);
  const liveDaily = [];
  yearVals.forEach((v, i) => {
    const day = dayOffset(today, i - 365);
    // Split each day's total across the two accounts in today's proportion.
    liveDaily.push({ accountId: 'live-isa', day, totalValue: round2(v * (45822.16 / liveTotal)) });
    liveDaily.push({ accountId: 'live-invest', day, totalValue: round2(v - round2(v * (45822.16 / liveTotal))) });
  });
  liveDaily.push({ accountId: 'live-isa', day: today, totalValue: 45822.16 });
  liveDaily.push({ accountId: 'live-invest', day: today, totalValue: 2388.20 });

  // Net contributions give +6.1% all time; £14,200 went into the ISA this tax year.
  const liveMoves = [
    { accountId: 'live-isa', type: 'DEPOSIT', amount: 29038.60, at: '2025-11-03T10:00:00Z' },
    { accountId: 'live-invest', type: 'DEPOSIT', amount: 2200.00, at: '2025-12-01T10:00:00Z' },
    { accountId: 'live-isa', type: 'DEPOSIT', amount: 10000.00, at: `${ty.start}T09:00:00Z` },
    { accountId: 'live-isa', type: 'DEPOSIT', amount: 4200.00, at: dayOffset(today, -40) + 'T09:00:00Z' },
  ];

  const jggi = {
    id: 'rec-jggi', mode: 'live', status: 'open', side: 'buy', qty: 40, ...pick('JGGI'), account: 'ISA',
    slice: 'active', strategy: 'Discount reversion', orderType: 'limit', limit: 5.84,
    weightAfter: 4.8, createdAt: at(0, 16, 2, now), expiresAt: new Date(now.getTime() + 3 * 86400000).toISOString(),
    rationale: 'JGGI’s discount to net asset value has widened to 6.8%, against a 12-month average of 2.1%. In walk-forward tests since 2014, buying at gaps like this beat the core by 2.1% a year after costs, and 58% of 63 signals came out ahead. The worst fall in testing was 14%, so the stop sits at £5.37. Results were weaker after 2022, which holds confidence at Medium.',
    exitPlan: 'Sell when the discount closes to its 12-month average, or at the stop of £5.37 (−8%).',
    ruleBased: false,
    inputs: confidenceInputs([['+2.1% a year', 1], ['58%', 1], ['−14%', 1], ['63 signals · 11 yrs', 2], ['4 of 5 windows', 1], ['0.35% round trip', 2]]),
    backtestRun: 'bt-2026-11-29-dr-jggi',
    flags: [
      { kind: 'critic', title: 'Backtest critic: passed', caption: 'Weaker results after 2022. Logged with the strategy.' },
      { kind: 'news', title: 'News check: nothing notable', caption: 'No closure, manager change or sharp discount move in 30 days.' },
    ],
  };
  const vfeg = {
    id: 'rec-vfeg', mode: 'live', status: 'open', side: 'buy', qty: 7, ...pick('VFEG'), account: 'ISA',
    slice: 'core', strategy: 'Monthly contribution', orderType: 'limit', limit: 57.10,
    weightAfter: 10.4, createdAt: at(0, 16, 2, now), expiresAt: new Date(now.getTime() + 3 * 86400000).toISOString(),
    rationale: 'This month’s core contribution goes to the most underweight core holding. VFEG is at 9.4% of the core against a 10% target, so 7 shares bring it to 10.4% without selling anything.',
    exitPlan: 'Core holding: no exit. It is rebalanced when it drifts more than 5 points from target.',
    ruleBased: true, ruleBand: 'High', inputs: [], flags: [],
  };
  const liveRecs = [
    jggi, vfeg,
    { id: 'rec-pct', mode: 'live', status: 'rejected', side: 'buy', qty: 15, ...pick('PCT'), slice: 'active', strategy: 'Discount reversion', limit: 4.01, decidedAt: at(2, 9, 12, now), reason: 'Too close to the active cap', band: 'Low' },
    { id: 'rec-vwrp', mode: 'live', status: 'filled', side: 'buy', qty: 6, ...pick('VWRP'), slice: 'core', strategy: 'Rebalance', limit: 118.20, fillPrice: 118.14, decidedAt: at(4, 10, 6, now), band: 'High' },
    { id: 'rec-fcit', mode: 'live', status: 'expired', side: 'sell', qty: 10, ...pick('FCIT'), slice: 'active', strategy: 'Momentum rotation', limit: 11.30, decidedAt: at(6, 16, 30, now), band: 'Medium' },
  ];

  // ------------------------------------------------------------------ demo
  const demoAccounts = [{ id: 'demo-invest', kind: 'invest', label: 'Paper', cash: 1554.22, reserved: 250.00, totalValue: 51384.20 }];
  const demoPositions = positions([
    ['VWRP', 0, 25010.40, 0.4, 118.20],
    ['VAGS', 0, 11620.18, -0.1, 23.64],
    ['VFEG', 0, 3940.60, 0.9, 57.10],
    ['FCIT', 0, 2484.10, 0.3, 11.24],
    ['PCT', 0, 2561.50, 1.4, 4.06],
    ['JGGI', 0, 2400.70, 0.2, 5.84],
    ['CTY', 0, 1562.50, 0.1, 4.30],
  ], ['demo-invest']);
  const demoVals = walk(11, 120, 50000, 51384.20 - 96.10, 0.009);
  const demoDaily = demoVals.map((v, i) => ({ accountId: 'demo-invest', day: dayOffset(today, i - 120), totalValue: v }));
  demoDaily.push({ accountId: 'demo-invest', day: today, totalValue: 51384.20 });
  const demoMoves = [{ accountId: 'demo-invest', type: 'DEPOSIT', amount: 50000, at: dayOffset(today, -120) + 'T09:00:00Z' }];

  const autoTrades = [
    { id: 'auto-smt', mode: 'demo', status: 'filled', side: 'sell', qty: 18, ...pick('SMT'), slice: 'active', strategy: 'Momentum rotation', why: 'Momentum rotation exit: trend signal turned negative', orderType: 'market', fillPrice: 9.82, filledAt: at(0, 14, 31, now), band: 'Medium' },
    { id: 'auto-pct', mode: 'demo', status: 'filled', side: 'buy', qty: 25, ...pick('PCT'), slice: 'active', strategy: 'Discount reversion', why: 'Discount reversion entry', orderType: 'market', fillPrice: 4.12, filledAt: at(0, 10, 4, now), band: 'High' },
    { id: 'auto-cty', mode: 'demo', status: 'filled', side: 'buy', qty: 120, ...pick('CTY'), slice: 'active', strategy: 'Discount reversion', why: 'Discount reversion entry', orderType: 'market', fillPrice: 4.29, filledAt: at(3, 11, 15, now), band: 'Medium' },
  ];

  const activity = [
    { at: at(0, 16, 2, now), mode: 'live', status: 'recommended', event: 'Recommended', detail: 'Buy 40 × JGGI · limit £5.84', slice: 'active', strategy: 'Discount reversion', band: 'Medium' },
    { at: at(0, 16, 2, now), mode: 'live', status: 'recommended', event: 'Recommended', detail: 'Buy 7 × VFEG · limit £57.10', slice: 'core', strategy: 'Monthly contribution', band: 'High' },
    { at: at(0, 14, 31, now), mode: 'demo', status: 'filled', event: 'Filled', detail: 'Sell 18 × SMT at £9.82', slice: 'active', strategy: 'Momentum rotation', band: null },
    { at: at(0, 14, 30, now), mode: 'demo', status: 'auto', event: 'Auto-placed', detail: 'Sell 18 × SMT · market order', slice: 'active', strategy: 'Momentum rotation', band: 'Medium' },
    { at: at(0, 10, 4, now), mode: 'demo', status: 'filled', event: 'Filled', detail: 'Buy 25 × PCT at £4.12', slice: 'active', strategy: 'Discount reversion', band: null },
    { at: at(0, 10, 3, now), mode: 'demo', status: 'auto', event: 'Auto-placed', detail: 'Buy 25 × PCT · market order', slice: 'active', strategy: 'Discount reversion', band: 'High' },
    { at: at(2, 9, 12, now), mode: 'live', status: 'rejected', event: 'Rejected by you', detail: 'Buy 15 × PCT · “Too close to the active cap”', slice: 'active', strategy: 'Discount reversion', band: 'Low' },
    { at: at(3, 11, 15, now), mode: 'demo', status: 'auto', event: 'Auto-placed', detail: 'Buy 120 × CTY · market order', slice: 'active', strategy: 'Discount reversion', band: 'Medium' },
    { at: at(4, 10, 6, now), mode: 'live', status: 'filled', event: 'Filled', detail: 'Buy 6 × VWRP at £118.14 (limit £118.20)', slice: 'core', strategy: 'Rebalance', band: null },
    { at: at(4, 10, 5, now), mode: 'live', status: 'approved', event: 'Approved by you', detail: 'Buy 6 × VWRP · limit £118.20', slice: 'core', strategy: 'Rebalance', band: 'High' },
    { at: at(7, 19, 40, now), mode: 'settings', status: 'changed', event: 'Changed', detail: 'Daily live order limit 5 → 4', slice: null, strategy: null, band: null },
  ];

  const results = {
    period: '1Y',
    days: Array.from({ length: 52 }, (_, i) => dayOffset(today, (i - 51) * 7)),
    series: {
      // Weekly cumulative returns (%), from index levels starting at 100.
      active: walk(3, 52, 100, 109.1, 0.022).map((v) => round2(v - 100)),
      core: walk(5, 52, 100, 106.4, 0.012).map((v) => round2(v - 100)),
      bench: walk(9, 52, 100, 107.0, 0.016).map((v) => round2(v - 100)),
    },
    activeReturn: 9.1, coreReturn: 6.4, benchReturn: 7.0, benchName: 'FTSE All-World',
    review: { status: 'ok', pts: 2.7, asOf: dayOffset(today, -1), nextCheck: dayOffset(today, 2) },
    calibration: { horizon: '3 months', note: 'High-confidence calls are beating Low ones. The scoring holds.', rows: [
      { band: 'High', pct: 71, n: 7 }, { band: 'Medium', pct: 56, n: 18 }, { band: 'Low', pct: 40, n: 10 },
    ] },
    strategies: [
      { name: 'Discount reversion', slice: 'active', trades: 14, hitRate: 62, vsCore: 3.2 },
      { name: 'Momentum rotation', slice: 'active', trades: 9, hitRate: 44, vsCore: -1.1 },
      { name: 'Core rebalance', slice: 'core', trades: 6, hitRate: null, vsCore: null },
    ],
    monthly: { month: 'November', text: 'The core gained 0.8% in November and stayed within 2 points of its targets, so no rebalance was needed. Discount reversion had two wins and one small loss. Momentum rotation is behind the core over 6 months; it is worth watching before the December review.' },
  };

  const syncAt = new Date(now.getTime() - 2 * 60000).toISOString();
  const common = { instruments: INSTRUMENTS, activity, results, research: sampleResearch(now) };
  return {
    settings: structuredClone(SAMPLE_SETTINGS),
    live: {
      ...common, mode: 'live', accounts: liveAccounts, positions: livePositions, dailyValues: liveDaily, movements: liveMoves,
      sync: { at: syncAt, status: 'ok' }, recommendations: liveRecs, autoTrades: [], demoSummary: null,
    },
    demo: {
      ...common, mode: 'demo', accounts: demoAccounts, positions: demoPositions, dailyValues: demoDaily, movements: demoMoves,
      sync: { at: syncAt, status: 'ok' }, recommendations: [], autoTrades,
      demoSummary: { startValue: 50000, tradesThisMonth: 3, breaches: 0, duplicates: 0 },
    },
  };

  function pick(symbol) {
    const i = bySymbol[symbol];
    return { ticker: i.ticker, symbol, name: i.name };
  }
}
