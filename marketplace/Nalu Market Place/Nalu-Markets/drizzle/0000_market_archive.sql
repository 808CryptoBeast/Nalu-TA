CREATE TABLE market_candles (
  venue TEXT NOT NULL,
  symbol TEXT NOT NULL,
  interval INTEGER NOT NULL,
  t INTEGER NOT NULL,
  o REAL NOT NULL,
  h REAL NOT NULL,
  l REAL NOT NULL,
  c REAL NOT NULL,
  v REAL NOT NULL,
  w REAL,
  trades INTEGER,
  PRIMARY KEY (venue,symbol,interval,t)
);
--> statement-breakpoint
CREATE TABLE market_alerts (
  id TEXT PRIMARY KEY,
  asset TEXT NOT NULL,
  condition TEXT NOT NULL,
  threshold REAL NOT NULL,
  created INTEGER NOT NULL,
  previous REAL,
  checked INTEGER,
  fired INTEGER,
  fired_value REAL
);
--> statement-breakpoint
CREATE TABLE monitor_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
