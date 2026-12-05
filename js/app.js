// tend: shell, router, actions, sheets and the sign-in gate.
// Screens are pure functions of ctx (js/screens/*); every change re-renders.
import { createAdapter, isSample } from './data/index.js';
import { renderPortfolio, openRecs } from './screens/portfolio.js';
import { renderTrades, findRec } from './screens/trades.js';
import { renderActivity, filteredActivity, activityCsv } from './screens/activity.js';
import { renderResults } from './screens/results.js';
import { renderSettings, NUMBER_SETTINGS, parseBenchmark } from './screens/settings.js';
import { esc, money, pct, ago } from './format.js';
import { staleMinutes, tradeTitle } from './model.js';
import { icon, mark } from './icons.js';
import { skeleton, warningStrip, infoBtn } from './ui.js';
import { topicHtml, GUIDE_ORDER } from './help.js';

const VERSION = '0.2.0';
const MODE_KEY = 'tend:mode';
const sample = isSample();
const adapter = createAdapter();

const TABS = [
  { id: 'portfolio', label: 'Portfolio', icon: 'home', title: 'Portfolio' },
  { id: 'trades', label: 'Trades', icon: 'trades', title: 'Trades' },
  { id: 'activity', label: 'Activity', icon: 'list', title: 'Activity' },
  { id: 'results', label: 'Results', icon: 'chart', title: 'Results' },
  { id: 'settings', label: 'Settings', icon: 'settings', title: 'Settings' },
];

const state = {
  mode: readMode(),
  route: parseRoute(),
  user: null,
  data: null,
  loading: true,
  loadError: null,
  ui: { period: '1Y', resultsPeriod: '1Y', recId: null, filters: { mode: 'all', slice: 'all', strategy: 'all' } },
  busy: { refresh: false, approve: null },
  guard: {},
};

function readMode() {
  try { return localStorage.getItem(MODE_KEY) === 'demo' ? 'demo' : 'live'; } catch { return 'live'; }
}
function saveMode(m) { try { localStorage.setItem(MODE_KEY, m); } catch { /* storage blocked */ } }

function parseRoute() {
  const [, id = '', param = null] = (location.hash || '#/').split('/');
  const tab = TABS.find((t) => t.id === id) ? id : 'portfolio';
  return { tab, param: param ? decodeURIComponent(param) : null };
}

const $ = (sel) => document.querySelector(sel);

// ---------------------------------------------------------------- rendering
function ctx() {
  const now = new Date();
  const stale = state.data ? staleMinutes(state.data.sync.at, state.data.settings.stale_price_minutes ?? 30, now) : null;
  return {
    ...state, now, sample, version: VERSION,
    staleStrip: stale ? warningStrip(`Prices are ${stale} min old. No new recommendations until they refresh.`) : '',
  };
}

function pageSub(c) {
  const d = c.data;
  switch (c.route.tab) {
    case 'portfolio': return 'Trading 212 · ' + (c.mode === 'demo' ? 'Practice (paper) account' : 'Stocks & Shares ISA and Invest');
    case 'trades': {
      if (c.mode === 'demo') return 'Demo trades place themselves under the same guardrails. Nothing needs your approval.';
      const n = d ? openRecs(d, c.now).length : 0;
      return n ? `${n} recommendation${n === 1 ? '' : 's'} waiting for your approval` : 'Recommendations waiting for your approval';
    }
    case 'activity': return 'Every recommendation, decision, order and fill, newest first';
    case 'results': return 'Strategy research, core vs active vs benchmark, and calibration';
    case 'settings': return 'Every change is logged in Activity';
    default: return '';
  }
}

function modeSegment() {
  return `<div class="mode" role="group" aria-label="Account">
    <button data-action="mode" data-mode="live" aria-pressed="${state.mode === 'live'}">Live</button>
    <button data-action="mode" data-mode="demo" aria-pressed="${state.mode === 'demo'}">Demo</button>
  </div>`;
}

function render() {
  const c = ctx();
  document.body.classList.toggle('is-demo', state.mode === 'demo');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', state.mode === 'demo' ? '#352A14' : '#070B16');
  const tab = TABS.find((t) => t.id === state.route.tab);
  document.title = `${tab.title} · tend`;
  const count = c.data ? openRecs(c.data, c.now).length : 0;
  const killed = !!c.data?.settings?.kill_switch;
  const badge = count ? `<span class="badge" aria-label="${count} waiting">${count}</span>` : '';
  const nav = (cls) => TABS.map((t) => `<a href="#/${t.id === 'portfolio' ? '' : t.id}" ${t.id === state.route.tab ? 'aria-current="page"' : ''} class="${cls}">${icon(t.icon, 22)}<span>${t.label}</span>${t.id === 'trades' ? badge : ''}</a>`).join('');

  let body;
  if (state.loading && !state.data) body = skeleton();
  else if (state.loadError) body = `<section class="card"><div class="empty"><p class="empty-title">Couldn’t load your data</p><p class="muted">${esc(state.loadError)}</p><button class="btn" data-action="reload">Try again</button></div></section>`;
  else body = ({ portfolio: renderPortfolio, trades: renderTrades, activity: renderActivity, results: renderResults, settings: renderSettings })[state.route.tab](c);

  const showSync = c.data && state.route.tab === 'portfolio' && c.data.accounts.length;
  const syncHead = showSync ? `<span class="sync-text${c.data.sync.status === 'error' ? ' failed' : ''}">${c.data.sync.status === 'error' ? 'Sync failed · <button data-action="refresh">Retry</button>' : `Synced ${esc(syncAgo(c))}`}</span>
    <button class="btn compact" data-action="refresh"${state.busy.refresh ? ' disabled' : ''}>${state.busy.refresh ? '<span class="spinner" aria-hidden="true"></span>' : icon('refresh', 18)} Refresh</button>` : '';

  $('#app').innerHTML = `
  ${state.mode === 'demo' ? `<div class="demo-band" role="note">Demo · paper account · no real money ${infoBtn('practice', 'the practice account')}</div>` : ''}
  <div class="app">
    <aside class="sidebar">
      <a class="brand" href="#/">${mark(30)}<span class="wordmark">tend</span></a>
      <nav aria-label="Main">${nav('')}</nav>
      <div class="automation${killed ? ' paused' : ''}"><span class="status">${killed ? 'Automation paused' : 'Automation running'}</span><a href="#/settings">Kill switch in Settings</a>${sample ? '<span class="caption muted">Sample data</span>' : ''}</div>
    </aside>
    <main class="main" id="main">
      <div class="content">
        <header class="topbar"><a class="brand" href="#/">${mark(26)}<span class="wordmark">tend</span></a>${modeSegment()}</header>
        <header class="page-head">
          <div><h1 class="page-title">${esc(tab.title)}</h1><p class="page-sub">${esc(pageSub(c))}</p></div>
          <div class="head-actions">${syncHead}${modeSegment()}</div>
        </header>
        <h1 class="page-title only-mobile" ${state.route.tab === 'portfolio' ? 'hidden' : ''}>${esc(tab.title)}</h1>
        ${body}
      </div>
    </main>
    <nav class="tabbar" aria-label="Main">${nav('')}</nav>
  </div>
  <div id="live-region" class="visually-hidden" aria-live="polite"></div>`;
}

function syncAgo(c) {
  return ago(c.data.sync.at, c.now);
}

// ---------------------------------------------------------------- data
async function load({ quiet = false } = {}) {
  if (!quiet) { state.loading = true; render(); }
  try {
    state.data = await adapter.load(state.mode);
    state.loadError = null;
  } catch (e) {
    console.error('[load]', e);
    state.loadError = e.message || String(e);
  } finally {
    state.loading = false;
    render();
  }
}

async function refresh() {
  if (state.busy.refresh) return;
  state.busy.refresh = true; render();
  try {
    const r = await adapter.refresh(state.mode);
    if (r?.skipped) toast('A sync ran moments ago. Showing the latest.');
    else if (r && !r.ok) toast(r.message ? `Sync failed: ${r.message}` : 'Sync failed');
    else if (r?.message) toast(r.message);
    await load({ quiet: true });
  } catch (e) {
    toast(`Sync failed: ${e.message}`);
  } finally {
    state.busy.refresh = false; render();
  }
}

// ---------------------------------------------------------------- toast & live region
let toastTimer;
function toast(text) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = text; t.setAttribute('role', 'status');
  document.body.appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 3200);
  const lr = $('#live-region'); if (lr) lr.textContent = text;
}

// ---------------------------------------------------------------- sheets
// Rendered into document.body (never inside a scrolling container).
let sheetCleanup = null;
function openSheet(html, onAction) {
  closeSheet();
  const back = document.createElement('div');
  back.className = 'sheet-backdrop';
  back.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(back);
  const prevFocus = document.activeElement;
  const onClick = (e) => {
    if (e.target === back) return closeSheet();
    const b = e.target.closest('[data-sheet]');
    if (b) onAction(b.dataset.sheet, b, back);
  };
  const onKey = (e) => { if (e.key === 'Escape') closeSheet(); };
  const onInput = (e) => onAction('input', e.target, back);
  back.addEventListener('click', onClick);
  back.addEventListener('input', onInput);
  document.addEventListener('keydown', onKey);
  sheetCleanup = () => { document.removeEventListener('keydown', onKey); back.remove(); prevFocus?.focus?.(); };
  (back.querySelector('input, textarea, select, button.primary') || back.querySelector('button'))?.focus();
  return back;
}
function closeSheet() { sheetCleanup?.(); sheetCleanup = null; }

// The beginner's guide: one topic, or (topic 'guide') all of them.
function helpSheet(topic) {
  const s = state.data?.settings || {};
  const full = topic === 'guide';
  const body = full
    ? `<h2>Beginner's guide</h2><div class="help">${GUIDE_ORDER.map((t) => topicHtml(t, s)).join('')}</div>`
    : `<div class="help">${topicHtml(topic, s)}</div><p class="help-note">An explanation of how tend works, not investment advice.</p>`;
  const back = openSheet(`${body}
    <div class="sheet-actions"${full ? ' style="grid-template-columns:1fr"' : ''}>${full ? '' : '<button class="btn" data-sheet="full">Read the whole guide</button>'}<button class="btn primary" data-sheet="cancel">Done</button></div>`,
  (a) => {
    if (a === 'cancel') closeSheet();
    if (a === 'full') helpSheet('guide');
  });
  back.querySelector('.sheet').scrollTop = 0;
}

// Approve: confirm, then the order (Phase 3 places it via the order service).
function approveFlow(id) {
  const r = findRec(ctx(), id);
  if (!r) return;
  openSheet(`<h2>Approve this order?</h2>
    <p>Place a limit order to ${r.side} ${r.qty} ${esc(r.symbol)} at ${money(r.limit)} (${money(r.qty * r.limit)})?</p>
    <div class="sheet-actions"><button class="btn" data-sheet="cancel">Cancel</button><button class="btn primary" data-sheet="confirm">Confirm</button></div>`,
  (a) => { if (a === 'cancel') closeSheet(); if (a === 'confirm') { closeSheet(); placeOrder(r, r.qty, r.limit); } });
}

async function placeOrder(r, qty, limit) {
  state.busy.approve = r.id; delete state.guard[r.id];
  if (state.route.tab !== 'trades') location.hash = `#/trades/${r.id}`;
  render();
  try {
    await adapter.approve(r.id, { qty, limit });
    toast('Order placed');
    await load({ quiet: true });
  } catch (e) {
    if (e.guardrail) state.guard[r.id] = e.message; else toast(e.message);
  } finally {
    state.busy.approve = null; render();
  }
}

function editDownFlow(id) {
  const r = findRec(ctx(), id);
  if (!r) return;
  let qty = r.qty, limit = r.limit;
  const body = () => `<h2>Edit down · ${esc(tradeTitle(r))}</h2>
    <p class="small muted">Edits can only reduce a trade. The most you can set is what was recommended.</p>
    <div class="field"><label for="ed-qty">Quantity (max ${r.qty})</label>
      <div class="stepper"><button data-sheet="qty-" aria-label="Fewer"${qty <= 1 ? ' disabled' : ''}>${icon('minus', 18)}</button><input id="ed-qty" inputmode="numeric" value="${qty}" data-field="qty"><button data-sheet="qty+" aria-label="More"${qty >= r.qty ? ' disabled' : ''}>${icon('plus', 18)}</button></div></div>
    <div class="field"><label for="ed-limit">Limit price (max ${money(r.limit)})</label>
      <div class="stepper"><button data-sheet="lim-" aria-label="Lower">${icon('minus', 18)}</button><input id="ed-limit" inputmode="decimal" value="${limit.toFixed(2)}" data-field="limit"><button data-sheet="lim+" aria-label="Higher"${limit >= r.limit ? ' disabled' : ''}>${icon('plus', 18)}</button></div></div>
    <p>Total <b class="fig" id="ed-total">${money(qty * limit)}</b></p>
    <div class="sheet-actions"><button class="btn" data-sheet="cancel">Cancel</button><button class="btn primary" data-sheet="save">Approve ${money(qty * limit)}</button></div>`;
  const redraw = (back) => { back.querySelector('.sheet').innerHTML = body(); };
  openSheet(body(), (a, el, back) => {
    if (a === 'cancel') return closeSheet();
    if (a === 'qty-') { qty = Math.max(1, qty - 1); redraw(back); }
    if (a === 'qty+') { qty = Math.min(r.qty, qty + 1); redraw(back); }
    if (a === 'lim-') { limit = Math.max(0.01, Math.round((limit - 0.01) * 100) / 100); redraw(back); }
    if (a === 'lim+') { limit = Math.min(r.limit, Math.round((limit + 0.01) * 100) / 100); redraw(back); }
    if (a === 'input') {
      const v = Number(el.value);
      if (el.dataset.field === 'qty' && Number.isFinite(v)) qty = Math.max(1, Math.min(r.qty, Math.floor(v)));
      if (el.dataset.field === 'limit' && Number.isFinite(v) && v > 0) limit = Math.min(r.limit, Math.round(v * 100) / 100);
      back.querySelector('#ed-total').textContent = money(qty * limit);
      back.querySelector('[data-sheet="save"]').textContent = `Approve ${money(qty * limit)}`;
    }
    if (a === 'save') { closeSheet(); placeOrder(r, qty, limit); }
  });
}

function rejectFlow(id) {
  const r = findRec(ctx(), id);
  if (!r) return;
  openSheet(`<h2>Reject · ${esc(tradeTitle(r))}</h2>
    <div class="field"><label for="rej-reason">Reason (optional)</label><textarea id="rej-reason" maxlength="300"></textarea></div>
    <div class="sheet-actions"><button class="btn" data-sheet="cancel">Cancel</button><button class="btn reject" data-sheet="reject">Reject</button></div>`,
  async (a, el, back) => {
    if (a === 'cancel') return closeSheet();
    if (a === 'reject') {
      const reason = back.querySelector('#rej-reason').value.trim();
      closeSheet();
      try { await adapter.reject(r.id, reason); toast('Rejected'); await load({ quiet: true }); } catch (e) { toast(e.message); }
    }
  });
}

// ---------------------------------------------------------------- settings edits
async function saveSetting(key, value, label) {
  try {
    await adapter.saveSetting(key, value, label);
    toast('Saved · logged in Activity');
    await load({ quiet: true });
  } catch (e) { toast(`Not saved: ${e.message}`); }
}

function editNumber(key) {
  const d = NUMBER_SETTINGS[key];
  const s = state.data.settings;
  openSheet(`<h2>${esc(d.label)}</h2>
    <div class="field"><label for="num-v">${esc(d.unit ? `Value (${d.unit})` : 'Value')}</label>
      <input id="num-v" type="number" inputmode="decimal" min="${d.min}" max="${d.max}" step="${d.step}" value="${esc(s[key] ?? '')}"></div>
    <p class="small muted" id="num-err"></p>
    <div class="sheet-actions"><button class="btn" data-sheet="cancel">Cancel</button><button class="btn primary" data-sheet="save">Save</button></div>`,
  (a, el, back) => {
    if (a === 'cancel') return closeSheet();
    if (a === 'save') {
      const v = Number(back.querySelector('#num-v').value);
      if (!Number.isFinite(v) || v < d.min || v > d.max) { back.querySelector('#num-err').textContent = `Enter a number from ${d.min} to ${d.max}.`; return; }
      closeSheet();
      if (v !== s[key]) saveSetting(key, v, `${d.label} ${s[key] == null ? 'set to' : `${d.fmt(s[key])} →`} ${d.fmt(v)}`);
    }
  });
}

function editSplit() {
  const s = state.data.settings;
  openSheet(`<h2>Core / active split</h2>
    <p class="small muted">Contributions are split the same way. The active share is a cap: buys are blocked above it.</p>
    <div class="field"><label for="split-core">Core (%)</label><input id="split-core" type="number" min="50" max="100" step="1" value="${esc(s.split?.core ?? '')}"></div>
    <p>Active: <b class="fig" id="split-active">${esc(s.split ? 100 - s.split.core : '—')}%</b></p>
    <p class="small loss" id="split-err"></p>
    <div class="sheet-actions"><button class="btn" data-sheet="cancel">Cancel</button><button class="btn primary" data-sheet="save">Save</button></div>`,
  (a, el, back) => {
    if (a === 'cancel') return closeSheet();
    const v = Number(back.querySelector('#split-core').value);
    if (a === 'input') back.querySelector('#split-active').textContent = Number.isFinite(v) ? `${100 - v}%` : '—';
    if (a === 'save') {
      if (!Number.isInteger(v) || v < 50 || v > 100) { back.querySelector('#split-err').textContent = 'Core must be a whole number from 50 to 100.'; return; }
      closeSheet();
      if (v !== s.split?.core) saveSetting('split', { core: v, active: 100 - v }, `Core / active split ${s.split ? `${s.split.core}/${s.split.active} → ` : 'set to '}${v}/${100 - v}`);
    }
  });
}

function editBenchmark() {
  const cur = state.data.settings.benchmark_symbol || '';
  openSheet(`<h2>Core benchmark</h2>
    <p class="small muted">The price series the core is compared with. Enter its symbol as Yahoo Finance shows it: a London listing ends in .L, an index starts with ^. It doesn't have to be on the allow-list.</p>
    <div class="field"><label for="bm-v">Yahoo Finance symbol</label>
      <input id="bm-v" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" value="${esc(cur)}"></div>
    <p class="small muted">The next research run fetches its prices; if the symbol is wrong, Results says so. Changing it later starts a new version of the core rule. Leave it empty to clear it: nothing is scored without one.</p>
    <p class="small loss" id="bm-err"></p>
    <div class="sheet-actions"><button class="btn" data-sheet="cancel">Cancel</button><button class="btn primary" data-sheet="save">Save</button></div>`,
  (a, el, back) => {
    if (a === 'cancel') return closeSheet();
    if (a === 'save') {
      const r = parseBenchmark(back.querySelector('#bm-v').value);
      if (r.error) { back.querySelector('#bm-err').textContent = r.error; return; }
      closeSheet();
      if (r.value === cur) return;
      saveSetting('benchmark_symbol', r.value, !r.value ? `Core benchmark cleared (was ${cur})` : cur ? `Core benchmark ${cur} → ${r.value}` : `Core benchmark set to ${r.value}`);
    }
  });
}

function editWeight(ticker) {
  const i = state.data.instruments.find((x) => x.ticker === ticker);
  if (!i) return;
  openSheet(`<h2>${esc(i.symbol)} target weight</h2>
    <p class="small muted">${esc(i.name)}. The share of the core this holding should be. Core weights should add up to 100%.</p>
    <div class="field"><label for="w-v">Target (% of core)</label><input id="w-v" type="number" min="0" max="100" step="0.5" value="${esc(i.targetWeight ?? '')}"></div>
    <p class="small loss" id="w-err"></p>
    <div class="sheet-actions"><button class="btn" data-sheet="cancel">Cancel</button><button class="btn primary" data-sheet="save">Save</button></div>`,
  async (a, el, back) => {
    if (a === 'cancel') return closeSheet();
    if (a === 'save') {
      const v = Number(back.querySelector('#w-v').value);
      if (!Number.isFinite(v) || v < 0 || v > 100) { back.querySelector('#w-err').textContent = 'Enter a percentage from 0 to 100.'; return; }
      closeSheet();
      if (v === i.targetWeight) return;
      try {
        await adapter.saveInstrument({ ticker: i.ticker, slice: 'core', targetWeight: v }, `${i.symbol} target weight ${i.targetWeight == null ? 'set to' : `${pct(i.targetWeight, { dp: 1 })} →`} ${pct(v, { dp: 1 })}`);
        toast('Saved · logged in Activity'); await load({ quiet: true });
      } catch (e) { toast(`Not saved: ${e.message}`); }
    }
  });
}

function editAllowList() {
  const list = () => state.data.instruments.slice().sort((a, b) => a.slice.localeCompare(b.slice) || a.symbol.localeCompare(b.symbol));
  const body = (results = []) => `<h2>Allow-list</h2>
    <p class="small muted">Only these instruments can ever be traded. Each is Core (with a target weight) or Active.</p>
    <details class="help-more"><summary>What the allow-list does</summary><div class="help">${topicHtml('allow-list', state.data.settings).replace(/<h3>.*?<\/h3>/, '')}</div></details>
    <details class="help-more"><summary>Before adding a fund: what to check</summary><div class="help">${topicHtml('checklist', state.data.settings).replace(/<h3>.*?<\/h3>/, '')}</div></details>
    <div>${list().map((i) => `<div class="allow-row">
      <span><b>${esc(i.symbol)}</b><span class="small muted" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(i.name)}</span></span>
      <select data-sheet="slice" data-ticker="${esc(i.ticker)}" aria-label="${esc(i.symbol)} slice"><option value="core"${i.slice === 'core' ? ' selected' : ''}>Core</option><option value="active"${i.slice === 'active' ? ' selected' : ''}>Active</option></select>
      <span class="small muted">${i.slice === 'core' ? esc(i.targetWeight == null ? 'no target' : pct(i.targetWeight, { dp: 1 })) : ''}</span>
      <button class="icon-btn" data-sheet="remove" data-ticker="${esc(i.ticker)}" aria-label="Remove ${esc(i.symbol)}">${icon('close', 18)}</button>
    </div>`).join('') || '<p class="small muted">Nothing on the allow-list yet.</p>'}</div>
    <div class="field"><label for="al-q">Add an ETF or investment trust</label><input id="al-q" data-field="search" placeholder="Ticker or name" autocomplete="off"></div>
    <div id="al-results">${results.map((r) => `<div class="allow-row" style="grid-template-columns:minmax(0,1fr) auto auto"><span><b>${esc(r.symbol)}</b><span class="small muted" style="display:block">${esc(r.name)}</span></span>
      <button class="btn compact" data-sheet="add" data-ticker="${esc(r.ticker)}" data-symbol="${esc(r.symbol)}" data-name="${esc(r.name)}" data-slice="core">+ Core</button>
      <button class="btn compact" data-sheet="add" data-ticker="${esc(r.ticker)}" data-symbol="${esc(r.symbol)}" data-name="${esc(r.name)}" data-slice="active">+ Active</button></div>`).join('')}</div>
    <div class="sheet-actions" style="grid-template-columns:1fr"><button class="btn" data-sheet="cancel">Done</button></div>`;
  let searchTimer;
  const back = openSheet(body(), async (a, el, b) => {
    if (a === 'cancel') return closeSheet();
    if (a === 'input' && el.dataset.field === 'search') {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(async () => {
        const res = await adapter.searchInstruments(el.value).catch(() => []);
        const have = new Set(state.data.instruments.map((i) => i.ticker));
        const tmp = document.createElement('div'); tmp.innerHTML = body(res.filter((r) => !have.has(r.ticker)));
        b.querySelector('#al-results').innerHTML = tmp.querySelector('#al-results').innerHTML;
      }, 250);
      return;
    }
    try {
      if (a === 'add') {
        const { ticker, symbol, name, slice } = el.dataset;
        await adapter.saveInstrument({ ticker, symbol, name, slice, targetWeight: null }, `Added ${symbol} to the allow-list (${slice === 'core' ? 'Core' : 'Active'})`);
      } else if (a === 'remove') {
        const i = state.data.instruments.find((x) => x.ticker === el.dataset.ticker);
        await adapter.removeInstrument(i.ticker, `Removed ${i.symbol} from the allow-list`);
      } else return;
      await load({ quiet: true });
      b.querySelector('.sheet').innerHTML = body();
    } catch (e) { toast(`Not saved: ${e.message}`); }
  });
  back.addEventListener('change', async (e) => {
    const el = e.target;
    if (el.dataset.sheet !== 'slice') return;
    const i = state.data.instruments.find((x) => x.ticker === el.dataset.ticker);
    try {
      await adapter.saveInstrument({ ticker: i.ticker, slice: el.value, targetWeight: el.value === 'core' ? i.targetWeight : null }, `${i.symbol} moved to ${el.value === 'core' ? 'Core' : 'Active'}`);
      await load({ quiet: true });
      back.querySelector('.sheet').innerHTML = body();
    } catch (err) { toast(`Not saved: ${err.message}`); }
  });
}

async function toggle(key) {
  const s = state.data.settings;
  if (key === 'kill_switch') {
    const on = !s.kill_switch;
    return saveSetting('kill_switch', on, on ? 'Kill switch on: automation paused' : 'Kill switch off: automation resumed');
  }
  if (key.startsWith('notify:')) {
    const k = key.slice(7);
    const next = { ...(s.notifications || {}), [k]: !s.notifications?.[k] };
    const names = { new_live_rec: 'New live recommendation', demo_trade: 'Demo trade placed', guardrail_block: 'Guardrail blocked an order', monthly_review: 'Monthly review ready' };
    return saveSetting('notifications', next, `Notification “${names[k]}” ${next[k] ? 'on' : 'off'}`);
  }
}

function exportCsv() {
  const rows = filteredActivity(ctx());
  const blob = new Blob([activityCsv(rows)], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `tend-activity-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------------------------------------------------------------- events
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.closest('.sheet-backdrop')) return;
  const { action } = el.dataset;
  switch (action) {
    case 'mode':
      if (el.dataset.mode !== state.mode) { state.mode = el.dataset.mode; saveMode(state.mode); state.data = null; load(); }
      break;
    case 'refresh': refresh(); break;
    case 'reload': load(); break;
    case 'chip':
      if (el.dataset.chip === 'period') state.ui.period = el.dataset.value;
      if (el.dataset.chip === 'rperiod') state.ui.resultsPeriod = el.dataset.value;
      if (el.dataset.chip === 'actmode') state.ui.filters.mode = el.dataset.value;
      render(); break;
    case 'clear-filters': state.ui.filters = { mode: 'all', slice: 'all', strategy: 'all' }; render(); break;
    case 'all-demo-activity': e.preventDefault(); state.ui.filters = { mode: 'demo', slice: 'all', strategy: 'all' }; location.hash = '#/activity'; break;
    case 'evidence': e.preventDefault(); toast('Backtest evidence arrives with the research engine (Phase 2).'); break;
    case 'backtest': e.preventDefault(); toast(`Backtest run ${el.dataset.run} opens here once the research engine exists (Phase 2).`); break;
    case 'select-rec':
      state.ui.recId = el.dataset.id;
      if (matchMedia('(max-width: 999.98px)').matches) { location.hash = `#/trades/${el.dataset.id}`; requestAnimationFrame(() => $('#rec-detail')?.scrollIntoView({ behavior: 'smooth' })); }
      else { location.hash = `#/trades/${el.dataset.id}`; }
      break;
    case 'help': helpSheet(el.dataset.topic); break;
    case 'approve': approveFlow(el.dataset.id); break;
    case 'edit-down': editDownFlow(el.dataset.id); break;
    case 'reject': rejectFlow(el.dataset.id); break;
    case 'edit-number': editNumber(el.dataset.key); break;
    case 'edit-split': editSplit(); break;
    case 'edit-weight': editWeight(el.dataset.key); break;
    case 'edit-benchmark': editBenchmark(); break;
    case 'edit-allow': editAllowList(); break;
    case 'toggle': toggle(el.dataset.key); break;
    case 'export-csv': exportCsv(); break;
    case 'sign-out': adapter.signOut().then(() => location.reload()); break;
    case 'sign-in': adapter.signIn().catch((err) => toast(err.message)); break;
    default: break;
  }
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset?.action === 'filter') { state.ui.filters[el.dataset.filter] = el.value; render(); }
});

window.addEventListener('hashchange', () => {
  state.route = parseRoute();
  if (state.route.tab === 'trades' && state.route.param) state.ui.recId = state.route.param;
  render();
  window.scrollTo(0, 0);
});

// Re-read when the app comes back to the front, so the figures are current.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.data && !state.loading) load({ quiet: true });
});
// Keep "2 min ago" and expiry countdowns honest.
setInterval(() => { if (state.data && !document.querySelector('.sheet-backdrop')) render(); }, 60000);

// ---------------------------------------------------------------- gate & boot
function gate(html) {
  $('#app').innerHTML = `<div class="gate"><section class="card">${mark(56)}<h1 class="wordmark" style="font-size:40px">tend</h1><p class="tagline">Grow the core. Test the edges.</p>${html}</section></div>`;
}

async function boot() {
  const res = await adapter.start();
  state.user = res.user || null;
  switch (res.state) {
    case 'ready': break;
    case 'signed-out':
      return gate(`<button class="btn primary block" data-action="sign-in">Sign in with Google</button>
        ${res.authNote ? `<p class="note">${esc(res.authNote)}</p>` : ''}
        <a class="small" href="?sample">Look around with sample data</a>`);
    case 'offline':
      return gate('<p class="muted">You’re offline. tend needs a connection to read your accounts.</p><button class="btn" data-action="reload-page">Try again</button>');
    case 'not-owner':
      return gate(`<p class="muted">Signed in as ${esc(res.user?.email || '')}, which isn’t tend’s owner.</p>
        <p class="note">The owner is set once in the database: <code>insert into tend.app_owner (user_id) select id from auth.users where email = '…';</code></p>
        <button class="btn" data-action="sign-out">Sign out</button>`);
    case 'not-exposed':
      return gate('<p class="muted">The <b>tend</b> schema isn’t in Supabase’s Exposed schemas yet.</p><p class="note">Settings → API → Exposed schemas: add <code>tend</code>, save, then reload.</p>');
    case 'not-setup':
      return gate(`<p class="muted">The tend database isn’t set up yet.</p><p class="note">${esc(res.message || '')}</p>`);
    default:
      return gate(`<p class="muted">Something went wrong starting tend.</p><p class="note">${esc(res.message || '')}</p>`);
  }
  render();
  load();
}

document.addEventListener('click', (e) => { if (e.target.closest('[data-action="reload-page"]')) location.reload(); });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('[sw]', e.message));
}

boot();

