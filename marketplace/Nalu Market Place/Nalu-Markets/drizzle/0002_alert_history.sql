CREATE TABLE IF NOT EXISTS market_alert_events (
  id TEXT PRIMARY KEY,
  alert_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  at INTEGER NOT NULL,
  previous REAL,
  observed REAL,
  threshold REAL NOT NULL,
  source TEXT NOT NULL,
  candle_at INTEGER,
  interval INTEGER,
  detail TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS market_alert_events_trigger_once
  ON market_alert_events(alert_id, event_type)
  WHERE event_type = 'triggered';

CREATE INDEX IF NOT EXISTS market_alert_events_recent
  ON market_alert_events(alert_id, at DESC);
