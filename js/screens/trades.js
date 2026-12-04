import { esc, money, pct, time, signClass } from '../format.js';
import { confidence, expiryText, daysLeftText, tradeTitle } from '../model.js';
import { band, dots, tag, emptyState } from '../ui.js';
import { icon } from '../icons.js';

const STATUS = {
  open: ['Waiting', 'st-recommended'], approved: ['Approved', 'st-approved'], filled: ['Filled', 'st-filled'],
  rejected: ['Rejected', 'st-rejected'], expired: ['Expired', 'st-expired'],
};

function recBand(r, s) {
  return r.ruleBased ? { band: r.ruleBand } : confidence(r.inputs, s.confidence_bands);
}

function isExpired(r, now) { return r.status === 'open' && new Date(r.expiresAt) <= now; }

function listCard(r, ctx, selected) {
  const exp = isExpired(r, ctx.now);
  const c = recBand(r, ctx.data.settings);
  return `<section class="card rec-card${selected ? ' selected' : ''}${exp ? ' expired' : ''}">
    <button class="rec-open" data-action="select-rec" data-id="${esc(r.id)}" aria-current="${selected}">
      <span class="row-between"><span class="trade-title">${esc(tradeTitle(r))}</span>${tag(r.slice === 'core' ? 'Core' : 'Active', r.slice)}</span>
      <span class="trade-meta">Limit ${money(r.limit)} · ${money(r.qty * r.limit)} · ${esc(r.strategy)}</span>
      <span class="row-between">${band(c.band)}<span class="small muted">${esc(daysLeftText(r.expiresAt, ctx.now))}</span></span>
    </button>
  </section>`;
}

function detail(r, ctx) {
  const s = ctx.data.settings;
  const exp = isExpired(r, ctx.now);
  const c = recBand(r, s);
  const total = r.qty * r.limit;
  const busy = ctx.busy.approve === r.id;
  const guard = ctx.guard[r.id];
  const killed = !!s.kill_switch;

  const confidenceBlock = r.ruleBased
    ? `<div class="inputs"><div class="in"><span class="k">Rule-based</span><span class="v">${esc(r.strategy)}</span></div>
        <p class="small muted" style="padding-top:8px">Core recommendations follow a rule (drift, contribution, rebalance), so the rating shows how clear the rule is, not a prediction.</p></div>`
    : `<div class="inputs">
        ${r.inputs.map((i) => `<div class="in"><span class="k">${esc(i.label)}</span><span class="v">${esc(i.value)} ${dots(i.score)}</span></div>`).join('')}
        <div class="in"><span class="k">Score</span><span class="v">${c.total} of ${c.max} · ${c.capped ? `Low: ${c.capped === 'benchmark' ? 'doesn’t beat its benchmark' : 'too few signals'}` : `${esc(c.band)} is ${esc(c.range)}`}</span></div>
      </div>`;

  const actions = exp
    ? '<p class="muted">This recommendation expired without a decision.</p>'
    : `<button class="btn primary block" data-action="approve" data-id="${esc(r.id)}"${busy || killed ? ' disabled' : ''}>${busy ? '<span class="spinner" aria-hidden="true"></span> Placing order…' : `Approve ${money(total)}`}</button>
       ${guard ? `<p class="guard-msg" role="alert">${esc(guard)}. No order was placed.</p>` : ''}
       <div class="btn-row">
         <button class="btn" data-action="edit-down" data-id="${esc(r.id)}"${busy || killed ? ' disabled' : ''}>Edit down</button>
         <button class="btn reject" data-action="reject" data-id="${esc(r.id)}"${busy ? ' disabled' : ''}>Reject</button>
       </div>`;

  return `<section class="card" style="padding:20px">
    <div class="row-between"><span class="label ${exp ? '' : 'teal'}">${exp ? 'Expired' : 'Waiting for you'}</span><span class="small muted">${esc(expiryText(r.expiresAt, ctx.now))}</span></div>
    <div>
      <h2 class="trade-title-lg">${esc(tradeTitle(r))}</h2>
      <p class="muted" style="margin-top:6px">${esc(r.name)} · ${esc(r.account || '')}</p>
    </div>
    <div class="tags">${tag(r.slice === 'core' ? 'Core' : 'Active', r.slice)}${tag(r.strategy)}${tag(r.orderType === 'market' ? 'Market order' : 'Limit order')}</div>
    <div class="stat-tiles">
      <div class="stat"><span>Limit</span><b>${money(r.limit)}</b></div>
      <div class="stat"><span>Total</span><b>${money(total)}</b></div>
      <div class="stat"><span>After</span><b>${pct(r.weightAfter)}</b></div>
    </div>
    <div><p class="label" style="margin-bottom:8px">Why <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:400">· ${r.ruleBased ? 'from the rule' : 'Written by Claude'}</span></p><p class="rationale">${esc(r.rationale)}</p></div>
    <div><p class="label" style="margin-bottom:8px">Exit plan</p><p>${esc(r.exitPlan)}</p></div>
    <div><div class="row-between" style="margin-bottom:8px"><span class="label">Confidence</span>${band(c.band)}</div>${confidenceBlock}</div>
    ${r.backtestRun ? `<a class="link-btn" href="#/trades/${esc(r.id)}" data-action="backtest" data-run="${esc(r.backtestRun)}">View full backtest run ${icon('external', 16)}</a>` : ''}
    ${(r.flags || []).map((f) => `<div class="flag">${icon(f.kind === 'critic' ? 'flask' : 'news', 18).replace('class="ico"', `class="ico ${f.kind}"`)}<div><b>${esc(f.title)}</b><span>${esc(f.caption)}</span></div></div>`).join('')}
    ${actions}
  </section>`;
}

function decidedList(recs) {
  if (!recs.length) return '';
  return `<div><p class="label" style="margin:8px 0 6px">Recently decided</p>
    ${recs.map((r) => { const [w, cls] = STATUS[r.status] || ['', '']; return `<div class="decided-row"><span>${esc(tradeTitle(r))}</span><span class="status-word ${cls}">${esc(w)}</span></div>`; }).join('')}
  </div>`;
}

export function renderTrades(ctx) {
  if (ctx.mode === 'demo') return renderDemoTrades(ctx);
  const d = ctx.data;
  const all = d.recommendations || [];
  const waiting = all.filter((r) => r.status === 'open').sort((a, b) => isExpired(a, ctx.now) - isExpired(b, ctx.now));
  const decided = all.filter((r) => r.status !== 'open').sort((a, b) => (b.decidedAt || '').localeCompare(a.decidedAt || ''));
  const killed = d.settings.kill_switch
    ? `<div class="banner" role="status">${icon('power', 18)}<span>Automation is paused by the kill switch. Approve is disabled until it is switched off in Settings.</span></div>` : '';

  if (!waiting.length) {
    return `${killed}${ctx.staleStrip || ''}<section class="card">${emptyState('Nothing waiting.', 'Tend will notify you when a trade needs you.')}</section>${decidedList(decided)}`;
  }
  const selId = ctx.route.param && waiting.some((r) => r.id === ctx.route.param) ? ctx.route.param : ctx.ui.recId && waiting.some((r) => r.id === ctx.ui.recId) ? ctx.ui.recId : waiting[0].id;
  const sel = waiting.find((r) => r.id === selId);
  const live = waiting.filter((r) => !isExpired(r, ctx.now)).length;

  return `${killed}${ctx.staleStrip || ''}
  <p class="muted only-mobile">${live} recommendation${live === 1 ? '' : 's'} waiting for your approval</p>
  <div class="trades-layout">
    <div style="display:flex;flex-direction:column;gap:12px">
      <p class="label">Waiting · ${waiting.length}</p>
      ${waiting.map((r) => listCard(r, ctx, r.id === selId)).join('')}
      <div class="only-laptop">${decidedList(decided)}</div>
    </div>
    <div id="rec-detail">${detail(sel, ctx)}</div>
  </div>
  <div class="only-mobile">${decidedList(decided)}</div>`;
}

function renderDemoTrades(ctx) {
  const d = ctx.data;
  const s = d.demoSummary;
  const value = d.accounts.reduce((t, a) => t + (a.totalValue || 0), 0);
  const since = s?.startValue ? ((value - s.startValue) / s.startValue) * 100 : null;
  const trades = d.autoTrades || [];
  const summary = `<div class="grid">
    <section class="card kpi"><span class="k-label">Paper account</span><span class="k-value">${d.accounts.length ? money(value) : '—'}</span><span class="k-sub ${signClass(since, 1)}">${since == null ? 'Not synced yet' : `${pct(since, { sign: true })} since demo start`}</span></section>
    <section class="card kpi"><span class="k-label">Demo trades this month</span><span class="k-value">${s ? s.tradesThisMonth : 0}</span><span class="k-sub">of ${esc(d.settings.active_trades_per_month)} allowed</span></section>
    <section class="card kpi only-laptop"><span class="k-label">Guardrail breaches</span><span class="k-value">${s ? s.breaches : 0}</span><span class="k-sub gain">Since demo start</span></section>
    <section class="card kpi only-laptop"><span class="k-label">Duplicate orders</span><span class="k-value">${s ? s.duplicates : 0}</span><span class="k-sub gain">Since demo start</span></section>
  </div>`;
  if (!trades.length) {
    return `<p class="muted only-mobile">Demo trades place themselves under the same guardrails. Nothing needs your approval.</p>${summary}
      <section class="card">${emptyState('No demo trades yet.', 'Autonomous demo trading starts in Phase 3, once the research engine has strategies that pass their backtests.')}</section>`;
  }
  return `<p class="muted only-mobile">Demo trades place themselves under the same guardrails. Nothing needs your approval.</p>
  ${summary}
  <p class="label">Placed automatically</p>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr))">
    ${trades.map((t) => `<section class="card">
      <div class="auto-head"><span class="auto-label">Placed automatically</span><span class="small muted">${esc(time(t.filledAt))}</span></div>
      <h2 class="trade-title-lg">${esc(tradeTitle(t))}</h2>
      <p class="trade-meta">Filled at ${money(t.fillPrice)} · ${esc(t.orderType)} · ${esc(t.why || t.strategy)}</p>
      <div class="row-between">${band(t.band)}<a class="link-btn" href="#/activity" data-action="evidence" data-id="${esc(t.id)}">Evidence</a></div>
    </section>`).join('')}
  </div>
  <a class="link-btn" href="#/activity" data-action="all-demo-activity">All demo activity ${icon('chevron', 18)}</a>`;
}

export function findRec(ctx, id) {
  return (ctx.data.recommendations || []).find((r) => r.id === id);
}
