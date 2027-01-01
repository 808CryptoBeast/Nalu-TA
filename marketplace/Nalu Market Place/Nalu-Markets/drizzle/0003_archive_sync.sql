CREATE TABLE IF NOT EXISTS archive_sync (
  provider TEXT NOT NULL,
  symbol TEXT NOT NULL,
  interval INTEGER NOT NULL,
  cursor INTEGER,
  last_attempt INTEGER NOT NULL DEFAULT 0,
  last_success INTEGER,
  last_received INTEGER,
  last_validated INTEGER,
  last_stored INTEGER,
  contiguous_from INTEGER,
  retry_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'queued',
  error TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (provider,symbol,interval)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS archive_sync_due
ON archive_sync(status,lease_until,last_success,provider,symbol,interval);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS archive_revisions (
  provider TEXT NOT NULL,
  symbol TEXT NOT NULL,
  interval INTEGER NOT NULL,
  t INTEGER NOT NULL,
  previous_hash TEXT,
  current_hash TEXT NOT NULL,
  revised_at INTEGER NOT NULL,
  reason TEXT NOT NULL,
  PRIMARY KEY (provider,symbol,interval,t,revised_at)
);
