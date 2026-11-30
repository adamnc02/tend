// Formatting rules from the design handoff §9.
// Money: £48,210.36 (always 2dp, thousands separators). Percent: 1dp in tables,
// whole numbers in summaries. Points: "+2.7 pts". Always the real minus sign (−).

export const MINUS = '−';

const gbp = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });

function fixMinus(s) { return s.replace(/^-/, MINUS); }

// £1,234.56, or −£1,234.56. null/undefined/NaN → '—'.
export function money(n, { sign = false, dp = 2 } = {}) {
  if (n == null || !Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  const body = dp === 0 ? whole.format(Math.round(abs)) : gbp.format(abs);
  // −0.00 would read as a loss; anything that rounds to zero is plain zero.
  const isZero = Number(abs.toFixed(dp)) === 0;
  if (n < 0 && !isZero) return `${MINUS}£${body}`;
  return sign && !isZero ? `+£${body}` : `£${body}`;
}

// Percent of a ratio-free number: pct(61.63) → "61.6%". sign adds + on gains.
export function pct(n, { dp = 1, sign = false } = {}) {
  if (n == null || !Number.isFinite(n)) return '—';
  const r = Number(n.toFixed(dp));
  const s = Math.abs(r).toFixed(dp);
  if (r < 0) return `${MINUS}${s}%`;
  return sign && r > 0 ? `+${s}%` : `${s}%`;
}

export function pts(n, { dp = 1 } = {}) {
  if (n == null || !Number.isFinite(n)) return '—';
  const r = Number(n.toFixed(dp));
  const s = Math.abs(r).toFixed(dp);
  return r < 0 ? `${MINUS}${s} pts` : r > 0 ? `+${s} pts` : `${s} pts`;
}

// Colour follows the figure as shown: anything that rounds to zero at dp is neutral.
// dp matches the formatter beside it: 2 for money, 1 for pct and pts.
export function signClass(n, dp = 2) {
  if (n == null || !Number.isFinite(n)) return '';
  const r = Number(n.toFixed(dp));
  return r > 0 ? 'gain' : r < 0 ? 'loss' : '';
}

export function num(n, dp = 0) {
  if (n == null || !Number.isFinite(n)) return '—';
  return fixMinus(new Intl.NumberFormat('en-GB', { maximumFractionDigits: dp }).format(n));
}

// "2 min ago", "just now", "3 h ago", "2 days ago".
export function ago(iso, now = Date.now()) {
  if (!iso) return 'never';
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

const TZ = 'Europe/London';
export function dayMonth(iso) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: TZ }).format(new Date(iso));
}
export function time(iso) {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(iso));
}
export function longDay(iso) {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ }).format(new Date(iso));
}
export function monthShort(day) {
  // en-GB says "Sept"; the design uses three letters throughout.
  return new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(new Date(day + 'T00:00:00Z')).slice(0, 3);
}

// HTML escaping for every value that goes into a template string.
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
