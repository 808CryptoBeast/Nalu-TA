import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const entry=await import('../dist/server/standalone.js');
assert.equal(typeof entry.default.fetch,'function');
assert.equal(typeof entry.default.scheduled,'function');
assert.match(await readFile(new URL('../dist/drizzle/0000_market_archive.sql',import.meta.url),'utf8'),/market_candles/);
assert.match(await readFile(new URL('../dist/drizzle/0001_backfill_queue.sql',import.meta.url),'utf8'),/history_backfill/);
assert.match(await readFile(new URL('../dist/drizzle/0002_alert_history.sql',import.meta.url),'utf8'),/market_alert_events/);
console.log('Standalone Worker and all database migrations validated.');
