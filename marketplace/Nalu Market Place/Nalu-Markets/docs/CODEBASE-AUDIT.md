# Nalu Markets Codebase Audit

## Scope and baseline

The audit covered browser source, Worker sources, migrations, build/deployment
scripts, dependencies, assets, references, automated tests and the rendered UI.
The pre-change verification baseline passed, and the worktree intentionally
contained unrelated user changes.

## Verified improvements

### Runtime and performance

- Coalesced identical in-flight `Market.history()` requests so concurrent chart,
  research and multi-timeframe callers share one network response.
- Avoided a duplicate research request when primary asset and benchmark are the
  same.
- Added a 64-symbol/2 KB cap to `/api/tickers`, preventing unbounded upstream
  resolution work.
- Kept alternate-venue history separate and retained closed-candle provenance.
- Alert monitoring now evaluates newly completed samples since the last check,
  allowing transient threshold crossings inside the 1-minute response window to
  be recorded before a scheduled run returns.
- Added a local diagnostics panel and `NaluDiagnostics.snapshot()` for chart
  frame duration, calculation duration, cache hits, active indicator count and
  subscription status.

### Shared analytical infrastructure

- Added a versioned registry for all 21 current indicators. Registry records
  define category, methodology, warm-up, required data, outputs, visualization
  and consensus eligibility.
- Indicator selector groups and names now derive from the registry.
- Consensus groups correlated indicators by independent dimensions, so several
  moving averages cannot outweigh momentum, structure or participation simply
  through count.
- Volatility magnitude, raw volume and unavailable/timeframe-incompatible
  references are excluded transparently from directional consensus.
- Context exposes agreement, independent dimension coverage, conflicts and
  exclusion reasons without presenting the result as a future-price
  probability.
- Added deterministic tests for registry validation, grouped consensus and
  non-directional exclusions.

### Regime evolution and analog research

- Regime transitions now record duration, prior regime, source evidence and
  contributing dimensions.
- Historical fingerprint matches expose similarity, evidence snapshot, 5/20
  bar outcomes and adverse/favorable excursions.
- Analog selection is non-overlapping at the 20-bar horizon, reducing
  double-counting of one underlying outcome.
- Regime and analog rows navigate the main chart to their historical timestamp.
- Forward outcomes remain explicitly descriptive and are not included in
  similarity matching.

### Hypothesis and evidence invalidation

- Added local-first research hypotheses to the Journal workspace with asset,
  timeframe, expected direction, supporting dimension and invalidation
  dimension.
- Preserves an immutable original statement and supporting/contradictory/
  invalidation notes.
- Statement revisions create append-only version records.
- New closed-candle Market Context evidence automatically appends point-in-time
  evaluations for matching active asset/timeframe records.
- Hypotheses classify evidence as supported, contradicted, monitoring,
  invalidated or unavailable using the same core Context dimensions.
- Evaluation snapshots retain source, received time, closed timestamp, regime,
  and dimension evidence for later inspection.
- Hypotheses can open their chart, export their findings into the existing
  journal, or be independently deleted.

### Point-in-time replay synchronization

- Historical replay now recomputes registered indicator arrays and Market
  Context from only the visible candle prefix.
- Replay displays the regime, core dimensions, initialization coverage and
  hidden-future count alongside the chart.
- Matching hypotheses are evaluated as preview-only observations at the replay
  timestamp and never mutate live evidence history.
- A deterministic no-look-ahead fixture verifies that future candles are absent
  from each replay snapshot.

### Registry-driven strategy laboratory

- Added visual entry and exit rule groups powered by outputs declared in the
  shared indicator registry.
- Supports AND/OR grouping, thresholds, crossovers, closed-candle evaluation
  and next-open execution.
- Strategy definitions are browser-local, versioned and schema-validated.
- Simulations include configurable balance, fee and slippage assumptions and
  reuse walk-forward/Monte Carlo reporting and result export.
- The builder is research-only; no automatic trading or production alert
  modification is connected.

### Integrity and reliability

- Added a duplicate static-ID/reference audit. It found and fixed a collision
  between the Data Integrity status and historical-import status
  (`archiveImportStatus` is now distinct).
- Added tests for concurrent history coalescing, transient alert crossing,
  ticker request limits and token icon metadata.
- Added credential-pattern checks for source files.
- Confirmed generated Worker embedding and all referenced bundled assets.

### UI and accessibility

- Browser smoke checks covered Workstation, Scanner, Research, Portfolio,
  Strategy Lab, Journal and Profile with no runtime application errors.
- Chart/profile rendered with zero horizontal overflow at 320, 375, 390, 430,
  768, 1024, 1280, 1440 and 1920 CSS pixels.
- Duplicate runtime IDs were checked and removed.
- The top-right profile avatar now hydrates from IndexedDB and displays a
  fixed-size 39px image/initials fallback.

### Dependencies and security

- `npm audit` reported **0 vulnerabilities**.
- Production dependencies: **0**.
- Development dependency: Wrangler plus its transitive packages.
- No source credential material was detected by the new audit.
- The standalone Worker remains the required authenticated deployment entry.

## Files modified

- `web/market.js`: in-flight history coalescing.
- `web/research.js`: duplicate same-symbol history prevention.
- `web/app.js`: DOM status conflict fix and IndexedDB header-avatar hydration.
- `web/style.css`: fixed-size, image-safe top-right avatar.
- `worker/archive.js`: transient completed-candle alert scan.
- `worker/router.js`: bounded ticker request validation.
- `scripts/test.mjs`: regression fixtures for the fixes above.
- `scripts/audit-sources.mjs`: repeatable reference/ID/credential audit.
- `package.json`: adds `npm run audit` to `npm run verify`.
- `docs/ARCHITECTURE.md`: source/generated architecture map.

## Files removed

No tracked source files or assets were removed. The audit verified that all
branding/theme assets, migrations, scripts and Worker files are referenced by
runtime, build or deployment workflows. Generated `dist/` and
`worker/index.js` are intentionally recreated rather than maintained by hand.

## Tests executed

- `npm run verify`
- `npm run audit`
- `npm audit --json`
- Browser page smoke test across all main pages
- Runtime duplicate-ID check
- Responsive chart/profile checks at 9 viewport sizes
- Header avatar persistence/image-dimension check

Result: all automated tests and artifact validation passed. No application
console exceptions were observed in the final smoke pass. The Node process
running verification is Node 22 in this environment, while the repository
declares Node 24+, so production validation should also run on Node 24.

## Remaining limitations

1. Production D1 ID and owner secrets must be configured outside the example
   template. The checked-in example cannot prove a deployment is provisioned.
2. Hourly monitoring still depends on the response retaining enough completed
   1-minute bars; outages longer than the available Kraken window can miss
   crossings. A shorter cron interval would be stronger.
3. XRPL wallet balances and some macro/economic providers remain intentionally
   unconfigured contracts rather than fabricated observations.
4. `web/app.js` and `web/style.css` are large evolved integration files. They
   are now documented and source-audited, but a future mechanical split should
   occur only with broader module-level tests.
5. Physical Android/iOS and installed-PWA testing was not available. Responsive
   browser testing does not replace those devices.

## Recovery and rollback

- Do not edit `worker/index.js` or `dist/`; regenerate them with
  `npm run build`.
- To rollback a code change, revert only its source commit and rerun
  `npm run verify`.
- Local images and profile records remain in localStorage/IndexedDB; standard
  code rollback does not delete them.
- Use an exported encrypted/plain profile backup before restoring older code
  across schema-changing releases.
- The original pre-audit application remained available through git history;
  no production alert, user profile, D1 record or image was deleted by the
  audit.
