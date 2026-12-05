import { esc, money, pct, num } from '../format.js';
import { switchEl, labelInfo } from '../ui.js';
import { icon } from '../icons.js';

// Every editable number: label, caption, unit, bounds. Values live in
// tend.settings; nothing here is a default.
export const NUMBER_SETTINGS = {
  max_single_order_gbp: { label: 'Max single order', caption: (s) => `Or ${s.max_single_order_pct}% of portfolio, whichever is lower`, unit: '£', min: 1, max: 100000, step: 1, fmt: (v) => money(v, { dp: 0 }) },
  max_single_order_pct: { label: 'Max single order, % of portfolio', unit: '%', min: 0.1, max: 100, step: 0.1, fmt: (v) => pct(v, { dp: v % 1 ? 1 : 0 }) },
  max_active_position_pct: { label: 'Max active position', caption: () => 'Of total portfolio', unit: '%', min: 0.1, max: 100, step: 0.1, fmt: (v) => pct(v, { dp: v % 1 ? 1 : 0 }) },
  live_orders_per_day: { label: 'Live orders per day', unit: '', min: 0, max: 100, step: 1, fmt: (v) => num(v) },
  active_trades_per_month: { label: 'Active trades per month', unit: '', min: 0, max: 100, step: 1, fmt: (v) => num(v) },
  stale_price_minutes: { label: 'Stale price threshold', unit: 'min', min: 1, max: 1440, step: 1, fmt: (v) => `${num(v)} min` },
  drift_threshold_pts: { label: 'Rebalance when drift exceeds', caption: () => 'Checked weekly', unit: 'pts', min: 0.5, max: 50, step: 0.5, fmt: (v) => `${num(v, 1)} pts` },
  recommendation_expiry_days: { label: 'Recommendations expire after', unit: 'days', min: 1, max: 30, step: 1, fmt: (v) => `${num(v)} trading days` },
};

// The core benchmark is a Yahoo Finance symbol (the research job fetches its
// prices from there): letters, digits and . - = ^, as VWRL.L or ^FTSE are
// written. Empty clears it. The job checks the symbol exists on its next run.
export function parseBenchmark(input) {
  const v = String(input ?? '').trim().toUpperCase();
  if (v === '') return { value: '' };
  if (!/^[A-Z0-9^][A-Z0-9.=^-]{0,19}$/.test(v)) return { error: 'Use the symbol as Yahoo Finance writes it: letters, digits and . - = ^ only, up to 20 characters.' };
  return { value: v };
}

const GUIDE_TOPICS = [
  ['weights', 'What a weight is'],
  ['core-active', 'Core and active'],
  ['rules', 'The four rules'],
  ['allow-list', 'The allow-list'],
  ['checklist', 'Before adding a fund'],
  ['benchmark', 'The benchmark'],
  ['results', 'Reading the test results'],
  ['practice', 'Live and Demo'],
  ['learn', 'Where to learn and get help'],
];

const NOTIFY = [
  ['new_live_rec', 'New live recommendation', 'Push notification'],
  ['demo_trade', 'Demo trade placed', 'Daily summary instead'],
  ['guardrail_block', 'Guardrail blocked an order', ''],
  ['monthly_review', 'Monthly review ready', ''],
];

function row({ action, key, label, caption, value, disabled = false }) {
  return `<button class="srow" data-action="${esc(action)}" data-key="${esc(key)}"${disabled ? ' disabled' : ''}>
    <span class="lbl"><b>${esc(label)}</b>${caption ? `<span>${esc(caption)}</span>` : ''}</span>
    <span class="val">${value}${disabled ? '' : icon('chevron', 18)}</span>
  </button>`;
}

function numRow(key, s) {
  const d = NUMBER_SETTINGS[key];
  const v = s[key];
  return row({ action: 'edit-number', key, label: d.label, caption: d.caption?.(s), value: v == null ? 'Not set' : esc(d.fmt(v)) });
}

export function renderSettings(ctx) {
  const s = ctx.data.settings;
  const core = ctx.data.instruments.filter((i) => i.slice === 'core');
  const coreSum = core.reduce((t, i) => t + (i.targetWeight || 0), 0);
  const n = ctx.data.instruments.length;
  const killed = !!s.kill_switch;

  return `
  <section class="card kill${killed ? ' on' : ''}">
    ${icon('power', 28)}
    <div class="txt"><b>${killed ? 'Automation paused' : 'Kill switch'}</b><span>${killed ? 'Every demo and live order is paused. Switch off to resume.' : 'Automation is running. Switch on to pause every demo and live order.'}</span></div>
    ${switchEl({ id: 'kill_switch', on: killed, label: 'Kill switch' })}
  </section>
  <div class="settings-cols">
    <section class="card">
      ${labelInfo('Portfolio split', 'core-active')}
      <div>${row({ action: 'edit-split', key: 'split', label: 'Core / active', caption: 'Contributions split the same way', value: s.split ? `${num(s.split.core)} / ${num(s.split.active)}` : 'Not set' })}</div>
    </section>
    <section class="card">
      ${labelInfo('Allow-list', 'allow-list')}
      <div>${row({ action: 'edit-allow', key: 'allow', label: 'Instruments', caption: 'Nothing else can ever be traded', value: n ? `${n} ETFs and trusts` : 'None yet' })}</div>
    </section>
    <section class="card">
      ${labelInfo('Core target weights', 'weights')}
      <div>
        ${core.length ? core.map((i) => row({ action: 'edit-weight', key: i.ticker, label: `${i.symbol} · ${i.name}`, value: i.targetWeight == null ? 'Not set' : esc(pct(i.targetWeight, { dp: i.targetWeight % 1 ? 1 : 0 })) })).join('')
          : '<p class="small muted" style="padding:12px 0">No core instruments yet. Add them to the allow-list as Core, then set their weights here.</p>'}
        ${core.length && Math.abs(coreSum - 100) > 0.01 ? `<p class="small loss" style="padding:8px 0">Core weights add up to ${esc(pct(coreSum, { dp: 1 }))}, not 100%.</p>` : ''}
        ${numRow('drift_threshold_pts', s)}
      </div>
    </section>
    <section class="card">
      ${labelInfo('Benchmark', 'benchmark')}
      <div>${row({ action: 'edit-benchmark', key: 'benchmark_symbol', label: 'Core benchmark', caption: 'What the core is compared with', value: s.benchmark_symbol ? esc(s.benchmark_symbol) : 'Not set' })}</div>
    </section>
    <section class="card">
      <span class="label">Notifications</span>
      <div>${NOTIFY.map(([k, label, cap]) => `<div class="srow" style="cursor:default"><span class="lbl"><b>${esc(label)}</b>${cap ? `<span>${esc(cap)}</span>` : ''}</span>${switchEl({ id: `notify:${k}`, on: !!s.notifications?.[k], label })}</div>`).join('')}
      <p class="caption muted" style="padding-top:8px">Push notifications are switched on with live approvals in Phase 3.</p></div>
    </section>
    <section class="card">
      ${labelInfo('Guardrails', 'practice')}
      <div>
        ${numRow('max_single_order_gbp', s)}
        ${numRow('max_single_order_pct', s)}
        ${numRow('max_active_position_pct', s)}
        ${numRow('live_orders_per_day', s)}
        ${numRow('active_trades_per_month', s)}
        ${numRow('stale_price_minutes', s)}
        ${numRow('recommendation_expiry_days', s)}
        ${row({ action: 'none', key: 'live_order_type', label: 'Live order type', caption: 'Market orders allowed in demo', value: 'Limit only', disabled: true })}
      </div>
    </section>
    <section class="card">
      <span class="label">Beginner's guide</span>
      <div>
        <button class="srow" data-action="help" data-topic="guide"><span class="lbl"><b>Read the whole guide</b><span>How tend works, in plain English. Not investment advice.</span></span><span class="val">${icon('book', 18)}${icon('chevron', 18)}</span></button>
        ${GUIDE_TOPICS.map(([t, label]) => `<button class="srow" data-action="help" data-topic="${t}"><span class="lbl"><b>${esc(label)}</b></span><span class="val">${icon('chevron', 18)}</span></button>`).join('')}
      </div>
    </section>
    <section class="card">
      <span class="label">Account</span>
      <div>
        <div class="srow" style="cursor:default"><span class="lbl"><b>${esc(ctx.user?.email || ctx.user?.name || '')}</b><span>${ctx.sample ? 'Sample data: nothing here is saved' : 'Signed in'}</span></span>
        ${ctx.sample ? '<a class="btn compact" href="./">Leave sample</a>' : `<button class="btn compact" data-action="sign-out">${icon('logout', 18)} Sign out</button>`}</div>
        <div class="srow" style="cursor:default"><span class="lbl"><b>Version</b><span>tend ${esc(ctx.version)}</span></span></div>
      </div>
    </section>
  </div>`;
}
