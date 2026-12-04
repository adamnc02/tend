import { esc, pct, pts, signClass, dayMonth } from '../format.js';
import { chips, multiLine, monthAxis, emptyState, infoBtn, labelInfo } from '../ui.js';

const GUIDE_LINKS = [['rules', 'The four rules'], ['results', 'Reading the results'], ['benchmark', 'The benchmark']]
  .map(([t, l]) => `<button class="btn compact" data-action="help" data-topic="${t}">${esc(l)}</button>`).join('');

const PERIOD_POINTS = { '1M': 5, '3M': 14, '1Y': 52, All: Infinity };

// Rebase a cumulative-return series (%) to the start of the visible window.
function rebase(values) {
  const base = 1 + values[0] / 100;
  return values.map((v) => ((1 + v / 100) / base - 1) * 100);
}

export function renderResults(ctx) {
  const r = ctx.data.results;
  if (!r) {
    return `<section class="card">${emptyState('No results yet.',
      'Core vs active vs benchmark, per-strategy results and calibration start once the research engine (Phase 2) and demo trading (Phase 3) have something to measure. Until then, the Portfolio tab shows how the account itself is doing.',
      `<div class="btn-row" style="justify-content:center;flex-wrap:wrap">${GUIDE_LINKS}</div>`)}</section>`;
  }
  const n = Math.min(r.days.length, PERIOD_POINTS[ctx.ui.resultsPeriod] || 52);
  const cut = (a) => rebase(a.slice(-n));
  const active = cut(r.series.active), core = cut(r.series.core), bench = cut(r.series.bench);
  const last = (a) => a[a.length - 1];
  const a = last(active), c = last(core), b = last(bench);
  const days = r.days.slice(-n).map((day) => ({ day }));
  const ok = r.review.status === 'ok';

  return `
  <div class="grid only-laptop">
    <section class="card kpi"><span class="k-label">Active</span><span class="k-value">${pct(a, { sign: true })}</span><span class="k-sub gain">${esc(periodName(ctx.ui.resultsPeriod))}</span></section>
    <section class="card kpi"><span class="k-label">Core</span><span class="k-value">${pct(c, { sign: true })}</span><span class="k-sub">${esc(periodName(ctx.ui.resultsPeriod))}</span></section>
    <section class="card kpi">${labelInfo('Benchmark', 'benchmark', 'k-label')}<span class="k-value">${pct(b, { sign: true })}</span><span class="k-sub">${esc(r.benchName)}</span></section>
    <section class="card kpi"><span class="k-label">Active vs core</span><span class="k-value">${pts(a - c)}</span><span class="k-sub ${ok ? 'gain' : 'loss'}">${ok ? 'Keeps its place' : 'Flagged for review'}</span></section>
  </div>
  <section class="card">
    <div class="row-between" style="flex-wrap:wrap">
      <div class="legend">
        <span><i class="key active"></i>Active <b>${pct(a, { sign: true })}</b></span>
        <span><i class="key core"></i>Core <b>${pct(c, { sign: true })}</b></span>
        <span class="label-info"><i class="key bench"></i>Benchmark <b>${pct(b, { sign: true })}</b>${infoBtn('benchmark', 'the benchmark')}</span>
      </div>
      ${chips('rperiod', ['1M', '3M', '1Y', 'All'], ctx.ui.resultsPeriod, { label: 'Results period' })}
    </div>
    ${multiLine([{ values: bench, cls: 'bench' }, { values: core, cls: 'core' }, { values: active, cls: 'active' }], { height: 260, label: `Over ${periodName(ctx.ui.resultsPeriod)}: active ${pct(a, { sign: true })}, core ${pct(c, { sign: true })}, benchmark ${pct(b, { sign: true })}` })}
    ${monthAxis(days)}
  </section>
  <div class="results-grid">
    <section class="card">
      <div class="row-between">${labelInfo('Active slice · 12-month review', 'core-active')}<span class="pill ${ok ? 'ok' : 'flagged'}">${ok ? 'Keeps its place' : 'Move back to core'}</span></div>
      <p><span class="fig" style="font-size:34px;font-weight:600">${pts(r.review.pts)}</span> <span class="muted">${r.review.pts >= 0 ? 'ahead of' : 'behind'} the core</span></p>
      <p class="small muted">Rolling 12 months to ${esc(dayMonth(r.review.asOf + 'T12:00:00Z'))}. Next check ${esc(dayMonth(r.review.nextCheck + 'T12:00:00Z'))}. If the active slice falls behind, Tend will recommend moving it back into the core.</p>
    </section>
    <section class="card">
      <span class="label">Calibration</span>
      <p>${esc(r.calibration.note)}</p>
      ${r.calibration.rows.map((row) => `<div class="cal-row"><div class="row-between"><b>${esc(row.band)}</b><span><b>${row.pct}%</b> <span class="muted">beat benchmark · ${row.n} calls</span></span></div><div class="cal-bar"><span style="width:${row.pct}%"></span></div></div>`).join('')}
      <p class="caption muted">Outcomes at ${esc(r.calibration.horizon)}, live and demo combined.</p>
    </section>
    <section class="card">
      <div class="row-between">${labelInfo('Strategies', 'rules')}<span class="label-info"><span class="small muted">vs core</span>${infoBtn('results', 'reading the results')}</span></div>
      <div>${r.strategies.map((s) => `<div class="strategy"><div><b>${esc(s.name)}</b><span class="small muted">${s.slice === 'core' ? 'Core' : 'Active'} · ${s.trades} trades · hit rate ${s.hitRate == null ? '—' : s.hitRate + '%'}</span></div>
        <span class="fig ${s.vsCore == null ? 'muted' : signClass(s.vsCore, 1)}" style="font-weight:600">${s.vsCore == null ? 'rule-based' : pts(s.vsCore)}</span></div>`).join('')}</div>
    </section>
    <section class="card">
      <div class="row-between"><span class="label">${esc(r.monthly.month)} review</span><span class="small muted">Written by Claude</span></div>
      <p class="rationale">${esc(r.monthly.text)}</p>
    </section>
  </div>`;
}

function periodName(p) {
  return { '1M': '1 month', '3M': '3 months', '1Y': '12 months', All: 'all time' }[p];
}
