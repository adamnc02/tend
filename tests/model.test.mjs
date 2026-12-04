// node --test tests/   (no dependencies)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  taxYear, isaUsed, netContributions, historySeries, todayChange, portfolioView, confidence,
  expiryText, lseOpen, staleMinutes, periodSlice, londonDay,
} from '../js/model.js';
import { money, pct, pts, signClass, MINUS } from '../js/format.js';
import { buildSample } from '../js/data/sample.js';

test('tax year runs 6 April to 5 April', () => {
  assert.equal(taxYear('2026-04-05').label, '2025/26');
  assert.equal(taxYear('2026-04-06').label, '2026/27');
  assert.equal(taxYear('2027-01-10').start, '2026-04-06');
  assert.equal(taxYear('2099-12-31').label, '2099/00');
});

test('ISA used counts this tax year only, withdrawals reduce it, never below zero', () => {
  const m = [
    { type: 'DEPOSIT', amount: 5000, at: '2026-04-05T12:00:00Z' }, // previous tax year
    { type: 'DEPOSIT', amount: 3000, at: '2026-04-06T09:00:00Z' },
    { type: 'WITHDRAW', amount: -500, at: '2026-05-01T09:00:00Z' },
    { type: 'INTEREST_ON_FREE_CASH', amount: 4.2, at: '2026-05-02T09:00:00Z' },
  ];
  assert.equal(isaUsed(m, '2026-11-29'), 2500);
  assert.equal(isaUsed([{ type: 'WITHDRAW', amount: 100, at: '2026-06-01T00:00:00Z' }], '2026-11-29'), 0);
});

test('a deposit late on 5 April London time is still the old tax year', () => {
  // 23:30 BST on 5 April is 22:30 UTC on 5 April.
  assert.equal(isaUsed([{ type: 'DEPOSIT', amount: 100, at: '2026-04-05T22:30:00Z' }], '2026-04-06'), 0);
  // 00:30 BST on 6 April is 23:30 UTC on 5 April.
  assert.equal(isaUsed([{ type: 'DEPOSIT', amount: 100, at: '2026-04-05T23:30:00Z' }], '2026-04-06'), 100);
});

test('net contributions are deposits minus withdrawals', () => {
  assert.equal(netContributions([{ type: 'DEPOSIT', amount: 100.1 }, { type: 'DEPOSIT', amount: 0.2 }, { type: 'WITHDRAW', amount: -50 }, { type: 'FEE', amount: -1 }]), 50.3);
});

test('history carries an account forward on a day it has no row', () => {
  const s = historySeries([
    { accountId: 'a', day: '2026-11-01', totalValue: 100 },
    { accountId: 'b', day: '2026-11-01', totalValue: 50 },
    { accountId: 'a', day: '2026-11-02', totalValue: 110 },
  ]);
  assert.deepEqual(s, [{ day: '2026-11-01', value: 150 }, { day: '2026-11-02', value: 160 }]);
});

test("today's change excludes money deposited today", () => {
  const series = [{ day: '2026-11-27', value: 1000 }, { day: '2026-11-28', value: 1010 }, { day: '2026-11-29', value: 1530 }];
  const moves = [{ type: 'DEPOSIT', amount: 500, at: '2026-11-29T10:00:00Z' }];
  const r = todayChange(1530, series, moves, '2026-11-29');
  assert.equal(r.change, 20);
  assert.ok(Math.abs(r.pct - (20 / 1010) * 100) < 1e-9);
  assert.equal(todayChange(1530, [{ day: '2026-11-29', value: 1530 }], [], '2026-11-29'), null);
});

test('portfolio weights: core is a share of the core, active of the whole', () => {
  const v = portfolioView({
    accounts: [{ id: 'x', label: 'ISA', totalValue: 1000, cash: 100 }],
    positions: [
      { accountId: 'x', ticker: 'A', value: 600 }, { accountId: 'x', ticker: 'B', value: 200 },
      { accountId: 'x', ticker: 'C', value: 50 }, { accountId: 'x', ticker: 'D', value: 50 },
    ],
    instruments: [{ ticker: 'A', slice: 'core', targetWeight: 70 }, { ticker: 'B', slice: 'core', targetWeight: 30 }, { ticker: 'C', slice: 'active', targetWeight: null }],
    settings: { split: { core: 80, active: 20 }, max_active_position_pct: 5 },
  });
  assert.equal(v.core.rows[0].weight, 75);
  assert.equal(v.core.rows[0].drift, 5);
  assert.equal(v.active.rows[0].weight, 5);
  assert.equal(v.active.rows[0].cap, 5);
  assert.equal(v.other.rows[0].ticker, 'D'); // not on the allow-list
  assert.equal(v.core.pct, 80);
  assert.equal(v.cashPct, 10);
});

test('the sample reproduces the design figures', () => {
  const now = new Date('2026-11-29T16:05:00Z');
  const s = buildSample(now).live;
  const v = portfolioView({ ...s, settings: buildSample(now).settings });
  assert.equal(money(v.total), '£48,210.36');
  assert.equal(money(v.cash), '£1,180.40');
  assert.equal(pct(v.core.pct, { dp: 0 }), '79%');
  assert.equal(pct(v.active.pct, { dp: 0 }), '19%');
  assert.equal(pct(v.core.rows[0].weight), '61.6%');
  const series = historySeries(s.dailyValues);
  assert.equal(money(todayChange(v.total, series, s.movements, londonDay(now)).change, { sign: true }), '+£212.40');
  assert.equal(pct(((v.total - netContributions(s.movements)) / netContributions(s.movements)) * 100, { sign: true }), '+6.1%');
  assert.equal(isaUsed(s.movements.filter((m) => m.accountId === 'live-isa'), londonDay(now)), 14200);
});

test('confidence bands come from config, and a zero sample or benchmark score caps at Low', () => {
  const bands = { medium_min: 6, high_min: 10 };
  const mk = (scores) => scores.map((score, i) => ({ key: ['oos_return', 'hit_rate', 'max_drawdown', 'sample_size', 'consistency', 'costs'][i], score }));
  assert.deepEqual(confidence(mk([1, 1, 1, 2, 1, 2]), bands), { total: 8, max: 12, band: 'Medium', range: '6–9', capped: null });
  assert.equal(confidence(mk([2, 2, 2, 2, 1, 1]), bands).band, 'High');
  assert.equal(confidence(mk([2, 2, 2, 0, 2, 2]), bands).band, 'Low');
  assert.equal(confidence(mk([2, 2, 2, 0, 2, 2]), bands).capped, 'sample');
  const loser = confidence(mk([0, 2, 2, 2, 2, 2]), bands);
  assert.equal(loser.total, 10);
  assert.equal(loser.band, 'Low', "doesn't beat its benchmark: Low however high the rest");
  assert.equal(loser.capped, 'benchmark');
  assert.equal(confidence(mk([2, 2, 2, 2, 1, 1]), { medium_min: 6, high_min: 11 }).band, 'Medium');
});

test('expiry text counts London days', () => {
  const now = new Date('2026-11-29T10:00:00Z');
  assert.equal(expiryText('2026-12-02T10:00:00Z', now), 'Expires in 3 days');
  assert.equal(expiryText('2026-11-29T18:00:00Z', now), 'Expires today');
  assert.equal(expiryText('2026-11-29T09:00:00Z', now), 'Expired');
});

test('market hours and stale prices', () => {
  assert.equal(lseOpen(new Date('2026-11-30T08:00:00Z')), true); // Mon 08:00 GMT
  assert.equal(lseOpen(new Date('2026-11-30T16:30:00Z')), false);
  assert.equal(lseOpen(new Date('2026-07-01T07:30:00Z')), true); // 08:30 BST
  assert.equal(lseOpen(new Date('2026-11-29T12:00:00Z')), false); // Sunday
  assert.equal(staleMinutes('2026-11-30T11:00:00Z', 30, new Date('2026-11-30T11:45:00Z')), 45);
  assert.equal(staleMinutes('2026-11-30T11:30:00Z', 30, new Date('2026-11-30T11:45:00Z')), null);
  assert.equal(staleMinutes('2026-11-28T11:00:00Z', 30, new Date('2026-11-29T11:45:00Z')), null); // weekend
});

test('period slices', () => {
  const s = Array.from({ length: 400 }, (_, i) => ({ day: new Date(Date.UTC(2025, 9, 26) + i * 86400000).toISOString().slice(0, 10), value: i }));
  assert.equal(periodSlice(s, '1M', '2026-11-29').length, 32);
  assert.equal(periodSlice(s, 'All', '2026-11-29').length, 400);
});

test('formatting uses the real minus sign and 2dp money', () => {
  assert.equal(money(-12.5), `${MINUS}£12.50`);
  assert.equal(money(1234567.891), '£1,234,567.89');
  assert.equal(money(-0.001), '£0.00');
  assert.equal(money(212.4, { sign: true }), '+£212.40');
  assert.equal(pct(-0.06), '−0.1%');
  assert.equal(pct(0.04, { sign: true }), '0.0%');
  assert.equal(pts(2.7), '+2.7 pts');
});

test('gain/loss colour follows the rounded figure, not the raw one', () => {
  // −£0.90 on £5,000 is −0.018%: shown as 0.0%, so it must not be red.
  assert.equal(pct(-0.018, { sign: true }), '0.0%');
  assert.equal(signClass(-0.018, 1), '');
  assert.equal(signClass(-0.06, 1), 'loss');
  assert.equal(signClass(0.06, 1), 'gain');
  assert.equal(signClass(-0.004), '');
  assert.equal(signClass(-0.9), 'loss');
  assert.equal(signClass(null), '');
});

test('cash is free cash; money reserved for orders is separate but still uninvested', () => {
  // Trading 212 Practice on 2026-11-30: £4,000 free, £500 reserved for a pending order, £499.10 of Apple.
  const v = portfolioView({
    accounts: [{ id: 'd', kind: 'invest', label: 'Paper', totalValue: 4999.10, cash: 4000, reserved: 500 }],
    positions: [{ accountId: 'd', ticker: 'AAPL_US_EQ', symbol: 'AAPL', name: 'Apple', value: 499.10 }],
    instruments: [],
    settings: { split: { core: 80, active: 20 }, max_active_position_pct: 5 },
  });
  assert.equal(v.cash, 4000);
  assert.equal(v.reserved, 500);
  assert.equal(Math.round(v.cashPct + v.other.pct), 100);
});

// ---------------------------------------------------------------- the guide
import { TOPICS, GUIDE_ORDER, topicHtml } from '../js/help.js';
import { SAMPLE_SETTINGS } from '../js/data/sample.js';

test('every guide topic renders, with settings and without', () => {
  assert.deepEqual([...GUIDE_ORDER].sort(), Object.keys(TOPICS).sort(), 'the whole guide shows every topic');
  for (const id of GUIDE_ORDER) {
    for (const s of [SAMPLE_SETTINGS, {}, null]) {
      const html = topicHtml(id, s);
      assert.match(html, /^<h3>/);
      assert.doesNotMatch(html, /undefined|NaN|null|—|\[object/, `${id} with ${s ? Object.keys(s).length : 'no'} settings`);
    }
  }
});

test('settings figures come from the settings, not the text', () => {
  const s = { ...SAMPLE_SETTINGS, split: { core: 70, active: 30 }, drift_threshold_pts: 7.5,
    cost_model: { spread_bps: 12, fx_fee_pct: 0.25, trust_stamp_duty_pct: 0.5 } };
  assert.match(topicHtml('core-active', s), /70% core and 30% active/);
  assert.match(topicHtml('weights', s), /more than 7\.5 points/);
  assert.match(topicHtml('rules', s), /12 basis points.*0\.25% currency fee/s);
  assert.doesNotMatch(topicHtml('core-active', {}), /\d+% core/, 'no split setting, no split figure');
  assert.equal(topicHtml('no-such-topic', s), '');
});
