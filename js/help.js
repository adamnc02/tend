// The beginner's guide, in topics. Info buttons open one topic; Settings →
// Guide opens them all. Explanations, not advice: no fund is named. Any figure
// that is a setting comes from tend.settings (`s`), never from this file; a
// setting that isn't loaded is described without its number.
import { esc, num } from './format.js';

const n = (v, dp = 0) => esc(num(v, dp));
const has = (v) => v !== undefined && v !== null && v !== '';
const pctOf = (v) => `${n(v, v % 1 ? 1 : 0)}%`;

function split(s) {
  return has(s.split) ? `${pctOf(s.split.core)} core and ${pctOf(s.split.active)} active` : 'a core share and an active share';
}

function band(s) {
  return has(s.drift_threshold_pts) ? `${n(s.drift_threshold_pts, s.drift_threshold_pts % 1 ? 1 : 0)} points` : 'the drift setting';
}

function costs(s) {
  const c = s.cost_model;
  if (!c) return 'a spread on every trade, a currency fee on funds not priced in pounds, and stamp duty on investment-trust purchases';
  return `half the spread (${n(c.spread_bps)} basis points) on every trade, a ${n(c.fx_fee_pct, 2)}% currency fee on funds not priced in pounds, and ${n(c.trust_stamp_duty_pct, 1)}% stamp duty on investment-trust purchases`;
}

function threshold(s, key, fmt) {
  const t = s.score_thresholds?.[key];
  return Array.isArray(t) ? fmt(t[0], t[1]) : '';
}

export const TOPICS = {
  about: {
    title: 'What this guide covers',
    body: () => `
      <p>How tend works and what to think about when you set it up. It explains; it doesn't advise, and it names no funds.</p>
      <p>You choose four things: the funds on the allow-list, the core weights, the benchmark, and the rules. tend does the arithmetic: it tests your rules on past prices and, in later phases, says what your rules call for today. Every recommendation is your rule applied to your list.</p>`,
  },
  weights: {
    title: 'What a weight is',
    body: (s) => `
      <p>A <b>weight</b> is a fund's share of a pot of money, as a percentage.</p>
      <p>If your core is worth £10,000 and a fund's target weight is 60%, tend aims to hold £6,000 of that fund. The core's target weights add up to 100%.</p>
      <ul>
        <li><b>Target weight</b>: the share you choose for each core fund, in Settings.</li>
        <li><b>Current weight</b>: the share it actually is today. Prices move, so it drifts: a fund that rises faster than the others grows past its target.</li>
        <li><b>Rebalancing</b> trades back to the targets. tend's core rule does it when a fund drifts more than ${band(s)} from its target, and once a year.</li>
        <li><b>Active holdings</b> are measured as a share of the whole portfolio, against a cap${has(s.max_active_position_pct) ? ` of ${pctOf(s.max_active_position_pct)} each` : ''}.</li>
      </ul>`,
  },
  'core-active': {
    title: 'The core and the active slice',
    body: (s) => `
      <p>tend splits your money in two: ${split(s)} (Settings → Portfolio split).</p>
      <ul>
        <li><b>Core</b>: a few broad funds at fixed target weights. Trades rarely, only when the mix drifts. Its job is steady long-term growth at low cost. It's compared with the benchmark.</li>
        <li><b>Active</b>: funds chosen month by month by a rule. Trades more. Its job is to try to beat the core, and it's compared with the core itself. Buys are blocked once it's above its share.</li>
      </ul>
      <p>The core is the default answer. An active rule only earns a place if it beats the core in testing, after costs, on years it was never tuned on. If none does, tend stays core-only.</p>`,
  },
  rules: {
    title: 'The four rules',
    body: (s) => `
      <p>Every rule looks at prices on the last trading day of each month and trades the next day. Any share a rule doesn't place sits in cash. The rule settings were fixed before any testing, so they can't be tuned to flatter the results.</p>
      <ul>
        <li><b>Core rebalance</b> (core): holds your target weights. Trades back to them when a fund drifts more than ${band(s)} off target, and every December. <i>Keep the mix you chose without trading every month.</i></li>
        <li><b>Trend filter</b> (active): each active fund gets an equal share, held while its price is above its 10-month average, otherwise cash. <i>Stay in while it rises, step aside in long falls.</i></li>
        <li><b>Absolute momentum</b> (active): each active fund gets an equal share, held while it's up over the last 12 months, otherwise cash. <i>Only hold what has actually made money lately.</i></li>
        <li><b>Momentum rotation</b> (active): holds the 2 active funds that rose most over 12 months, half each, only if they rose. <i>Back the strongest, drop the laggards.</i></li>
      </ul>
      <p>Trend and momentum rules often lose a little in choppy, sideways markets and tend to help most in long crashes. Every trade costs money: ${costs(s)}. The tests include all of it.</p>
      <p>A fifth rule, <b>discount reversion</b>, would buy investment trusts trading unusually far below the value of what they own. It needs data the free price source lacks, so it isn't built yet.</p>`,
  },
  'allow-list': {
    title: 'The allow-list',
    body: () => `
      <p>The complete set of funds tend may ever look at or trade, in tests, on the practice account and on the live account. Nothing else can be bought. Every change is logged in Activity.</p>
      <ul>
        <li><b>Core</b> funds have a target weight. Their weights are scaled to make 100% of the core.</li>
        <li><b>Active</b> funds have no weight. They're what the active rules choose between.</li>
      </ul>
      <p>tend looks up each fund's daily prices back to 2000 where they exist, builds the core rule from the core funds and the active rules from the active ones, and tests each rule from the first day all its funds have prices.</p>
      <ul>
        <li>No core funds, no core weights or no benchmark: nothing is tested, and the research run records why.</li>
        <li>Core funds but no active ones: only the core is tested.</li>
        <li>Any change makes a new version of the rules it touches. Old results are kept, so you can compare.</li>
        <li>A very long list works against you: rotation chases whatever ran hardest, free price data leaves out funds that closed (so history looks rosier than it was), and testing many options makes a lucky winner likely.</li>
      </ul>`,
  },
  checklist: {
    title: 'Before adding a fund',
    body: (s) => `
      <p>Questions to ask about each fund. The answers, and the choice, are yours or an adviser's.</p>
      <ul>
        <li><b>What does it hold, and how many holdings?</b> A broad fund holds hundreds or thousands of companies or bonds; a narrow one depends on a few. <i>Factsheet.</i></li>
        <li><b>How long has it existed?</b> A test starts only when every fund in it has prices, and the first 3 years are warm-up, so a young fund leaves little to test. <i>Launch date on the factsheet.</i></li>
        <li><b>What does it cost to own?</b> The yearly charge (OCF) comes off your return every year. <i>Factsheet or Key Information Document.</i></li>
        <li><b>Which currency does it trade in?</b> Funds not priced in pounds pay ${s.cost_model ? `a ${n(s.cost_model.fx_fee_pct, 2)}%` : 'a'} currency fee on every trade. <i>The Trading 212 listing.</i></li>
        <li><b>ETF or investment trust?</b> Trust purchases pay ${s.cost_model ? `${n(s.cost_model.trust_stamp_duty_pct, 1)}% ` : ''}stamp duty, and a trust can trade above or below the value of what it holds. <i>The Trading 212 listing.</i></li>
        <li><b>How much does it overlap with the others?</b> Two funds holding the same big companies add little spread of risk. <i>Compare top holdings.</i></li>
        <li><b>How far has it fallen in a bad year?</b> Tells you what a rough patch could feel like. <i>Factsheet risk indicator and past performance.</i></li>
        <li><b>Can it go in an ISA?</b> <i>Trading 212 shows it.</i></li>
        <li><b>Accumulating or distributing?</b> Whether dividends are reinvested or paid out. <i>Fund name or factsheet.</i></li>
      </ul>
      <p>For the active list: aim for 3 to 6 funds that behave differently (different regions or asset types), and keep the list once it's set. Swapping funds after seeing results is the same as tuning the rules to the past.</p>`,
  },
  benchmark: {
    title: 'The benchmark',
    body: () => `
      <p>One price series the core is compared against: "did my core do as well as simply holding this?" It doesn't have to be on the allow-list or something you can buy.</p>
      <ul>
        <li><b>Match it to the core's mix.</b> A core of mostly shares and some bonds should be compared with something similarly mixed; against an all-shares index it looks worse in booms and better in crashes, which tells you little.</li>
        <li><b>Give it long history</b>, for the whole test period.</li>
        <li><b>Set it once.</b> Changing it makes a new version of the core rule.</li>
      </ul>
      <p>The active rules use the core as their benchmark: "did this beat just holding my core?"</p>`,
  },
  results: {
    title: 'Reading the test results',
    body: (s) => {
      const t = (key, fmt) => { const v = threshold(s, key, fmt); return v ? ` ${v}` : ''; };
      return `
      <p>Each rule is replayed on past prices, after costs. The first 3 years are warm-up; every 12-month window after that is a test the rule was never tuned on ("out of sample"). Only those windows count.</p>
      <ul>
        <li><b>Return</b>: average yearly growth after costs.</li>
        <li><b>Excess return</b>: return minus the benchmark's, per year.${t('excess_pct', (a, b) => `Scores above ${n(a)}; ${n(b)} points or more is strong.`)}</li>
        <li><b>Hit rate</b>: the share of trades that beat the benchmark until the next trade, costs included.${t('hit_rate_pct', (a, b) => `Scores above ${n(a)}%; ${n(b)}% or more is strong.`)}</li>
        <li><b>Max drawdown</b>: the biggest fall from a peak.${t('max_drawdown_pct', (a, b) => `Under ${n(b)}% is strong; over ${n(a)}% scores low.`)}</li>
        <li><b>Signals</b>: how many real trades the rule made.${t('min_signals', (a, b) => `${n(a)} or more to judge at all; ${n(b)} or more is solid.`)}</li>
        <li><b>Consistency</b>: the share of 12-month windows that beat the benchmark.${t('consistency_pct', (a, b) => `Scores above ${n(a)}%; ${n(b)}% or more is strong.`)}</li>
        <li><b>Cost drag</b>: yearly return lost to trading costs.${t('cost_drag_pct', (a, b) => `Under ${n(a, 1)} point scores; under ${n(b, 1)} is strong.`)}</li>
        <li><b>Years tested</b>: more years make every figure more trustworthy.</li>
      </ul>
      <p>Each figure scores 0 to 2, and the total gives the band: Low, Medium or High. Two things make it Low whatever the total: not beating the benchmark, and too few trades${threshold(s, 'min_signals', (a) => ` (fewer than ${n(a)})`)}.</p>
      <p>No single figure decides: a high return from 8 trades over 2 years is likely luck. Losing to the core is a useful answer. And past results don't guarantee future ones; testing filters out rules that never worked, it can't promise one keeps working.</p>`;
    },
  },
  practice: {
    title: 'Live and Demo (the practice account)',
    body: (s) => `
      <p><b>Demo</b> is your Trading 212 practice account: pretend money, shown in amber. The same allow-list, weights, benchmark, rules and guardrails drive both accounts, so the practice results are a fair test.</p>
      <ul>
        <li><b>Who trades</b>: on Demo, tend places trades itself; on Live, only after you approve each one.</li>
        <li><b>Order type</b>: Demo may use market orders; Live uses limit orders only.</li>
        <li><b>Daily limit</b>: ${has(s.live_orders_per_day) ? `${n(s.live_orders_per_day)} live orders a day` : 'a daily live-order limit'}; Demo has none.</li>
        <li><b>Kill switch</b>: pauses both.</li>
      </ul>
      <p>Weights and caps are percentages, so they scale to each account's size${has(s.max_single_order_gbp) ? `; the ${esc('£')}${n(s.max_single_order_gbp)} cap on a single order is a fixed amount` : ''}.</p>
      <p>Demo trading starts in phase 3; live trading only in phase 4, after at least 3 months of practice results. Until then tend trades neither account.</p>`,
  },
  learn: {
    title: 'Where to learn and get help',
    body: () => `
      <ol>
        <li><b>Learn the basics, free and impartial.</b> <a href="https://www.moneyhelper.org.uk" target="_blank" rel="noopener">MoneyHelper</a> is the UK government-backed money guidance service; its investing guides cover funds, risk and ISAs, and it sells nothing.</li>
        <li><b>Get the fund choice checked if you want it.</b> A regulated financial adviser can recommend funds and weights for your situation; some charge a one-off fee. Check any adviser on the <a href="https://register.fca.org.uk" target="_blank" rel="noopener">FCA register</a>.</li>
        <li><b>Practise before real money.</b> Phase 3 runs your rules on the practice account for at least 3 months, losing months included.</li>
      </ol>
      <p>Then, in order: choose the core funds and weights, the benchmark, and 3 to 6 active funds, and enter them in Settings.</p>`,
  },
};

export const GUIDE_ORDER = ['about', 'weights', 'core-active', 'rules', 'allow-list', 'checklist', 'benchmark', 'results', 'practice', 'learn'];

export function topicHtml(id, settings = {}) {
  const t = TOPICS[id];
  return t ? `<h3>${esc(t.title)}</h3>${t.body(settings || {})}` : '';
}
