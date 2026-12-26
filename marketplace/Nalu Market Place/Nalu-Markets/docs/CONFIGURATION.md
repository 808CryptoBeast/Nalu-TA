# Configuration and Deployment Boundaries

## Local development

Run:

```text
npm ci
npm run verify
npm run dev
```

The local Worker uses an in-memory D1-compatible database and public Kraken,
Coinbase, and Bitstamp endpoints. Data resets when the local server stops.

## Cloudflare

Use `wrangler.toml.example` to configure the D1 database. Owner credentials
remain Worker secrets and must never be included in frontend code.

Optional future provider bindings:

- `MACRO_DATA_URL`
- `MACRO_DATA_TOKEN`
- `NALULF_BASE_URL`
- `NALULF_TOKEN`

The bindings intentionally do not produce observations until a validated
transport is implemented. No token may be exposed to the browser.

## Static preview

GitHub Pages supports the landing page and frontend UI only. Market APIs,
alerts, D1 storage, scheduled work, and owner authentication require the local
Worker or Cloudflare deployment.
