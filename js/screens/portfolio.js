import { esc, money, pct, signClass, ago } from '../format.js';
import { portfolioView, historySeries, todayChange, netContributions, isaUsed, periodSlice, londonDay, taxYear, expiryText, tradeTitle, confidence } from '../model.js';
import { band, splitBar, splitLegend, isaCard, areaChart, monthAxis, chips, sliceTag, emptyState, tag, progress, infoBtn, labelInfo } from '../ui.js';
import { icon } from '../icons.js';
import { ISA_ALLOWANCE } from '../config.js';

export function computePortfolio(data, now = new Date()) {
  const today = londonDay(now);
  const pv = portfolioView({ accounts: data.accounts, positions: data.positions, instruments: data.instruments, settings: data.settings });
  const series = historySeries(data.dailyValues);
  const day = todayChange(pv.total, series, data.movements, today);
  const net = netContributions(data.movements);
  const allTime = net > 0 ? ((pv.total - net) / net) * 100 : null;
  const hasIsa = data.accounts.some((a) => a.kind === 'isa');
  const isa = hasIsa
    ? { taxYear: taxYear(today).label, used: isaUsed(data.movements.filter((m) => data.accounts.find((a) => a.id === m.accountId)?.kind === 'isa'), today), allowance: data.settings.isa_allowance ?? ISA_ALLOWANCE }
    : null;
  return { pv, series, day, allTime, isa, today };
}

export function openRecs(data, now = new Date()) {
  return (data.recommendations || []).filter((r) => r.status === 'open' && r.mode === 'live' && new Date(r.expiresAt) > now);
}

function holdingRow(r) {
  const today = r.todayPct == null ? '' : `<span class="${signClass(r.todayPct, 1)}">${pct(r.todayPct, { sign: true })}</span> · `;
  const weight = r.slice === 'core'
    ? `${pct(r.weight)} / target ${r.target == null ? '—' : pct(r.target, { dp: 0 })}`
    : r.slice === 'active' ? `${pct(r.weight)} / cap ${pct(r.cap, { dp: 0 })}` : `${pct(r.weight)} of portfolio`;
  return `<div class="holding">
    <div class="tick">${esc(r.symbol)} ${tag(r.accountLabel)}</div>
    <div class="val">${money(r.value)}</div>
    <div class="name" title="${esc(r.name)}">${esc(r.name)}</div>
    <div class="meta">${today}${weight}</div>
  </div>`;
}

function group(title, g, hint, topic) {
  if (!g.rows.length) return '';
  const label = `${esc(title)} · ${pct(g.pct, { dp: 0 })}`;
  return `<section class="holdings-group">
    <div class="group-head">${topic ? `<span class="label-info"><span class="label">${label}</span>${infoBtn(topic, `${title} weights`)}</span>` : `<span class="label">${label}</span>`}<span class="hint">${esc(hint)}</span></div>
    ${g.rows.map(holdingRow).join('')}
  </section>`;
}

function waitingCard(r, more, ctx) {
  const conf = r.ruleBased ? r.ruleBand : confidence(r.inputs, ctx.data.settings.confidence_bands).band;
  return `<section class="card rec-card">
    <div class="row-between"><span class="label teal">Waiting for you</span><span class="small muted">${esc(expiryText(r.expiresAt))}</span></div>
    <h2 class="trade-title-lg">${esc(tradeTitle(r))}</h2>
    <p class="trade-meta">Limit ${money(r.limit)} · ${money(r.qty * r.limit)} · ${r.slice === 'core' ? 'Core' : 'Active'} · ${esc(r.strategy)}</p>
    <div class="row-between" style="justify-content:flex-start;gap:14px"><span class="muted small">Confidence</span>${band(conf)}</div>
    <div class="btn-row">
      <button class="btn primary" data-action="approve" data-id="${esc(r.id)}"${ctx.data.settings.kill_switch ? ' disabled' : ''}>Approve</button>
      <a class="btn" href="#/trades/${esc(r.id)}">Review</a>
    </div>
  </section>
  ${more.length ? `<a class="more-link" href="#/trades">+${more.length} more waiting: ${esc(tradeTitle(more[0]))}${icon('chevron', 20)}</a>` : ''}`;
}

function sideRecs(recs, ctx) {
  if (!recs.length) return '';
  return `<section class="card">
    <div class="row-between"><span class="label teal">Waiting for you</span><a href="#/trades" class="small">See all</a></div>
    ${recs.map((r) => {
      const conf = r.ruleBased ? r.ruleBand : confidence(r.inputs, ctx.data.settings.confidence_bands).band;
      return `<div class="card" style="background:var(--color-hull-2);border:0;gap:10px">
        <div class="row-between"><b class="trade-title">${esc(tradeTitle(r))}</b>${tag(r.slice === 'core' ? 'Core' : 'Active', r.slice)}</div>
        <p class="trade-meta">Limit ${money(r.limit)} · ${money(r.qty * r.limit)} · ${esc(r.strategy)}</p>
        ${band(conf)}
        <div class="btn-row"><button class="btn primary compact" data-action="approve" data-id="${esc(r.id)}"${ctx.data.settings.kill_switch ? ' disabled' : ''}>Approve</button><a class="btn compact" href="#/trades/${esc(r.id)}">Review</a></div>
      </div>`;
    }).join('')}
  </section>`;
}

function table(pv) {
  const rows = [...pv.core.rows, ...pv.active.rows, ...pv.other.rows];
  return `<section class="card flat"><div class="table-wrap"><table class="data">
    <thead><tr><th>Instrument</th><th>Slice</th><th>Account</th><th class="r">Value</th><th class="r">Today</th><th class="r">Weight</th><th class="r">Target / cap</th></tr></thead>
    <tbody>${rows.map((r) => `<tr>
      <td><span class="tk">${esc(r.symbol)}</span><span class="sub">${esc(r.name)}</span></td>
      <td>${sliceTag(r.slice)}</td>
      <td>${esc(r.accountLabel)}</td>
      <td class="r fig">${money(r.value)}</td>
      <td class="r fig ${signClass(r.todayPct, 1)}">${r.todayPct == null ? '—' : pct(r.todayPct, { sign: true })}</td>
      <td class="r fig">${pct(r.weight)}</td>
      <td class="r fig">${r.slice === 'core' ? (r.target == null ? '—' : pct(r.target, { dp: 0 })) : r.slice === 'active' ? pct(r.cap, { dp: 0 }) : '—'}</td>
    </tr>`).join('')}</tbody></table></div></section>
    <p class="small muted">Core weights are a share of the core. Active weights are a share of the whole portfolio.${pv.other.rows.length ? ' Holdings not on the allow-list are shown as Other until you add them in Settings.' : ''}</p>`;
}

export function noAccounts(ctx) {
  const d = ctx.data;
  const failing = d.sync.status === 'error' ? `<p class="loss small">Last sync failed: ${esc(d.sync.message || 'unknown error')}</p>` : '';
  return `<section class="card">${emptyState(
    ctx.mode === 'demo' ? 'The paper account hasn’t synced yet' : 'No Trading 212 account has synced yet',
    'tend reads your accounts with read-only Trading 212 API keys, stored as Supabase function secrets. Once the keys are in, Refresh pulls holdings and cash; after that it syncs every 15 minutes while the market is open.',
    `${failing}<button class="btn primary" data-action="refresh">${icon('refresh', 18)} Refresh now</button>`,
  )}</section>`;
}

export function renderPortfolio(ctx) {
  const d = ctx.data;
  if (!d.accounts.length) return noAccounts(ctx);
  const { pv, series, day, allTime, isa } = computePortfolio(d, ctx.now);
  const recs = ctx.mode === 'live' ? openRecs(d, ctx.now) : [];
  const shown = periodSlice(series, ctx.ui.period, londonDay(ctx.now));
  const dayLine = day ? `<span class="${signClass(day.change)}">${money(day.change, { sign: true })} today</span>` : '';
  const allLine = allTime == null ? '' : `<span class="muted">${pct(allTime, { sign: true })} all time</span>`;
  const acctLabel = d.accounts.map((a) => a.label).join(' + ');

  const mobile = `<div class="only-mobile content">
    <section>
      <p class="hero-label">Total value · ${esc(acctLabel)}</p>
      <p class="hero">${money(pv.total)}</p>
      <p class="hero-sub">${dayLine}${allLine}</p>
    </section>
    ${areaChart(periodSlice(series, '1Y', londonDay(ctx.now)), { height: 120, label: `Total value over the last 12 months, now ${money(pv.total)}` })}
    <section style="display:flex;flex-direction:column;gap:10px">${splitBar(pv)}<div class="row-between" style="align-items:flex-start">${splitLegend(pv)}${infoBtn('core-active', 'core and active')}</div></section>
    ${recs.length ? waitingCard(recs[0], recs.slice(1), ctx) : ''}
    ${isaCard(isa)}
    ${group('Core', pv.core, 'weight / target', 'weights')}
    ${group('Active', pv.active, 'of portfolio / cap', 'weights')}
    ${group('Other', pv.other, 'not on the allow-list')}
    <p class="sync-foot">${syncFoot(ctx)}</p>
  </div>`;

  const laptop = `<div class="only-laptop content">
    <div class="grid">
      <section class="card kpi"><span class="k-label">Total value</span><span class="k-value">${money(pv.total)}</span><span class="k-sub">${dayLine}${dayLine && allLine ? ' · ' : ''}${allLine.replace('class="muted"', `class="${signClass(allTime, 1)}"`)}</span></section>
      <section class="card kpi"><span class="k-label">Cash</span><span class="k-value">${money(pv.cash)}</span><span class="k-sub">${pv.reserved ? `+ ${money(pv.reserved)} reserved for orders` : `${pct(pv.cashPct, { dp: 0 })} of portfolio`}</span></section>
      <section class="card kpi">${labelInfo('Core / active split', 'core-active', 'k-label')}${splitBar(pv)}${splitLegend(pv, { stacked: true })}</section>
      ${isa ? `<section class="card kpi"><div class="row-between"><span class="k-label">ISA allowance ${esc(isa.taxYear)}</span><span class="small"><b class="fig">${money(isa.used, { dp: 0 })}</b> of ${money(isa.allowance, { dp: 0 })}</span></div>${progress(isa.used, isa.allowance)}<span class="k-sub">${money(Math.max(0, isa.allowance - isa.used), { dp: 0 })} left · resets 6 April</span></section>` : ''}
    </div>
    <div class="portfolio-main">
      <section class="card">
        <div class="row-between"><span class="label">Value · ${esc({ '1M': '1 month', '3M': '3 months', '1Y': '12 months', All: 'all time' }[ctx.ui.period])}</span>${chips('period', ['1M', '3M', '1Y', 'All'], ctx.ui.period, { label: 'Chart period' })}</div>
        ${areaChart(shown, { height: 260, label: `Total value, ${ctx.ui.period}, now ${money(pv.total)}` })}
        ${monthAxis(shown)}
      </section>
      ${sideRecs(recs, ctx)}
    </div>
    ${labelInfo('Holdings', 'weights')}
    ${table(pv)}
  </div>`;

  return `${ctx.staleStrip || ''}${mobile}${laptop}`;
}

export function syncFoot(ctx) {
  const s = ctx.data.sync;
  if (s.status === 'error') return `<span class="loss">Sync failed · <button class="link-btn" style="min-height:0;color:inherit;text-decoration:underline" data-action="refresh">Retry</button></span>`;
  return `Synced with Trading 212 · ${esc(ago(s.at, ctx.now))} <button class="link-btn" style="min-height:0" data-action="refresh" aria-label="Refresh">${icon('refresh', 16)}</button>`;
}
