// Sample research results for ?sample, as rows shaped like the tend schema's
// research tables, so the screen goes through the same researchView() as real
// data. Every figure and review is invented; none of it is advice.
import { researchView } from '../research.js';

// Annual returns (%) of the benchmark in each test window, oldest first.
const BENCH = [4.1, -6.3, 18.9, 9.7, 14.2, -8.4, 11.6, 13.0];
const CORE = BENCH.map((b, i) => b + [1.2, -0.8, 0.9, 0.3, -0.4, 1.1, 0.6, -0.1][i]);

const STRATEGIES = [
  {
    id: 'core-rebalance-v1', slice: 'core', kind: 'core_rebalance', benchmark: 'VWRL.L',
    description: 'The core target weights, rebalanced when a holding drifts more than 5 points from its target, and every December.',
    base: BENCH, leads: [1.2, -0.8, 0.9, 0.3, -0.4, 1.1, 0.6, -0.1], signals: [1, 2, 2, 1, 2, 2, 2, 2],
    f: { oos: 7.6, bench: 7.2, excess: 0.4, hit: 58.0, dd: 21.5, n: 14, cons: 62.5, cost: 0.05, turn: 9.0 },
    pts: [1, 1, 1, 0, 1, 2], band: 'low', capped: true,
    review: { verdict: 'concerns', flags: ['few_trades'], model: 'claude-haiku-5-5',
      text: 'It kept pace with its benchmark and edged slightly ahead, but it traded so rarely that the record says little about skill. That is expected for a rule that only rebalances, so judge it on staying close to the mix you chose rather than on its score.' },
  },
  {
    id: 'trend-10m-v1', slice: 'active', kind: 'trend_filter', benchmark: 'core',
    description: 'Each active instrument at an equal share, held while it is above its 10-month average, otherwise cash.',
    base: CORE, leads: [11.0, -1.5, 0.5, -1.2, 0.6, -1.0, 0.4, -0.3], signals: [9, 7, 6, 8, 7, 9, 8, 7],
    f: { oos: 8.7, bench: 7.6, excess: 1.1, hit: 54.0, dd: 18.0, n: 61, cons: 50.0, cost: 0.6, turn: 85.0 },
    pts: [1, 1, 2, 2, 0, 1], band: 'medium', capped: false,
    review: { verdict: 'concerns', flags: ['one_period'], model: 'claude-haiku-5-5',
      text: 'Most of its lead over the core came from a single strong year; in the other years it roughly matched or trailed the core. Its falls were milder than the core\'s, which is the main thing a trend rule is for. Treat the lead as unproven until it shows up in more than one year.' },
  },
  {
    id: 'absmom-12m-v1', slice: 'active', kind: 'absolute_momentum', benchmark: 'core',
    description: 'Each active instrument at an equal share, held while its 12-month return is positive, otherwise cash.',
    base: CORE, leads: [-2.0, 1.1, -1.5, 0.4, -0.9, -1.8, 0.6, -1.5], signals: [6, 7, 5, 6, 6, 7, 5, 6],
    f: { oos: 6.9, bench: 7.6, excess: -0.7, hit: 47.0, dd: 24.0, n: 48, cons: 37.5, cost: 0.7, turn: 70.0 },
    pts: [0, 0, 1, 1, 0, 1], band: 'low', capped: false,
    review: { verdict: 'serious_concerns', flags: ['lags_benchmark', 'inconsistent'], model: 'template',
      text: 'Automatic review (Claude wasn\'t set up for this run). It doesn\'t beat its benchmark out of sample. It beat its benchmark in too few of its test years.' },
  },
  {
    id: 'rotation-top2-12m-v1', slice: 'active', kind: 'momentum_rotation', benchmark: 'core',
    description: 'The best 2 active instruments by 12-month return, equal shares, held only while that return is positive.',
    base: CORE, leads: [3.1, 4.2, -1.0, 2.6, 1.8, -0.5, 4.5, 4.5], signals: [11, 12, 10, 11, 12, 10, 11, 11],
    f: { oos: 10.0, bench: 7.6, excess: 2.4, hit: 61.0, dd: 31.0, n: 88, cons: 75.0, cost: 0.9, turn: 140.0 },
    pts: [2, 2, 1, 2, 2, 1], band: 'high', capped: false,
    review: { verdict: 'no_concerns', flags: [], model: 'claude-haiku-5-5',
      text: 'It beat the core in most of its test years, not just one, and made enough trades for the record to mean something. Its worst fall was deeper than the core\'s, so expect bumpier stretches along the way. Nothing in the figures suggests the result rests on luck.' },
  },
];

export function sampleResearch(now = new Date()) {
  const at = (h) => new Date(now.getTime() - h * 3600000).toISOString();
  const runAt = at(6);
  const day = runAt.slice(0, 10);
  const backtests = STRATEGIES.map((s, k) => ({
    id: 100 + k, strategy_id: s.id, created_at: runAt, data_from: '2012-01-03', data_to: day,
    n_folds: s.leads.length, years_tested: s.leads.length,
    oos_return_pct: s.f.oos, benchmark_return_pct: s.f.bench, excess_return_pct: s.f.excess, hit_rate_pct: s.f.hit,
    max_drawdown_pct: s.f.dd, n_signals: s.f.n, consistency_pct: s.f.cons, cost_drag_pct: s.f.cost, turnover_pct: s.f.turn,
    scores: {
      excess_pts: s.pts[0], hit_rate_pts: s.pts[1], drawdown_pts: s.pts[2], sample_pts: s.pts[3], consistency_pts: s.pts[4],
      costs_pts: s.pts[5], total: s.pts.reduce((a, b) => a + b, 0), band: s.band, sample_capped: s.capped,
    },
    backtest_folds: s.leads.map((lead, i) => ({
      fold: i + 1, test_to: `${2018 + i}-12-31`, strategy_return_pct: +(s.base[i] + lead).toFixed(1),
      benchmark_return_pct: +s.base[i].toFixed(1), n_signals: s.signals[i],
    })),
  }));
  return researchView({
    run: { started_at: runAt, finished_at: runAt, status: 'ok',
      detail: { left_out: ['discount_reversion not built: no NAV history source'] } },
    strategies: STRATEGIES.map(({ id, slice, kind, benchmark, description }) => ({ id, slice, kind, benchmark, description })),
    backtests,
    reviews: STRATEGIES.map((s) => ({ strategy_id: s.id, created_at: runAt, ...s.review })),
    symbols: [{ symbol: 'VWRL.L', name: 'FTSE All-World' }],
  });
}
