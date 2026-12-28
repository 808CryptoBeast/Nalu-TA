# Nalu Markets Technical Audit

Audit updated on 2026-12-26. This report records the changes and the
verification that was completed in the current repository. It does not claim
that cloud infrastructure or every device-specific interaction was tested.

## Summary

The existing application was preserved and refined. The static introduction
was redesigned, the workstation's internal source and calculation paths were
reviewed, and focused correctness, resilience, and accessibility issues were
corrected. The complete repository verification command passes.

## Issues discovered and corrected

| Severity | Issue | Correction | Verification |
| --- | --- | --- | --- |
| High | The static landing-page workstation link used a duplicated `marketplace/` path and did not resolve relative to the Pages entry page. | Corrected the workstation URL in the root landing page. | The target file exists and the browser opened the workstation page directly. |
| High | VWAP accumulated over all loaded history, so its value changed with history depth despite a UTC session interpretation being expected. | VWAP now resets at each UTC day boundary and the UI identifies it as “UTC session VWAP.” | Added a regression test covering multiple candles in one session and the next-session reset. |
| High | Calendar aggregates could report a period complete when a missing day was offset by a duplicate row. | Aggregation now tracks distinct UTC dates and verifies each expected date in the period. | Added a regression fixture with a duplicate and a missing day; the period is marked partial. |
| Medium | Kraken and Coinbase requests had no shared pacing or bounded retry behavior. | Added a shared request queue, 110 ms pacing, timeout handling, bounded retries, Retry-After support, and exponential backoff. | Existing API, archive, and depth route tests pass after the change. |
| Medium | Stale historical-job leases were not visible in the archive overview. | Archive responses now expose active stale leases and mark jobs recovered from an expired `running` state. | D1 backfill and queue-fairness tests pass. |
| Medium | Relative comparison labels did not clearly separate endpoint returns from correlation statistics calculated from consecutive daily samples. | Return cards now say “matched-span return” and identify the first-to-last matched close; correlation and beta state their consecutive-day basis. | Existing relative-performance calculations pass. |
| Medium | The main chart had no textual equivalent or keyboard candle navigation. | Added a screen-reader summary, focus target, left/right navigation, and visible keyboard guidance. | Local runtime loaded 721 Kraken bars and updated the chart summary with OHLCV context and active overlays. |
| High | The Bitstamp UI selected an archive route that did not exist, so its historical mode could not load real venue data. | Added validated Bitstamp daily OHLC collection, source-separated storage, readback, unsupported-pair reporting, and a 1D/weekly/calendar-only UI boundary. | Unit tests cover Bitstamp parsing and readback; the live local Worker returned 999 verified BTC daily candles in the latest request window. |
| High | There was no one-step local workflow to search complete daily history for every configured asset without Cloudflare. | Added “Collect all daily venue history,” which sequentially searches Coinbase and Bitstamp to their documented search floors, reports unsupported pairs and failures, and keeps venue rows separate. | The button is present in the runtime Historical Data dialog. Real Coinbase and Bitstamp requests were verified locally. Collection remains intentionally in memory until the development server stops. |
| High | Asset selection was hard-coded to 32 symbols, preventing valid tokens from being analyzed even when public exchanges offered real USD markets. | Added cached, rate-limited market discovery across Kraken, Coinbase, and Bitstamp. Watchlist search displays verified venue availability, persists additions locally, and resolves the correct Kraken pair dynamically. | Automated discovery tests pass. A live BONK search found all three venues, and selection loaded 721 real Kraken daily candles. |
| Medium | The landing page used a generic chart illustration and did not express the Nalu logo's mahina, ʻiwa, candlestick-wave, and Polynesian identity. | Rebuilt the landing around the supplied logo as a preserved source image with screen-blended Canvas layers for symbolic candle fluctuation, ocean currents, mahina illumination, ʻiwa depth, geometric lighting and cursor parallax. | Dark and ivory light modes were visually checked. A 390 px viewport showed no horizontal overflow, the CTA returned HTTP 200, and reduced motion kept the animation canvas unchanged. |
| High | Market Context counted indicators as positive, negative or neutral and could label a local recovery “mixed” or an established trend without broader equilibrium confirmation. | Added a pure market-intelligence model with short/medium/long trend, equilibrium, momentum acceleration, DMI, relative volume, volatility percentile, liquidity, swing structure, Ichimoku Chikou/future cloud, divergence, conditional scenarios and multi-timeframe alignment. | Recovery fixtures classify “Developing recovery”; unavailable values remain null. A live browser run rendered 10 dimensions, five timeframes, and verified Kraken order-book liquidity without desktop or mobile overflow. |
| High | A null medium-trend reference could reach `toFixed()`, and one failed timeframe could suppress all multi-timeframe results. | Added centralized null-safe formatting and `Promise.allSettled()` rendering for six independent timeframes. Missing or warming indicators remain unavailable. | Browser runtime showed six timeframe rows, projected levels, fingerprint and timeline with no `Cannot read properties of null` or console errors. |
| High | Regime classification allowed one condition or a raw absolute ATR comparison to dominate the interpretation. | Replaced it with independent direction, structure, equilibrium, momentum, acceleration, strength, participation, normalized ATR, realized-volatility and liquidity dimensions. ADX strength is continuous; volatility uses normalized ATR percentiles and compression duration. | Flat, missing-data, recovery and insufficient-history fixtures pass; full verification passes. |
| Medium | Conditional scenarios and equilibrium levels were not state-aware and historical condition similarity was absent. | Added ATR-proximity ordering, separate projected cloud values, recovery/continuation/exhaustion-aware scenarios, verified-history outcome distributions, recovery/drawdown summaries, and a transition timeline. | Live browser rendered 30-sample fingerprint data, 20 timeline transitions and two projected references without overflow at desktop or 390 px. |
| High | The archive dashboard only showed bar counts and date ranges, leaving missing intervals, stale series, provider failures and source discovery health opaque. | Added a Data Integrity Center backed by `/api/archive/integrity`, per-series gap detection, stale detection, provider catalog health, last monitor state and bounded gap details. | Unit tests verify missing-candle counts. The live endpoint returned three provider statuses and the browser rendered provider, gap, stale, and monitor panels without overflow. |
| High | Kraken catalog discovery could interpret `XBT` and `XDG` as different assets from the application’s `BTC` and `DOGE` symbols. | Added canonical Kraken legacy-symbol normalization and retained explicit fallback only for existing known Kraken pairs. | Regression assertions cover `XBT -> BTC` and `XDG -> DOGE`; live BTC research loaded 720 verified bars after the fix. |
| Medium | The Indicator Laboratory lacked transparent statistical diagnostics beyond the existing technical indicators. | Added Z-score, Hurst exponent, normalized entropy, efficiency ratio, realized volatility, least-squares regression, R² and anchored VWAP with warm-up and zero-denominator handling. | Deterministic straight and flat-market fixtures pass; live TX/BTC rows rendered values or `—` for insufficient Hurst scales. |
| Medium | The Market Context engine had no signature interactive synthesis view. | Added the radial Nalu Market Navigator driven exclusively by the calculated evidence dimensions, with selectable supporting observations and an explicit non-predictive disclaimer. | Ten nodes rendered; click selection updated evidence text, and desktop/mobile overflow checks passed. |
| Medium | The strategy laboratory reported limited trade metrics and could not reveal historical candles without exposing future bars. | Added deterministic prefix replay, speed/step controls, next-open fee/slippage assumptions, win rate, profit factor and expectancy. | Replay fixtures prove future bars are excluded; live replay advanced from 1/294 to 2/294, and a real TX backtest produced the expanded metrics. |
| High | Personal backups were export-only and no schema validation prevented malformed or oversized restore data from replacing local state. | Added versioned backup envelopes, size limits, schema checks, normalized field allowlists and confirmation-based restore. | Valid restore and version/malformed rejection fixtures pass; full build validation passes. |
| Medium | Cross-asset research compared only one asset against one benchmark and did not expose a common-date relationship matrix. | Added a five-asset correlation heatmap, rolling 30-day relative strength, source-attributed matched UTC dates, and independent request failure handling. | Deterministic perfect-correlation fixtures pass; live Kraken TX/BTC/ETH/SOL/XRP rendered 30 common dates, a 5×5 matrix, and relative strength without overflow. |
| Medium | The project had no explicit macro/intermarket provider boundary, making it possible for future UI work to imply unsupported economic data. | Added six source-attributed macro series contracts, server-side credential flags, `not-configured` observation responses and an Intermarket UI catalog. | Tests verify catalog and 503 empty-series responses. Browser review showed all six datasets explicitly unavailable without configured credentials. |
| High | Strategy reporting lacked out-of-sample stability analysis and Monte Carlo uncertainty diagnostics. | Added non-overlapping 60/20 walk-forward summaries and deterministic fixed-seed Monte Carlo resampling of realized trade returns, with explicit resampling limitations. | Walk-forward windows and deterministic result ordering are tested; `npm run verify` passes. |
| Medium | XRPL/NaluLF integration had no explicit data, privacy, or implementation boundary. | Added six validated XRPL contracts for DEX, AMM, exchange flows, large-account aggregation, issuance and network activity, with server-side configuration flags and no fabricated observations. | Contract and 503/400 tests pass; browser Intermarket UI displays all capabilities as unavailable until NaluLF is configured. |
| Medium | Liquidity analysis showed one isolated book snapshot without synchronized comparison or replenishment context. | Added source-specific snapshot metrics and explicit manual snapshot-to-snapshot depth, midpoint, spread and replenishment changes, while retaining non-executable impact limitations. | Unit fixtures verify depth changes and elapsed time; live browser comparison reported prior-snapshot timing and remained explicit that replenishment is not trade flow or intent. |
| Medium | Market Context retained obsolete positive/negative counting and duplicated regime code after the evidence engine was introduced. | Removed the legacy reporting branch so `MarketIntelligence` is the only regime/evidence source used by the workstation. | Full unit, route, build, and artifact verification passes after removal. |
| Medium | Workspace state and portfolio risk had limited presentation and no explicit save/restore mode, concentration, stress or fee-aware close workflow. | Added Analysis, Research, Replay and Risk workspace restoration; fee-aware unrealized/realized P/L, close-at-mark, HHI, largest-allocation, adverse stress and available correlation-pair reporting. | Browser tests restored Research and Replay modes and rendered six portfolio KPIs. |
| Medium | Strategy outcomes could not be exported with complete provenance and chart data had no accessible tabular equivalent. | Added JSON export after a completed run and an OHLCV chart-data dialog. | Live backtest enabled export and displayed validation metrics; browser chart-data dialog rendered 30 closed rows. |
| High | Alert checks used mixed closed/forming inputs, suppressed setup failures and stored no durable provenance for triggers or source errors. | Price and RSI alerts now use verified closed-candle metrics, persist trigger/check-error events with source and candle timestamp, suppress duplicate trigger events, and expose sampling limitations in the UI. | Isolated D1 tests cover alert CRUD, monitor execution and event arrays; all migrations validate. |

## Files changed

- `index.html` — new responsive Nalu Markets landing page, light/dark control,
  animated market/ocean visual, philosophy, and unobtrusive deployment notice.
- `web/index.html` — chart accessibility attributes and textual summary.
- `web/style.css` — screen-reader-only utility.
- `web/app.js` — keyboard chart inspection, chart summary updates, and VWAP
  terminology.
- `web/indicators.js` — UTC-session VWAP reset.
- `web/timeframes.js` — distinct-date coverage validation for calendar candles.
- `web/research.js` — clarified matched-span return labels.
- `worker/archive.js` — shared exchange pacing, retry/backoff, and lease status.
- `worker/router.js` — Kraken routing through the shared exchange fetch policy.
- `scripts/test.mjs` — VWAP-session and calendar-gap regression tests.
- `worker/archive.js` — Bitstamp daily-history collection and source-separated
  archive retrieval.
- `web/research.js` — Bitstamp archive selection and Bitstamp coverage display.
- `worker/router.js` — multi-venue catalog discovery, dynamic symbol
  validation, and pair resolution.
- `web/market.js` and `web/app.js` — persistent custom assets, verified market
  search, and automatic source selection.
- `index.html` — cinematic living-logo landing, evidence-led capability
  sections, dual themes, reduced-motion handling, and mobile layout.
- `web/intelligence.js` — pure evidence-synthesis model, closed-candle
  separation, regime classification, equilibrium levels, and scenario logic.
- `web/indicators.js` — +DI/-DI and undisplaced future Ichimoku spans.

Generated `dist/` and `worker/index.js` were rebuilt by the verification
command and remain deployment artifacts rather than manually maintained source.

## Test results

`npm run verify` completed successfully:

- Indicator, candle validation, duplicate handling, and API route tests passed.
- D1 migration, import/readback, alert CRUD, crossing, and UTC calendar tests
  passed.
- All-asset queue fairness, Coinbase window persistence, order-book,
  relative-performance, alternative-indicator, and impact-math tests passed.
- Market catalog discovery, dynamic venue validation, and non-default token
  Bitstamp readback tests passed.
- Standalone owner authentication, HTTPS enforcement, cross-origin mutation
  rejection, and cron binding checks passed.
- Production build and artifact validation passed.
- Landing-page checks passed at desktop and 390 px mobile widths in dark and
  light modes; the Canvas remained static under reduced-motion preference.
- Intelligence tests passed for developing recovery, closed-candle exclusion,
  insufficient history, future cloud evidence and directional indicators.

The local Worker was also started on port 4173 and the workstation successfully
loaded verified Kraken candles in a browser session.

## Verified data and implementation boundaries

- Source-specific Kraken, Coinbase, and Bitstamp paths remain separated.
- 745 USD market symbols were discovered in the live local validation run.
  Search results identify every available venue and never combine venue candles.
- Candles are validated, deduplicated, and sorted in the existing archive
  pipeline.
- Calendar aggregation explicitly marks incomplete date coverage as partial.
- The static Pages preview cannot provide `/api/*`, D1, scheduled tasks, or
  authenticated owner access. The landing disclosure states this limitation.
- Alerts are sampled by the hourly Worker schedule and more frequently while
  the owner workstation is visible. The UI already warns that notification may
  be delayed and brief crossings or gaps can be missed.
- Measured order-book impact remains an estimate and is not an executable quote.
- Backtests now apply configurable fee and slippage assumptions at entry and
  exit. They still exclude taxes and depth/latency-dependent fill guarantees.
- The Personal Navigator profile now provides a responsive overview compass,
  saved analytical workspaces, evidence-gated journal summaries, informational
  risk preferences, local cover artwork, active named watchlists, public
  Xaman/Bifrost XRPL address records, and selective schema-validated exports.
  Workspace switching changes market, timeframe, source, indicators and chart
  appearance without deleting positions, drawings or journal records.
- Profile Studio now uses one local state and backup schema for a full-card
  banner, independent profile image, non-destructive zoom/reposition/crop
  controls, banner filters and overlays, profile-specific typography, workspace
  typography, surfaces, density and button styling. Custom themes can be saved,
  updated, duplicated, exported and imported without replacing the established
  Hawaiian, seasonal, dark and light themes.
- Personal Navigator navigation is sectioned into a responsive collapsible
  sidebar and one active content surface. Search prioritizes the matching
  section's declared tags, so a wallet search opens Wallets rather than merely
  finding incidental text in another panel.
- The profile-picture fallback initials can be customized or hidden independently
  of the uploaded avatar. The selected visibility and initials remain included
  in validated profile backups and also update the top-level profile button.
- A separate main content-card image can be uploaded, reopened, cropped,
  optimized and removed without changing the banner, sidebar or global
  workstation/seasonal artwork. The image is positioned behind only the active
  lower Navigator card and includes a contrast overlay for readability.
- Each Overview dashboard card now owns an independent background image.
  Card headers expose edit and restore-surface controls; images are stored in
  IndexedDB and included in validated backup export/restore alongside the
  shared main-card image. The main-card overlay was reduced to keep its image
  visibly present while preserving contrast behind form controls.
- Card appearance now has a dedicated editor with cover/contain/smart/manual
  fitting, focal position, zoom, image filters, contrast overlay, typography,
  colors, border/surface/glass/glow effects, independent width and icons. Card
  styles can be copied, reset and validated with a readability-ratio notice.
- Dashboard layout editing adds full/half/third/compact choices, reusable
  presets, saved layouts, undo/redo/reset and Alt+Arrow keyboard movement and
  sizing. Additional watchlist, multi-timeframe and market-data-health widgets
  use only existing local or verified provider state.
- The profile system supports separate avatar, banner, active main-card, entire
  Profile-page and per-dashboard-card image layers. Legacy and new image refs
  are included in selective, standard and encrypted backups; deleting local
  profile data now clears IndexedDB image assets as well.
- Personal Navigator 3.0 separates View Mode from Edit Mode. Normal use hides
  permanent dashboard/card editing chrome; Edit Profile reveals image, badge,
  card, layout, and library controls. The oversized profile statistics strip is
  replaced by locally derived badges with per-badge visibility, ordering,
  icons, colors, border and shape options.
- Focus Mode can retain a persisted subset of Overview cards while suppressing
  decorative image/effect layers. Presentation Mode temporarily masks portfolio
  amounts, wallet records, journal records and sensitive badges without
  modifying their stored records. Leaving either mode restores the prior view.
- Image Library now inventories IndexedDB image assets, reports usage and
  supports safe removal or reassignment to banner, avatar, main card, full page
  or individual dashboard-card targets. Referenced-image deletion requires
  explicit confirmation and removes references atomically.
- Image editing now exposes fit and aspect-ratio choices alongside drag, zoom,
   rotation, filters and opacity. Available output ratios include 1:1, 4:3,
   3:2, 16:9 and 21:9, while Cover/Contain determine how the original aspect
   ratio fits the selected crop.
- Workspace presets now have validated, duplicate-safe JSON imports with a
  confirmation preview. Imported presets are added as inactive records and do
  not replace the current market, indicators, drawings or unrelated settings.
- Position plans retain planner equity, stop/target, fee and slippage
  assumptions. Portfolio P/L and realized P/L use those assumptions; Portfolio
  reports informational exposure and concentration warnings without claiming
  it can enforce limits on external venues.
- Watch-only wallet cards explicitly state that balance providers are not
  configured and copy only the public address. No wallet provider receives the
  address unless a future verified read-only integration is explicitly added.
- Market lookup now searches the complete Kraken/Coinbase/Bitstamp USD catalog
  with exact/prefix relevance ordering, pagination, venue filtering and
  keyboard Enter selection. Results expose chartable venue capabilities instead
  of implying every market is available through every provider.
- Dynamic Kraken assets now participate in REST ticker refresh and WebSocket
  ticker subscriptions. Saved custom assets retain venue metadata and reopen on
  the correct Kraken live or Coinbase/Bitstamp daily-history path after reload.
- Dynamic market results include cached CoinGecko thumbnail metadata. Built-in
  tokens continue using the established CoinMarketCap IDs; unknown or failed
  thumbnails fall back to deterministic, colored symbol initials. No token
  icon failure can block search, selection or chart loading.
- Full and selective profile backups remain available, with an optional
  encrypted export using local AES-256-GCM and PBKDF2-SHA-256 at 210,000
  iterations. Passwords are never persisted. Restore recognizes encrypted
  envelopes, decrypts in browser memory, validates the schema, and only then
  requests replacement confirmation.
- Profile images now use a local-only IndexedDB asset store. JPEG, PNG and WebP
  sources up to 25 MB are decoded with pixel/dimension guards, resized locally,
  iteratively compressed below 2 MB, and kept out of localStorage. HEIC/HEIF is
  accepted only when the current browser exposes a local decoder. Legacy
  Base64 profile images migrate to IndexedDB without replacement or network
  transmission.
- Banner and avatar editing share a non-destructive crop workspace with drag
  positioning, zoom, rotation, brightness, saturation, opacity and blur.
  Existing saved images can be reopened directly from IndexedDB; replacement
  commit uses a new asset key and preserves the previous asset if preview,
  optimization, or state persistence fails.
- Visual edits use a persisted snapshot: previewing does not write draft style
  values through unrelated saves, while Apply, Cancel, Undo and independent
  profile/workspace resets are explicit controls.
- Backup export embeds selected IndexedDB image assets as validated image data,
  and restoration writes them back to new IndexedDB records before replacing
  the local profile. Failed image restoration rolls back newly written assets.
- Navigator overview cards can be reordered, resized, collapsed, hidden and
  restored. Card layout is persisted and restored across browser sessions.
- Public wallet records are browser-local addresses only. Xaman and Bifrost
  Wallet XRPL records use conservative public-address checks and never request,
  persist or export seed phrases, private keys, recovery phrases or signatures.
  No verified wallet balance adapter is configured.

## Data-source limitations

External vendor coverage, pair availability, history start dates, and rate
limits are controlled by each exchange. The archive dashboard reports stored
coverage and queue state; “scanned” does not mean every requested date
contained a vendor candle. No missing rows were fabricated.

## Remaining risks and future verification

1. **Production cloud execution:** A live D1 database, Cloudflare secrets,
   scheduler, and production exchange traffic were not modified or exercised.
2. **Alert delivery:** Browser notification delivery and long-duration cron
   behavior require an isolated Cloudflare deployment test. No production
   alerts were created, modified, deleted, or triggered.
3. **Drawing and touch matrix:** Core drawing code is keyboard-addressable and
   reviewed, but every drawing tool still requires a full automated
   pointer/touch regression pass across desktop and mobile scales.
4. **Indicator references:** The test suite now covers more alignment and
   aggregation boundaries, but additional independent fixture sets should be
   used for every configurable indicator and period before making certification
   claims.
5. **Microstructure:** Liquidity comparison currently uses manual REST
   snapshots. Durable streaming deltas, historical depth, and trade-side
   absorption are not implemented.
6. **External adapters:** Macro and NaluLF interfaces are explicit contracts,
   not live integrations. Provider credentials and implemented transports are
   required before observations can appear.
7. **Accessibility:** The price chart now has a keyboard/text path; dedicated
   remaining canvas views still require broader automated accessibility
   coverage.
8. **Deployment structure:** This project is nested inside the outer Pages
   repository and its workflows are only recognized if the Nalu-Markets
   directory is deployed as its own repository root. See `docs/DEPLOYMENT.md`.
9. **Alert delivery:** Durable trigger provenance is now available, but browser
   push/email delivery acknowledgements and retries still require a production
   notification provider and Cloudflare acceptance test.
10. **Personal Navigator integrations:** Encrypted backups, avatar uploads,
    cross-device profile synchronization, enforced external trading limits and
    live read-only wallet balances are intentionally not represented as
    available. Wallet address format checks are not substitutes for checksum or
    network ownership verification.
11. **Profile test matrix:** Core browser rendering and interaction paths were
    checked in a live local preview. Full pointer/touch accessibility coverage,
    workspace visual baselines and encrypted backup flows remain outside the
    current automated suite.
12. **Profile Studio font availability:** Old English and elegant script
    selections use local operating-system font stacks and fall back to readable
    serif/cursive fonts. No remote font service is required.
13. **HEIC support:** HEIC/HEIF acceptance depends on the browser's
    `createImageBitmap` support. Unsupported devices receive an explicit local
    conversion message rather than a remote upload or fabricated preview.
14. **Local image persistence:** IndexedDB avoids localStorage Base64 pressure,
    but remains browser/profile-specific and is removed when browser site data
    is cleared. Backups remain the supported recovery path.

