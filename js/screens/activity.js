import { esc, dayMonth, time, longDay } from '../format.js';
import { londonDay } from '../model.js';
import { chips, emptyState } from '../ui.js';
import { icon } from '../icons.js';

const ST = { recommended: 'st-recommended', approved: 'st-approved', filled: 'st-filled', auto: 'st-auto', rejected: 'st-rejected', changed: 'st-changed' };

export function filteredActivity(ctx) {
  const f = ctx.ui.filters;
  return (ctx.data.activity || [])
    .filter((a) => f.mode === 'all' || a.mode === f.mode)
    .filter((a) => f.slice === 'all' || a.slice === f.slice)
    .filter((a) => f.strategy === 'all' || a.strategy === f.strategy)
    .sort((a, b) => b.at.localeCompare(a.at));
}

function select(name, label, options, value) {
  return `<label class="chip" style="display:inline-flex;align-items:center;gap:6px;padding-right:8px">${esc(label)}:
    <select data-action="filter" data-filter="${esc(name)}" style="background:transparent;border:0;color:inherit;font:inherit;min-height:34px">
      ${options.map(([v, l]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(l)}</option>`).join('')}
    </select></label>`;
}

export function renderActivity(ctx) {
  const all = ctx.data.activity || [];
  const f = ctx.ui.filters;
  const strategies = [...new Set(all.map((a) => a.strategy).filter(Boolean))].sort();
  const rows = filteredActivity(ctx);
  const filters = `<div class="row-between" style="flex-wrap:wrap;align-items:center">
    <div class="chips" style="align-items:center">
      ${chips('actmode', [{ value: 'all', label: 'All' }, { value: 'live', label: 'Live' }, { value: 'demo', label: 'Demo' }], f.mode, { label: 'Mode' }).replace(/^<div class="chips"[^>]*>|<\/div>$/g, '')}
      <span class="chip-sep only-laptop"></span>
      ${select('slice', 'Slice', [['all', 'All'], ['core', 'Core'], ['active', 'Active']], f.slice)}
      ${select('strategy', 'Strategy', [['all', 'All'], ...strategies.map((s) => [s, s])], f.strategy)}
    </div>
    <button class="btn compact" data-action="export-csv" aria-label="Export CSV">${icon('download', 18)}<span class="only-laptop">Export CSV</span></button>
  </div>`;

  if (!all.length) {
    return `${filters}<section class="card">${emptyState('No activity yet.', 'Recommendations, decisions, orders, fills and settings changes will all appear here, newest first.')}</section>`;
  }
  if (!rows.length) {
    return `${filters}<section class="card">${emptyState('No activity matches these filters.', '', '<button class="btn" data-action="clear-filters">Clear filters</button>')}</section>`;
  }

  const modeWord = (m) => `<span class="mode-word ${esc(m)}">${esc(m === 'settings' ? 'Settings' : m)}</span>`;
  const sliceStrat = (a) => (a.mode === 'settings' ? 'Settings' : [a.slice === 'core' ? 'Core' : a.slice === 'active' ? 'Active' : null, a.strategy].filter(Boolean).join(' · '));

  const table = `<section class="card flat only-laptop"><div class="table-wrap"><table class="data">
    <thead><tr><th>When</th><th>Mode</th><th>Event</th><th>Detail</th><th>Slice · strategy</th><th>Confidence</th></tr></thead>
    <tbody>${rows.map((a) => `<tr>
      <td>${esc(dayMonth(a.at))} <span class="muted">${esc(time(a.at))}</span></td>
      <td>${modeWord(a.mode)}</td>
      <td><span class="status-word ${ST[a.status] || ''}">${esc(a.event)}</span></td>
      <td>${esc(a.detail)}</td>
      <td class="muted">${esc(sliceStrat(a))}</td>
      <td class="muted">${esc(a.band || '—')}</td>
    </tr>`).join('')}</tbody></table></div></section>`;

  const groups = new Map();
  for (const a of rows) {
    const k = londonDay(a.at);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(a);
  }
  const today = londonDay(ctx.now);
  const list = `<div class="only-mobile" style="display:flex;flex-direction:column;gap:18px">${[...groups].map(([day, items]) => `
    <section class="day-group"><p class="label day-label">${day === today ? 'Today' : esc(longDay(items[0].at))}</p>
      ${items.map((a) => `<div class="act">
        <div class="top"><span><span class="status-word ${ST[a.status] || ''}">${esc(a.event)}</span> · ${modeWord(a.mode)}</span><span>${esc(time(a.at))}</span></div>
        <div class="what">${esc(a.detail)}</div>
        <div class="small muted">${esc(sliceStrat(a))}${a.band ? ` · ${esc(a.band)}` : ''}</div>
      </div>`).join('')}
    </section>`).join('')}</div>`;

  return `${filters}${table}${list}`;
}

export function activityCsv(rows) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['when', 'mode', 'event', 'detail', 'slice', 'strategy', 'confidence'];
  return [head.join(','), ...rows.map((a) => [a.at, a.mode, a.event, a.detail, a.slice, a.strategy, a.band].map(q).join(','))].join('\r\n');
}
