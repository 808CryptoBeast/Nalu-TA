# Calculation Reference

All analytical values use validated finite inputs. Missing or insufficient data
remain unavailable rather than being replaced with zero.

## Shared indicators

- EMA: Wilder-independent exponential smoothing with `2 / (period + 1)`,
  initialized by an SMA seed.
- RSI: Wilder's 14-period average gain/loss smoothing.
- MFI: positive and negative typical-price money flow over the period.
- MACD: EMA 12 minus EMA 26; signal is EMA 9 of MACD.
- ATR and DMI: Wilder smoothing of true range and directional movement.
- Ichimoku: 9/26/52 midpoints with leading spans displaced 26 bars. Chikou is
  compared to the price 26 bars earlier.
- VWAP: session volume-weighted price using exchange VWAP when available,
  otherwise typical OHLC price.

## Statistical laboratory

- Z-score: `(latest close - sample mean) / sample standard deviation`.
- Entropy: normalized Shannon entropy of close-price bins.
- Hurst exponent: slope of log rescaled range against log window size across
  multiple non-overlapping scales.
- Efficiency ratio: absolute net change divided by the sum of absolute changes.
- Realized volatility: sample standard deviation of log returns, annualized on a
  365-day scale.
- Regression slope/R²: ordinary least-squares close-price trend.
- Anchored VWAP: typical/VWAP-price notional divided by volume in the selected
  closed-candle window.

## Evidence synthesis

- Normalized ATR: `ATR / close × 100`.
- Trend strength: `max(0, min(1, (ADX - 15) / 25))`.
- Relative volume: current volume divided by the prior 20 closed-candle mean.
- ATR distance: `(price - reference) / ATR`.
- Relative strength: normalized asset performance divided by normalized
  benchmark performance, minus one.
- Historical fingerprints describe verified loaded samples and are not
  probabilities or forecasts.
- Historical analogs are ranked by normalized state distance and filtered so
  selected samples are at least 20 bars apart. Matching never uses forward
  outcomes; outcomes are attached only after the historical match is selected.
- Analogs report 5-bar and 20-bar returns, maximum adverse excursion, maximum
  favorable excursion and observed recovery without claiming predictive value.
- Regime transitions are classified with the same point-in-time inputs as the
  live regime. Duration, prior regime and transition contributors are derived
  from the classification sequence without future candles.

## Consensus and registry

- Each registered indicator declares a calculation version, required fields,
  warm-up, outputs, visualization type and consensus dimension.
- Directional consensus is calculated after grouping indicators by independent
  dimension. Multiple moving averages contribute to one trend dimension rather
  than separate votes.
- Per-dimension direction is the mean of bounded eligible indicator values.
  Values within ±0.20 are treated as neutral.
- Agreement is the largest share of bullish or bearish dimensions among
  directional dimensions. It is evidence agreement, not a future-price
  probability.
- Unavailable, uninitialized, timeframe-incompatible and non-directional
  measurements are explicitly excluded with a reason.
- Contradictions are reported when independent dimensions have opposing
  directional values exceeding the neutral threshold.

## Strategy testing

- Crossover signals are established on prior completed candles and filled at
  the next candle open.
- Entry and exit include configured symmetric fee and slippage.
- Monte Carlo resamples observed closed-trade returns with a fixed seed.
- Walk-forward uses separate training and validation windows without parameter
  optimization in the current fixed-parameter EMA strategy.
