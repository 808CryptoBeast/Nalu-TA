# Data Provenance

Nalu Markets keeps exchange-specific series separate.

## Supported sources

- Kraken: live/public OHLC, ticker, WebSocket ticker/OHLC, order-book snapshots.
- Coinbase: daily historical USD windows.
- Bitstamp: daily historical USD windows.
- Imported Kraken archive: explicitly labeled `kraken-import`.
- Local practice: explicitly simulated and never treated as production data.
- Macro and XRPL/NaluLF: contract-only until server-side provider configuration
  is installed and validated.

## Required attribution

Each analytical view exposes or preserves the source, timeframe, UTC timestamp,
closed/forming state, and freshness. Historical gaps are detected between
stored timestamps but do not prove that an unavailable vendor candle existed.

## No blending rule

Candles from Kraken, Coinbase, Bitstamp, and imports are not merged into a
single exchange-specific series. Comparison views align timestamps while
preserving each series' venue.

## Current limitations

- Static GitHub Pages cannot run API, D1, or scheduled jobs.
- Kraken order-book comparisons are manual snapshots, not persisted streaming
  depth.
- Macro and NaluLF observations are unavailable until provider credentials and
  transport are configured.
- Causal, manipulative, or institutional interpretation is not inferred from
  order cancellation or large-order activity.
