# tend: technical notes

## 1. Structure

No build step and no npm. GitHub Pages serves `main` at the repo root under `/tend/`, so every URL in
the app is relative (`./js/app.js`) and the manifest's `start_url`, `scope` and `id` are `/tend/`.
`.nojekyll` stops Pages running Jekyll. **Merging to `main` is the deploy.**

```
index.html                 shell: meta, fonts, #app, the module entry
app.css                    design tokens (from the handoff's tokens.css) and every component
manifest.webmanifest, sw.js, icon.svg, *.png
js/app.js                  state, hash router, shell (sidebar / tab bar / header), actions, sheets, sign-in gate
js/model.js                pure maths: weights, split, history, today's change, ISA allowance, tax year,
                           confidence bands, expiry, market hours, stale prices
js/format.js               money, percent, points, dates (Europe/London), esc()
js/ui.js                   shared components as HTML strings: confidence band, dots, tags, split bar,
                           progress, switch, chips, area and multi-line SVG charts, skeleton, warning strip
js/icons.js                1.8px line icons and the mark
js/help.js                 the beginner's guide: topics (title + body from settings), GUIDE_ORDER, topicHtml()
js/research.js             tend-research's rows → the Results screen's strategy research (researchView, pickReview, leftOutText)
js/screens/*.js            portfolio, trades (live + demo), activity, results, settings: pure functions of ctx
js/data/index.js           ?sample → sample adapter, otherwise Supabase
js/data/sample.js          the sample data (reproduces the design's figures)
js/data/sample-research.js sample research rows, shaped like the tend research tables
js/data/sample-adapter.js  in-memory adapter; Approve/Reject run the same guardrail checks
js/data/supabase.js        PostgREST adapter for the tend schema
js/config.js               Supabase URL + publishable key (public), schema, auth storage key
vendor/                    supabase-js 2.116.0 UMD build (window.supabase)
tests/*.test.mjs           node --test tests/*.test.mjs
```

## 2. Rendering

`state` (mode, route, data, ui filters, busy flags, guardrail messages) → `ctx()` → the screen
function → `#app.innerHTML`. Every change re-renders the whole shell; a 60-second tick keeps "2 min
ago" and expiry countdowns current. Events are delegated from `document` on `data-action`. Every
value inserted into markup goes through `esc()`.

Phone and laptop layouts differ (handoff §4: tab bar under 720px, sidebar above). Where a screen's
structure differs, both are rendered and `.only-mobile` / `.only-laptop` hide one.

**The guide.** `infoBtn(topic)` / `labelInfo(text, topic)` (ui.js) render an ⓘ with `data-action="help"`;
`helpSheet(topic)` opens that topic, and topic `guide` opens all of them in `GUIDE_ORDER`. A figure that is
a setting (split, drift band, caps, order limit, `cost_model`, `score_thresholds`) is read from
`settings`; when it isn't loaded, the sentence is written without it. The strategy parameters (10 and 12
months, top 2) describe tend-research's strategies and are written in the text. The allow-list sheet
holds the allow-list and checklist topics as `<details>`.

**Sheets** (Approve confirm, Edit down, Reject, every settings editor, the allow-list) are appended to
`document.body`, never inside a scrolling container. Escape or a tap on the backdrop closes them.

## 3. Data adapters

Both adapters implement:

- `start()` → `{ state, user?, message?, authNote? }`; states `ready`, `signed-out`, `offline`,
  `not-owner`, `not-exposed` (PGRST106), `not-setup`, `error`
- `load(mode)` → `{ accounts, positions, dailyValues, movements, instruments, settings, sync, research,
  recommendations, autoTrades, activity, results, demoSummary }` for `live` or `demo` (`research` is the
  same in both)
- `refresh(mode)` → `{ ok, message, skipped }`
- `saveSetting(key, value, label)`, `saveInstrument({ticker, slice, targetWeight}, label)`,
  `removeInstrument(ticker, label)`, `searchInstruments(q)`
- `approve(id, {qty, limit})`, `reject(id, reason)` (Supabase: not available until Phase 3)
- `signIn()`, `signOut()`

### Supabase

- One client, scoped to the `tend` schema, with its own auth `storageKey` (`tend.auth`): every app on
  `adamnc02.github.io` shares an origin and this Supabase project. Sign-out is `scope: 'local'`.
- `start()` smoke-tests a real read of `tend.settings` (PGRST106 means `tend` is not in Exposed
  schemas) and calls `tend.is_owner()`.
- Reads: `accounts` for the mode, then in parallel `account_state`, `positions`, the last 400 days of
  `daily_values`, the last 10 days of `daily_prices` before today (yesterday's price per holding),
  every `cash_movements` row, `instrument_config` with its `instruments` name, `settings`, the latest
  `sync_runs` row and the last 300 `settings_change` rows.
- Research reads (in parallel with the above): the latest finished `research_runs` row, every
  `strategies` row, the last 200 `backtest_runs` with `scores` and `backtest_folds` embedded, the last
  500 `critic_reviews`, and `market_symbols` names for the benchmarks. `researchView()` keeps each
  strategy's latest backtest and its latest review by Claude (a template review only when Claude has
  none). A failed research read sets `research.error`, shown on Results; the rest of the load goes on.
- An account appears only once it has synced (`account_state.synced_at`). With none, Portfolio shows
  the set-up empty state.
- `sync.status` is `error` when an account's `last_error_at` is later than its `synced_at`.
- Writes go through `tend.set_setting`, `tend.set_instrument` and `tend.remove_instrument` (RPCs).
  The `label` argument is the line Activity shows.
- Refresh calls the `tend-sync` Edge Function with `{"mode":"manual"}`; supabase-js adds the user's JWT.

### Sample

`buildSample(now)` returns both modes. Its figures are the design's (£48,210.36, +£212.40 today,
+6.1% all time, 79/19/2 split, £14,200 of £20,000 ISA); `tests/model.test.mjs` asserts them. Dates
are relative to now, so countdowns read correctly. Everything is in memory: a reload resets it.

## 4. The maths (`js/model.js`)

| Figure | Rule |
|---|---|
| Total value | Sum of each account's Trading 212 `totalValue` |
| Cash | `availableToTrade + inPies`, summed (matches Trading 212's cash figure). `reservedForOrders` is shown beneath it as "reserved for orders" when non-zero |
| Core weight | Holding value ÷ total core value, against its target |
| Active weight | Holding value ÷ total portfolio, against `max_active_position_pct` |
| Split | Core, active, other (not on the allow-list) and cash (free + reserved), each ÷ total |
| History | Daily total across accounts; an account missing a day carries its last value forward |
| Today's change | Total now − the last daily total before today − today's deposits + today's withdrawals |
| All time | (Total − net contributions) ÷ net contributions; net = deposits − withdrawals |
| Holding today % | Current price ÷ yesterday's last price − 1 (same currency units, so pence vs pounds cancels) |
| ISA used | ISA-account deposits − withdrawals between 6 April and 5 April (London), floored at 0 |
| Confidence | Six inputs scored 0–2, total banded by `confidence_bands`; a score of 0 for sample size or for out-of-sample return (not beating the benchmark) caps at Low, as tend-research scores it; `capped` says which, and Trades shows the reason |
| Stale prices | Last good sync older than `stale_price_minutes` while the LSE is open (weekdays 08:00–16:30 London) |

## 5. Service worker

Network-first for same-origin GETs, so a deploy shows on the next load; the cache is used only
offline. Bump `VERSION` in `sw.js` with any shell change. Supabase and Edge Function requests are
never intercepted. There is no push handler yet. Adding one changes `sw.js`, which on an installed
iPhone app means planning a re-registration.

## 6. Testing

- `node --test tests/*.test.mjs`: the maths, tax-year edges, formatting, the sample figures, that every
  guide topic renders with and without settings, and the research view (latest backtest, review choice,
  left-out reasons, escaping, the sample's coherence), and the core benchmark's symbol check and
  Settings row.
- Local: serve the repo root with no-cache headers on port 8000, then open `http://localhost:8000/?sample`.
  `http://localhost:8000/` (signed in) must be in Supabase's Redirect URLs allow-list.
- The phone cannot reach `localhost`: use the Mac's LAN address, `http://<mac-ip>:8000/?sample`.
