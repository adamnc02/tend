// ?sample: the whole app on in-memory sample data. Nothing is sent anywhere.
// Approve / Edit down / Reject run the same guardrail checks the order service
// will (Phase 3), against the sample settings, so their states can be tested.
import { buildSample } from './sample.js';
import { londonDay, tradeTitle, confidence } from '../model.js';
import { money } from '../format.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createSampleAdapter() {
  const db = buildSample();
  const logSetting = (detail) => db.live.activity.unshift({ at: new Date().toISOString(), mode: 'settings', status: 'changed', event: 'Changed', detail, slice: null, strategy: null, band: null });

  return {
    kind: 'sample',
    async start() { return { state: 'ready', user: { name: 'Sample data', email: null } }; },
    async load(mode) {
      await wait(250);
      return { ...db[mode], settings: db.settings };
    },
    async refresh(mode) {
      await wait(700);
      db[mode].sync = { at: new Date().toISOString(), status: 'ok' };
      return { ok: true };
    },
    async saveSetting(key, value, label) {
      await wait(200);
      db.settings[key] = value;
      if (label) logSetting(label);
      return db.settings;
    },
    async saveInstrument(row, label) {
      await wait(200);
      const list = db.live.instruments;
      const i = list.findIndex((x) => x.ticker === row.ticker);
      if (i >= 0) list[i] = { ...list[i], ...row }; else list.push(row);
      if (label) logSetting(label);
    },
    async removeInstrument(ticker, label) {
      await wait(200);
      const list = db.live.instruments;
      const i = list.findIndex((x) => x.ticker === ticker);
      if (i >= 0) list.splice(i, 1);
      if (label) logSetting(label);
    },
    async searchInstruments(q) {
      const s = q.trim().toLowerCase();
      if (!s) return [];
      return [
        { ticker: 'ISFl_EQ', symbol: 'ISF', name: 'iShares Core FTSE 100' },
        { ticker: 'VUSAl_EQ', symbol: 'VUSA', name: 'Vanguard S&P 500' },
        { ticker: 'SSONl_EQ', symbol: 'SSON', name: 'Smithson Investment Trust' },
        { ticker: 'IGLTl_EQ', symbol: 'IGLT', name: 'iShares Core UK Gilts' },
      ].filter((i) => i.symbol.toLowerCase().includes(s) || i.name.toLowerCase().includes(s));
    },
    async approve(id, { qty, limit }) {
      await wait(900);
      const rec = db.live.recommendations.find((r) => r.id === id);
      if (!rec || rec.status !== 'open') throw Object.assign(new Error('This recommendation is no longer open.'), { guardrail: true });
      if (new Date(rec.expiresAt) <= new Date()) throw Object.assign(new Error('This recommendation has expired.'), { guardrail: true });
      const s = db.settings;
      if (s.kill_switch) throw Object.assign(new Error('Automation is paused (kill switch).'), { guardrail: true });
      const today = londonDay();
      const placedToday = db.live.recommendations.filter((r) => ['approved', 'filled'].includes(r.status) && r.decidedAt && londonDay(r.decidedAt) === today).length;
      if (placedToday >= s.live_orders_per_day) throw Object.assign(new Error(`Daily live order limit reached (${s.live_orders_per_day})`), { guardrail: true });
      const total = qty * limit;
      if (total > s.max_single_order_gbp) throw Object.assign(new Error(`Over the max single order (${money(s.max_single_order_gbp, { dp: 0 })})`), { guardrail: true });
      if (qty > rec.qty || limit > rec.limit) throw Object.assign(new Error('Edits can only reduce a trade.'), { guardrail: true });
      const changed = qty !== rec.qty || limit !== rec.limit;
      const at = new Date().toISOString();
      Object.assign(rec, { status: 'approved', qty, limit, decidedAt: at, band: rec.ruleBand || confidence(rec.inputs, db.settings.confidence_bands).band });
      const detail = `${tradeTitle(rec)} · limit ${money(limit)}`;
      if (changed) db.live.activity.unshift({ at, mode: 'live', status: 'changed', event: 'Edited down', detail, slice: rec.slice, strategy: rec.strategy, band: rec.band });
      db.live.activity.unshift({ at, mode: 'live', status: 'approved', event: 'Approved by you', detail, slice: rec.slice, strategy: rec.strategy, band: rec.band });
      return { ok: true };
    },
    async reject(id, reason) {
      await wait(400);
      const rec = db.live.recommendations.find((r) => r.id === id);
      if (!rec || rec.status !== 'open') return;
      const at = new Date().toISOString();
      Object.assign(rec, { status: 'rejected', decidedAt: at, reason: reason || null, band: rec.ruleBand || confidence(rec.inputs, db.settings.confidence_bands).band });
      db.live.activity.unshift({ at, mode: 'live', status: 'rejected', event: 'Rejected by you', detail: `${tradeTitle(rec)}${reason ? ` · “${reason}”` : ''}`, slice: rec.slice, strategy: rec.strategy, band: rec.band });
    },
    async signIn() {},
    async signOut() {},
  };
}
