import { esc, pct, pts, num, signClass, dayMonth, time, monthShort } from '../format.js';
import { chips, multiLine, monthAxis, emptyState, infoBtn, labelInfo, band, dots, sliceTag, tag } from '../ui.js';
import { VERDICTS, FLAG_LABELS } from '../research.js';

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
    return `${renderResearch(ctx.data.research)}
    <section class="card">${emptyState('No trading results yet.',
      'Core vs active vs benchmark on your own accounts, and how well the confidence bands predict outcomes, start once demo trading (Phase 3) has something to measure. Until then, the Portfolio tab shows how the account itself is doing.',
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
  </div>
  ${renderResearch(ctx.data.research)}`;
}

// ---------------------------------------------------------------------------
// Strategy research: tend-research's backtests, scores and critic reviews.
// ---------------------------------------------------------------------------
export function renderResearch(res) {
  if (!res) return '';
  const run = res.run;
  const notes = [...(run?.leftOut || []), ...(run?.notes || [])];
  const last = run ? `Last run ${esc(dayMonth(run.at))}, ${esc(time(run.at))}${run.status === 'ok' ? '' : ` · ${esc(run.status)}`}` : 'No research run yet';
  const head = `<section class="card">
    <div class="row-between" style="flex-wrap:wrap">${labelInfo('Strategy research', 'results')}<span class="small muted">${last}</span></div>
    <p class="small muted">Each rule replayed on past prices, after costs, on years it was never tuned on. The figures are the code's; reviews are advice only and never change a score.</p>
    ${res.error ? `<p class="small loss">Couldn't load the research results: ${esc(res.error)}</p>` : ''}
    ${notes.length ? `<ul class="small research-notes">${notes.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${!res.error && !res.strategies.length ? emptyState('No strategies tested yet.',
      'Tests start once a benchmark is chosen and the allow-list has core funds with target weights. The research job runs every weekday evening.',
      `<div class="btn-row" style="justify-content:center;flex-wrap:wrap"><button class="btn compact" data-action="help" data-topic="rules">The four rules</button><button class="btn compact" data-action="help" data-topic="benchmark">The benchmark</button></div>`) : ''}
  </section>`;
  if (!res.strategies.length) return head;
  return `${head}<div class="results-grid">${res.strategies.map(strategyCard).join('')}</div>`;
}

function strategyCard(s) {
  const f = s.figures, sc = s.score;
  const year = (d) => String(d || '').slice(0, 4);
  const capped = sc?.capped === 'benchmark' ? `Low because it didn't beat ${esc(s.benchmark)}.`
    : sc?.capped === 'sample' ? 'Low because it made too few trades to judge.' : '';
  return `<section class="card research">
    <div class="row-between"><span class="r-title"><b>${esc(s.name)}</b>${sliceTag(s.slice)}</span>${sc ? band(sc.band) : '<span class="small muted">Not scored</span>'}</div>
    <p class="small muted">${esc(s.description)}</p>
    <p><span class="fig ${signClass(f.excess, 1)}" style="font-size:28px;font-weight:600">${pts(f.excess)}</span> <span class="muted">a year vs ${esc(s.benchmark)}</span></p>
    <p class="small muted">${pct(f.oos)} a year against ${pct(f.bench)} · tested ${esc(year(s.tested.from))}–${esc(year(s.tested.to))}, ${esc(num(s.tested.years, 1))} years out of sample · ${esc(num(f.signals))} trades</p>
    ${capped ? `<p class="small">${capped}</p>` : ''}
    ${reviewBlock(s.review)}
    <details class="help-more">
      <summary>Figures and year by year</summary>
      ${sc ? `<table class="data compact"><thead><tr><th>Figure</th><th class="r">Result</th><th class="r">Score</th></tr></thead><tbody>
        ${[
          ['Excess return', pts(f.excess), sc.points.excess],
          ['Hit rate', pct(f.hitRate, { dp: 0 }), sc.points.hitRate],
          ['Max drawdown', pct(f.maxDrawdown, { dp: 0 }), sc.points.drawdown],
          ['Trades', num(f.signals), sc.points.sample],
          ['Consistency', pct(f.consistency, { dp: 0 }), sc.points.consistency],
          ['Cost drag', `${num(f.costDrag, 2)} pts`, sc.points.costs],
        ].map(([k, v, p]) => `<tr><td>${esc(k)}</td><td class="r fig">${esc(v)}</td><td class="r">${dots(p)}</td></tr>`).join('')}
        <tr><td><b>Total</b></td><td></td><td class="r"><b>${esc(num(sc.total))} of 12</b></td></tr>
      </tbody></table>` : ''}
      ${s.folds.length ? `<table class="data compact"><thead><tr><th>12 months to</th><th class="r">Rule</th><th class="r">${s.benchmark === 'the core' ? 'Core' : 'Benchmark'}</th><th class="r">Lead</th></tr></thead><tbody>
        ${s.folds.map((w) => `<tr><td>${esc(monthShort(w.to))} ${esc(year(w.to))}</td><td class="r fig">${pct(w.mine, { sign: true })}</td><td class="r">${pct(w.bench, { sign: true })}</td><td class="r fig ${signClass(w.lead, 1)}">${pts(w.lead)}</td></tr>`).join('')}
      </tbody></table>` : ''}
      <p class="caption muted">${s.tested.at && !isNaN(Date.parse(s.tested.at)) ? `Tested ${esc(dayMonth(s.tested.at))}.` : ''} ${infoBtn('results', 'reading the results')}</p>
    </details>
  </section>`;
}

function reviewBlock(rv) {
  if (!rv) return '<p class="small muted">Not reviewed yet.</p>';
  const v = VERDICTS[rv.verdict] || { label: rv.verdict, cls: 'note' };
  return `<div class="review">
    <div class="row-between"><span class="pill ${v.cls}">${esc(v.label)}</span><span class="small muted">${rv.byClaude ? 'Written by Claude' : 'Automatic review'}</span></div>
    ${rv.flags.length ? `<div class="flag-row">${rv.flags.map((x) => tag(FLAG_LABELS[x] || x)).join('')}</div>` : ''}
    <p class="rationale">${esc(rv.text)}</p>
  </div>`;
}

function periodName(p) {
  return { '1M': '1 month', '3M': '3 months', '1Y': '12 months', All: 'all time' }[p];
}
