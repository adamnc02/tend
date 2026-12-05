// node --test tests/   (no dependencies)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { researchView, pickReview, leftOutText, runView } from '../js/research.js';
import { sampleResearch } from '../js/data/sample-research.js';
import { renderResearch } from '../js/screens/results.js';

const strat = (id, kind, slice = 'active', benchmark = 'core') => ({ id, kind, slice, benchmark, description: `${id} rule` });
const bt = (id, strategy_id, created_at, extra = {}) => ({
  id, strategy_id, created_at, data_from: '2012-01-03', data_to: '2026-12-04', n_folds: 2, years_tested: '2.0',
  oos_return_pct: '8.1', benchmark_return_pct: '7.0', excess_return_pct: '1.1', hit_rate_pct: '55', max_drawdown_pct: '20',
  n_signals: 30, consistency_pct: '50', cost_drag_pct: '0.4', turnover_pct: '60',
  scores: [{ excess_pts: 1, hit_rate_pts: 1, drawdown_pts: 2, sample_pts: 1, consistency_pts: 0, costs_pts: 2, total: 7, band: 'medium', sample_capped: false }],
  backtest_folds: [
    { fold: 2, test_to: '2025-12-31', strategy_return_pct: '5.0', benchmark_return_pct: '6.0', n_signals: 4 },
    { fold: 1, test_to: '2024-12-31', strategy_return_pct: '10.0', benchmark_return_pct: '7.5', n_signals: 5 },
  ],
  ...extra,
});

test('one entry per strategy, from its latest backtest, numbers as numbers', () => {
  const v = researchView({
    strategies: [strat('trend-v1', 'trend_filter'), strat('core-v1', 'core_rebalance', 'core', 'VWRL.L'), strat('untested', 'absolute_momentum')],
    backtests: [bt(1, 'trend-v1', '2026-12-01T22:00:00Z', { excess_return_pct: '-3' }), bt(2, 'trend-v1', '2026-12-04T22:00:00Z'), bt(3, 'core-v1', '2026-12-04T22:00:00Z')],
    symbols: [{ symbol: 'VWRL.L', name: 'FTSE All-World' }],
  });
  assert.deepEqual(v.strategies.map((s) => s.id), ['core-v1', 'trend-v1'], 'core first; untested left out');
  const t = v.strategies[1];
  assert.equal(t.figures.excess, 1.1, 'the latest backtest');
  assert.equal(t.name, 'Trend filter');
  assert.equal(t.benchmark, 'the core');
  assert.equal(v.strategies[0].benchmark, 'FTSE All-World', 'a symbol shows its name');
  assert.deepEqual(t.folds.map((f) => f.to), ['2024-12-31', '2025-12-31'], 'folds in order');
  assert.equal(t.folds[0].lead, 2.5);
  assert.equal(t.score.band, 'Medium');
  assert.equal(t.score.capped, null);
});

test('the score cap says which rule made it Low', () => {
  const s = (extra) => researchView({ strategies: [strat('a', 'trend_filter')], backtests: [bt(1, 'a', 'x', { scores: { ...extra, total: 5, band: 'low' } })] }).strategies[0].score;
  assert.equal(s({ excess_pts: 0, sample_capped: true }).capped, 'benchmark');
  assert.equal(s({ excess_pts: 1, sample_capped: true }).capped, 'sample');
  assert.equal(s({ excess_pts: 1, sample_capped: false }).capped, null);
  assert.equal(researchView({ strategies: [strat('a', 'trend_filter')], backtests: [bt(1, 'a', 'x', { scores: [] })] }).strategies[0].score, null);
});

test("Claude's review wins over a template; otherwise the latest", () => {
  const claude = { model: 'claude-haiku-5-5', verdict: 'concerns', flags: ['few_trades'], text: 'c', created_at: '2026-12-01' };
  const tmplNew = { model: 'template', verdict: 'serious_concerns', flags: [], text: 't2', created_at: '2026-12-04' };
  const tmplOld = { model: 'template', verdict: 'no_concerns', flags: [], text: 't1', created_at: '2026-11-01' };
  assert.equal(pickReview([tmplNew, claude]).text, 'c');
  assert.equal(pickReview([claude, tmplNew]).byClaude, true);
  assert.equal(pickReview([tmplOld, tmplNew]).text, 't2');
  assert.equal(pickReview([tmplOld]).byClaude, false);
  assert.equal(pickReview([]), null);
});

test('left-out reasons read as plain English', () => {
  assert.match(leftOutText('no benchmark_symbol set'), /No benchmark is chosen/);
  assert.match(leftOutText('core instruments without a target weight: VWRPl_EQ, VAGSl_EQ'), /no target weight: VWRPl_EQ, VAGSl_EQ\./);
  assert.match(leftOutText('discount_reversion not built: no NAV history source'), /^Discount reversion/);
  assert.equal(leftOutText('something new'), 'something new');
  const r = runView({ started_at: 'a', finished_at: 'b', status: 'partial', detail: { prices: { 'X.L': { error: 'HTTP 404' }, 'Y.L': { rows: 3 } }, strategies: { s1: { error: 'boom' }, s2: { band: 'low' } }, unmapped: ['ZZZ'] } });
  assert.equal(r.at, 'b');
  assert.deepEqual(r.notes, ["tend can't find price history for ZZZ.", "Prices for X.L couldn't be fetched: HTTP 404", "s1 wasn't tested: boom"]);
  assert.deepEqual(runView({ status: 'ok', detail: { strategies: 'none: see left_out' } }).notes, []);
});

test('the sample research is coherent: score totals, consistency and verdicts', () => {
  const v = sampleResearch(new Date('2026-12-05T12:00:00Z'));
  assert.equal(v.strategies.length, 4);
  for (const s of v.strategies) {
    const p = s.score.points;
    assert.equal(s.score.total, p.excess + p.hitRate + p.drawdown + p.sample + p.consistency + p.costs, s.id);
    const ahead = s.folds.filter((f) => f.lead > 0).length / s.folds.length * 100;
    assert.equal(s.figures.consistency, ahead, `${s.id} consistency`);
    if (s.review.byClaude) assert.doesNotMatch(s.review.text, /\d/, 'Claude never writes a digit');
  }
  assert.deepEqual(v.run.leftOut.length, 1);
});

test('the research section renders: strategies, empty, and an error', () => {
  const html = renderResearch(sampleResearch(new Date('2026-12-05T12:00:00Z')));
  for (const t of ['Core rebalance', 'Trend filter', 'Absolute momentum', 'Momentum rotation', 'Written by Claude', 'Automatic review', 'One good year', 'Serious concerns']) {
    assert.ok(html.includes(t), t);
  }
  const empty = renderResearch(researchView({ run: { status: 'ok', finished_at: '2026-12-05T03:43:40Z', detail: { left_out: ['no benchmark_symbol set'] } } }));
  assert.match(empty, /No strategies tested yet/);
  assert.match(empty, /No benchmark is chosen yet/);
  assert.match(renderResearch({ run: null, strategies: [], error: 'permission denied' }), /Couldn't load the research results: permission denied/);
  assert.match(renderResearch(researchView({})), /No research run yet/);
  assert.equal(renderResearch(undefined), '');
});

test('markup from the database is escaped', () => {
  const v = researchView({ strategies: [{ ...strat('a', 'trend_filter'), description: '<img src=x onerror=alert(1)>' }], backtests: [bt(1, 'a', '2026-12-04T22:00:00Z')],
    reviews: [{ strategy_id: 'a', model: 'claude-haiku-5-5', verdict: 'concerns', flags: ['<b>'], text: '<script>x</script>', created_at: 'x' }] });
  const html = renderResearch(v);
  assert.ok(!html.includes('<img src=x') && !html.includes('<script>x') && !html.includes('<b></span>'));
});
