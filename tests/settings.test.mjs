// node --test tests/*.test.mjs   (no dependencies)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBenchmark, renderSettings } from '../js/screens/settings.js';

test('the benchmark symbol: Yahoo form, upper case, empty clears', () => {
  assert.deepEqual(parseBenchmark(' vwrl.l '), { value: 'VWRL.L' });
  assert.deepEqual(parseBenchmark('^FTSE'), { value: '^FTSE' });
  assert.deepEqual(parseBenchmark('BRK-B'), { value: 'BRK-B' });
  assert.deepEqual(parseBenchmark('GBPUSD=X'), { value: 'GBPUSD=X' });
  assert.deepEqual(parseBenchmark(''), { value: '' });
  assert.deepEqual(parseBenchmark(null), { value: '' });
  for (const bad of ['VW RL', 'VWRL.L;', '<b>', '.L', 'A'.repeat(21), 'VWRP l_EQ']) assert.ok(parseBenchmark(bad).error, bad);
});

test('Settings shows the core benchmark, escaped, or Not set', () => {
  const ctx = (benchmark_symbol) => ({ data: { settings: { benchmark_symbol }, instruments: [] }, user: { email: 'a@b' }, sample: true, version: 'v' });
  const set = renderSettings(ctx('VWRL.L'));
  assert.match(set, /data-action="edit-benchmark"[\s\S]*Core benchmark[\s\S]*VWRL\.L/);
  const own = (html) => html.match(/data-action="edit-benchmark"[\s\S]*?<\/button>/)[0];
  assert.match(own(renderSettings(ctx(''))), /Not set/);
  assert.doesNotMatch(own(set), /Not set/);
  assert.ok(!renderSettings(ctx('<img src=x>')).includes('<img src=x>'));
});
