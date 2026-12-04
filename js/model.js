// Pure portfolio maths. No DOM, no network: tests/model.test.mjs runs it in Node.
// Every figure the app shows is computed here or by the database, never written by hand.

const TZ = 'Europe/London';

// 'YYYY-MM-DD' of an instant, in London.
export function londonDay(d = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(d));
  const g = (t) => p.find((x) => x.type === t).value;
  return `${g('year')}-${g('month')}-${g('day')}`;
}

function londonClock(d) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(d));
  const g = (t) => p.find((x) => x.type === t).value;
  return { weekday: g('weekday'), minutes: Number(g('hour')) * 60 + Number(g('minute')) };
}

// The London Stock Exchange's continuous session: weekdays 08:00–16:30 London.
// Bank holidays are not modelled; the sync's exchange calendar is the authority.
export function lseOpen(now = new Date()) {
  const { weekday, minutes } = londonClock(now);
  if (weekday === 'Sat' || weekday === 'Sun') return false;
  return minutes >= 8 * 60 && minutes < 16 * 60 + 30;
}

// The UK tax year containing `day` ('YYYY-MM-DD'): 6 April to 5 April.
export function taxYear(day) {
  const [y, m, d] = day.split('-').map(Number);
  const startYear = m > 4 || (m === 4 && d >= 6) ? y : y - 1;
  return {
    label: `${startYear}/${String((startYear + 1) % 100).padStart(2, '0')}`,
    start: `${startYear}-04-06`,
    end: `${startYear + 1}-04-05`,
  };
}

// ISA subscriptions used this tax year. Deposits count; withdrawals are taken
// off because Trading 212's Stocks & Shares ISA is flexible (money taken out can
// go back in the same tax year without using more allowance). This is checked
// against the Trading 212 app during the Phase 1 gate.
export function isaUsed(movements, today) {
  const ty = taxYear(today);
  let used = 0;
  for (const m of movements) {
    const day = londonDay(m.at);
    if (day < ty.start || day > ty.end) continue;
    if (m.type === 'DEPOSIT') used += m.amount;
    else if (m.type === 'WITHDRAW') used -= Math.abs(m.amount);
  }
  return Math.max(0, round2(used));
}

// Net money put in, all time: deposits minus withdrawals.
export function netContributions(movements) {
  let n = 0;
  for (const m of movements) {
    if (m.type === 'DEPOSIT') n += m.amount;
    else if (m.type === 'WITHDRAW') n -= Math.abs(m.amount);
  }
  return round2(n);
}

export function round2(n) { return Math.round(n * 100) / 100; }

// Daily total value across accounts. An account with no row on a day carries
// its last known value forward, so a day one account missed doesn't dip.
export function historySeries(dailyValues) {
  const days = [...new Set(dailyValues.map((r) => r.day))].sort();
  const byAcc = new Map();
  for (const r of dailyValues) {
    if (!byAcc.has(r.accountId)) byAcc.set(r.accountId, new Map());
    byAcc.get(r.accountId).set(r.day, r.totalValue);
  }
  const last = new Map();
  return days.map((day) => {
    let v = 0;
    for (const [acc, m] of byAcc) {
      if (m.has(day)) last.set(acc, m.get(day));
      if (last.has(acc)) v += last.get(acc);
    }
    return { day, value: round2(v) };
  });
}

// Today's change: the current total against the last close before today, less
// any money deposited or withdrawn today (a deposit is not a gain).
export function todayChange(totalNow, series, movements, today) {
  const before = series.filter((p) => p.day < today);
  if (!before.length) return null;
  const prev = before[before.length - 1].value;
  const flow = movements.filter((m) => londonDay(m.at) === today)
    .reduce((s, m) => s + (m.type === 'DEPOSIT' ? m.amount : m.type === 'WITHDRAW' ? -Math.abs(m.amount) : 0), 0);
  const change = round2(totalNow - prev - flow);
  return { change, pct: prev ? (change / prev) * 100 : null };
}

// Trim a daily series to a period chip: '1M' | '3M' | '1Y' | 'All'.
export function periodSlice(series, period, today) {
  if (period === 'All' || !series.length) return series;
  const days = { '1M': 31, '3M': 92, '1Y': 366 }[period] || 366;
  const from = new Date(Date.parse(today + 'T00:00:00Z') - days * 86400000).toISOString().slice(0, 10);
  return series.filter((p) => p.day >= from);
}

// The Portfolio screen, computed.
//   accounts:  [{ id, kind, label, totalValue, cash, reserved }]
//     cash is free cash (what Trading 212 shows as cash); reserved is cash held for pending orders.
//   positions: [{ accountId, ticker, symbol, name, value, currentPrice, prevPrice }]
//   instruments (the allow-list): [{ ticker, slice, targetWeight }]
//   settings:  { split: { core, active }, max_active_position_pct }
export function portfolioView({ accounts, positions, instruments, settings }) {
  const cfg = new Map(instruments.map((i) => [i.ticker, i]));
  const acc = new Map(accounts.map((a) => [a.id, a]));
  const total = round2(accounts.reduce((s, a) => s + (a.totalValue || 0), 0));
  const cash = round2(accounts.reduce((s, a) => s + (a.cash || 0), 0));
  const reserved = round2(accounts.reduce((s, a) => s + (a.reserved || 0), 0));

  const rows = positions.map((p) => {
    const c = cfg.get(p.ticker);
    const slice = c?.slice || 'other';
    return {
      ...p,
      slice,
      accountLabel: acc.get(p.accountId)?.label || '',
      todayPct: p.prevPrice && p.currentPrice ? (p.currentPrice / p.prevPrice - 1) * 100 : null,
      target: slice === 'core' ? c?.targetWeight ?? null : null,
      allowed: !!c,
    };
  });

  const sum = (s) => round2(rows.filter((r) => r.slice === s).reduce((t, r) => t + r.value, 0));
  const coreValue = sum('core');
  const activeValue = sum('active');
  const otherValue = sum('other');
  const share = (v) => (total ? (v / total) * 100 : 0);

  const cap = settings.max_active_position_pct;
  for (const r of rows) {
    // Core weight is a share of the core; active weight is a share of the whole portfolio.
    r.weight = r.slice === 'core' ? (coreValue ? (r.value / coreValue) * 100 : 0) : share(r.value);
    r.cap = r.slice === 'active' ? cap : null;
    r.drift = r.target != null ? r.weight - r.target : null;
  }
  const byValue = (a, b) => b.value - a.value;

  return {
    total, cash, reserved,
    // The split bar's cash segment is all uninvested money, so the segments sum to 100.
    cashPct: share(cash + reserved),
    core: { value: coreValue, pct: share(coreValue), target: settings.split.core, rows: rows.filter((r) => r.slice === 'core').sort(byValue) },
    active: { value: activeValue, pct: share(activeValue), cap: settings.split.active, rows: rows.filter((r) => r.slice === 'active').sort(byValue) },
    other: { value: otherValue, pct: share(otherValue), rows: rows.filter((r) => r.slice === 'other').sort(byValue) },
  };
}

// Confidence: six inputs scored 0–2, banded by thresholds from config. Two
// scores of 0 cap the band at Low whatever the total, as tend-research's
// scoring does: sample size (too few signals) and out-of-sample return (not
// beating the benchmark). `capped` says which.
export function confidence(inputs, bands) {
  const total = inputs.reduce((s, i) => s + i.score, 0);
  const max = inputs.length * 2;
  let band = total >= bands.high_min ? 'High' : total >= bands.medium_min ? 'Medium' : 'Low';
  const zero = (key) => inputs.find((i) => i.key === key)?.score === 0;
  const capped = zero('oos_return') ? 'benchmark' : zero('sample_size') ? 'sample' : null;
  if (capped) band = 'Low';
  const range = band === 'High' ? `${bands.high_min}–${max}` : band === 'Medium' ? `${bands.medium_min}–${bands.high_min - 1}` : `0–${bands.medium_min - 1}`;
  return { total, max, band, range, capped };
}

export const BAND_LEVEL = { Low: 1, Medium: 2, High: 3 };

// "Expires in 3 days" → "Expires today" → "Expired". Counted in London days.
export function expiryText(expiresAt, now = new Date()) {
  if (new Date(expiresAt) <= now) return 'Expired';
  const days = Math.round((Date.parse(londonDay(expiresAt)) - Date.parse(londonDay(now))) / 86400000);
  if (days <= 0) return 'Expires today';
  return `Expires in ${days} day${days === 1 ? '' : 's'}`;
}

export function daysLeftText(expiresAt, now = new Date()) {
  const t = expiryText(expiresAt, now);
  if (t === 'Expired') return t;
  if (t === 'Expires today') return 'Today';
  return t.replace('Expires in ', '') + ' left';
}

// Prices are stale when the last good sync is older than the threshold while
// the market is open. Outside market hours nothing moves, so nothing is stale.
export function staleMinutes(syncAt, thresholdMin, now = new Date()) {
  if (!syncAt || !lseOpen(now)) return null;
  const m = Math.floor((now - new Date(syncAt)) / 60000);
  return m > thresholdMin ? m : null;
}

export function tradeTitle(r) {
  return `${r.side === 'sell' ? 'Sell' : 'Buy'} ${r.qty} × ${r.symbol}`;
}
