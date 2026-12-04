// Shared components (design handoff §6). Each returns an HTML string; values
// pass through esc() so nothing from the database is ever parsed as markup.
import { esc, money, pct, monthShort } from './format.js';
import { BAND_LEVEL } from './model.js';
import { icon } from './icons.js';

export function band(name, { word = true } = {}) {
  const n = BAND_LEVEL[name] || 0;
  const segs = [1, 2, 3].map((i) => `<span class="seg${i <= n ? ' on' : ''}"></span>`).join('');
  return `<span class="band" role="img" aria-label="Confidence ${esc(name || 'none')}"><span class="segs">${segs}</span>${word ? `<span class="band-word">${esc(name)}</span>` : ''}</span>`;
}

export function dots(score) {
  return `<span class="dots" role="img" aria-label="Score ${score} of 2"><span class="dot${score >= 1 ? ' on' : ''}"></span><span class="dot${score >= 2 ? ' on' : ''}"></span></span>`;
}

// An info button: opens a topic of the beginner's guide (js/help.js).
export function infoBtn(topic, about) {
  return `<button type="button" class="info-btn" data-action="help" data-topic="${esc(topic)}" aria-label="About ${esc(about)}">${icon('info', 18)}</button>`;
}

// A section label with an info button beside it.
export function labelInfo(text, topic, cls = 'label') {
  return `<span class="label-info"><span class="${cls}">${esc(text)}</span>${infoBtn(topic, text)}</span>`;
}

export function tag(text, kind = '') {
  return `<span class="tag ${kind}">${esc(text)}</span>`;
}

export function sliceTag(slice) {
  if (slice === 'core') return tag('Core', 'core');
  if (slice === 'active') return tag('Active', 'active');
  return tag('Not on allow-list', 'other');
}

export function splitBar(v) {
  const seg = (cls, p) => (p > 0.05 ? `<span class="${cls}" style="flex:${p.toFixed(3)}"></span>` : '');
  return `<div class="split" role="img" aria-label="Core ${Math.round(v.core.pct)} percent, active ${Math.round(v.active.pct)} percent, cash ${Math.round(v.cashPct)} percent">
    ${seg('s-core', v.core.pct)}${seg('s-active', v.active.pct)}${seg('s-other', v.other.pct)}${seg('s-cash', v.cashPct)}
  </div>`;
}

export function splitLegend(v, { stacked = false } = {}) {
  const other = v.other.pct >= 0.5 ? `<span><b>Other ${pct(v.other.pct, { dp: 0 })}</b></span>` : '';
  return `<div class="split-legend${stacked ? ' stacked' : ''}">
    <span><b>Core ${pct(v.core.pct, { dp: 0 })}</b> · target ${pct(v.core.target, { dp: 0 })}</span>
    <span><b>Active ${pct(v.active.pct, { dp: 0 })}</b> · cap ${pct(v.active.cap, { dp: 0 })}</span>
    ${other}<span class="muted">Cash ${pct(v.cashPct, { dp: 0 })}</span>
  </div>`;
}

export function progress(value, max) {
  const p = max ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return `<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${value}"><span style="width:${p.toFixed(2)}%"></span></div>`;
}

export function isaCard(isa) {
  if (!isa) return '';
  const left = Math.max(0, isa.allowance - isa.used);
  return `<section class="card isa">
    <div class="row-between"><span class="isa-title">ISA allowance ${esc(isa.taxYear)}</span><span class="isa-figure"><b>${money(isa.used, { dp: 0 })}</b> of ${money(isa.allowance, { dp: 0 })}</span></div>
    ${progress(isa.used, isa.allowance)}
    <p class="caption muted">${money(left, { dp: 0 })} left · resets 6 April</p>
  </section>`;
}

export function switchEl({ id, on, label, disabled = false }) {
  return `<button type="button" class="switch" role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${esc(label)}" data-action="toggle" data-key="${esc(id)}"${disabled ? ' disabled' : ''}><span class="knob"></span></button>`;
}

export function chips(name, options, selected, { label } = {}) {
  return `<div class="chips" role="group" aria-label="${esc(label || name)}">${options.map((o) => {
    const val = typeof o === 'string' ? o : o.value;
    const text = typeof o === 'string' ? o : o.label;
    return `<button type="button" class="chip" aria-pressed="${val === selected}" data-action="chip" data-chip="${esc(name)}" data-value="${esc(val)}">${esc(text)}</button>`;
  }).join('')}</div>`;
}

// ---------------------------------------------------------------------------
// Charts: inline SVG, viewBox scaled to the card. role="img" with a summary;
// the same numbers are always also on the page as text.
// ---------------------------------------------------------------------------
function scale(seriesList, w, h, pad = 4) {
  const all = seriesList.flat().filter((v) => Number.isFinite(v));
  let lo = Math.min(...all), hi = Math.max(...all);
  if (!(hi > lo)) { hi = lo + 1; lo -= 1; }
  const n = Math.max(...seriesList.map((s) => s.length));
  const x = (i) => (n <= 1 ? w / 2 : (i / (n - 1)) * w);
  const y = (v) => pad + (1 - (v - lo) / (hi - lo)) * (h - pad * 2);
  return { x, y };
}

function path(values, x, y) {
  return values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
}

export function areaChart(series, { height = 160, label = 'Value over time' } = {}) {
  if (series.length < 2) return `<div class="chart-empty" style="height:${height}px">The chart fills in as tend records a value each day.</div>`;
  const W = 1000, H = height;
  const vals = series.map((p) => p.value);
  const { x, y } = scale([vals], W, H);
  const line = path(vals, x, y);
  const area = `${line}L${W},${H}L0,${H}Z`;
  return `<svg class="chart" role="img" aria-label="${esc(label)}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${height}px">
    <path d="${area}" class="area"/><path d="${line}" class="line active" vector-effect="non-scaling-stroke"/></svg>`;
}

export function multiLine(lines, { height = 300, label } = {}) {
  const W = 1000, H = height;
  const { x, y } = scale(lines.map((l) => l.values).concat([[0]]), W, H, 10);
  const zero = y(0).toFixed(1);
  return `<svg class="chart" role="img" aria-label="${esc(label)}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${height}px">
    <path d="M0,${zero}L${W},${zero}" class="zero" vector-effect="non-scaling-stroke"/>
    ${lines.map((l) => `<path d="${path(l.values, x, y)}" class="line ${l.cls}" vector-effect="non-scaling-stroke"/>`).join('')}
  </svg>`;
}

// Month labels under a daily series: one per month boundary, up to 12.
export function monthAxis(series) {
  if (series.length < 2) return '';
  const seen = new Set();
  const labels = [];
  for (const p of series) {
    const k = p.day.slice(0, 7);
    if (!seen.has(k)) { seen.add(k); labels.push(monthShort(p.day)); }
  }
  const step = Math.ceil(labels.length / 12);
  return `<div class="axis">${labels.filter((_, i) => i % step === 0).map((l) => `<span>${esc(l)}</span>`).join('')}</div>`;
}

export function emptyState(title, body = '', action = '') {
  return `<div class="empty"><p class="empty-title">${esc(title)}</p>${body ? `<p class="muted">${esc(body)}</p>` : ''}${action}</div>`;
}

export function skeleton(blocks = [120, 220, 60, 60, 60]) {
  return `<div class="skeleton" aria-busy="true" aria-label="Loading">${blocks.map((h) => `<div class="sk" style="height:${h}px"></div>`).join('')}</div>`;
}

export function warningStrip(text) {
  return `<div class="warning-strip" role="status">${icon('alert', 18)}<span>${esc(text)}</span></div>`;
}
