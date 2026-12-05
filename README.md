# tend

**Grow the core. Test the edges.** A personal PWA that shows exactly where the money is across a
Trading 212 Stocks & Shares ISA and Invest account, and, in later phases, recommends trades backed
by research and backtesting. Every live trade needs one-tap approval; trades on the practice (paper)
account place themselves.

Live at **https://adamnc02.github.io/tend/**. Sample data, no sign-in:
**https://adamnc02.github.io/tend/?sample**.

## What it does

| Screen | Real data now | Sample data (`?sample`) |
|---|---|---|
| **Portfolio** | Total value, cash, today's change, all-time return, 12-month chart, core/active split against target and cap, ISA allowance used this tax year, holdings grouped Core / Active / Other | Everything |
| **Trades** | Empty: recommendations start in Phase 3 | Waiting recommendations with evidence, confidence, Approve / Edit down / Reject, guardrail blocks, expiry; Demo: trades placed automatically |
| **Activity** | Every settings and allow-list change | Recommendations, decisions, orders, fills, settings changes; filters; CSV export |
| **Results** | Strategy research: each rule's latest backtest, its confidence band and six scored figures, its year-by-year test windows, and the backtest critic's review (Claude's, or an automatic one); why any rule was left out of the last run. Trading results start in Phase 3 | Core vs active vs benchmark, 12-month review, calibration, strategies, monthly review, and sample strategy research |
| **Settings** | Kill switch, split, core target weights, the core benchmark, guardrails, allow-list, notifications; every change logged | Same, in memory |

**Info buttons** (ⓘ) open the beginner's guide at the topic beside them; Settings → Beginner's guide
opens every topic. It explains how tend works and names no funds.

The **Live / Demo** segment switches every screen between the real accounts and the Trading 212
practice account. Demo is always amber, with a full-width band.

## Rules that must not be quietly undone

- **Numbers come from code, words from Claude.** Every figure is computed (`js/model.js`, the
  database or the sync). Claude-written text is labelled "Written by Claude". Confidence is a band
  (Low / Medium / High) with its inputs, never a percentage.
- **Edits can only reduce a trade.** Edit down's maximum is the recommended quantity and limit.
- **Live and Demo are never confused.** Amber means Demo and nothing else (a stale-price warning is
  grey, not amber).
- **Values come from config, never the code.** Core instruments, target weights, guardrails and the
  split are rows in `tend.settings` and `tend.instrument_config`. The app has no defaults of its own.
- **The app never writes Trading 212 data.** Only the `tend-sync` Edge Function does, with read-only
  keys. The app's only writes are settings and the allow-list, through database functions that log
  every change.
- **`?sample`, not `?demo`.** "Demo" in tend means the Trading 212 practice account.

## Documents

| What | Where |
|---|---|
| How it's built, module by module | [`TECHNICAL.md`](TECHNICAL.md) |
| The schema, RLS, functions and the sync | `silver-octo-invention/docs/tend-SUPABASE.md` |
| The specification and the design handoff | `Downloads/App Development & Bug Tracking/tend/` |

*Not financial advice. A personal research and execution tool; past or backtested performance doesn't
guarantee future results.*
