# Nalu Markets

An owner-private technical-analysis and market-research workstation built
with vanilla HTML, CSS, and JavaScript. It uses a Cloudflare Worker and D1
database for same-origin market APIs, history, alerts, and scheduled
collection.

## Features

- Interactive candlestick, OHLC, line, area, hollow, baseline, and step charts
- Pan, zoom, editable drawings, comparisons, and technical indicators
- Kraken live/history data with separate Coinbase and Bitstamp archives
- Watchlist, scanner, portfolio, strategy laboratory, journal, and research
- Position planning, order-book analytics, CSV import, and cloud alerts
- Browser-local preferences with multiple visual themes

Live and historical market data is fetched after launch. A new database does
not contain prior records, alerts, credentials, drawings, or browser-local
preferences. Practice mode is clearly labeled simulated data.

## Repository layout

```text
.
|-- .github/workflows/     GitHub verification and deployment workflows
|-- docs/                  Setup and deployment guides
|-- drizzle/               D1 database migrations
|-- scripts/               Build, development, validation, and test tooling
|-- web/                   Frontend source and theme artwork
|-- worker/                API router, persistence, and authenticated entry point
|-- package.json           Project commands
|-- wrangler.toml.example  Safe deployment configuration template
`-- README.md
```

Generated `dist/`, `worker/index.js`, Wrangler state, local databases, local
environment files, and account-specific configuration are intentionally not
committed.

## Requirements

- Node.js 24 or newer
- Network access for market-data requests
- A Cloudflare account with Workers and D1 for a full deployment

The app has no runtime npm dependencies. Install the pinned development tools
with `npm ci` before running local verification or deployment commands.

## Run locally

```bash
npm ci
npm run verify
npm run dev
```

Open <http://localhost:4173>. The local server uses an in-memory database, so
archive and alert data resets when it stops. It does not run the production
hourly scheduler.

## Launch from GitHub

The repository root's GitHub Pages site links to a static preview of the
frontend. Select practice mode to explore simulated chart data. The full
application cannot run on GitHub Pages because Pages cannot provide the
required `/api/*` routes, D1 database, or scheduled jobs; the preview also
does not have the Worker's owner authentication.

The included workflows are in this project's `.github/workflows/` directory.
GitHub recognizes them only when this project is the repository root, not
while it is nested inside Nalu-TA. See [Deployment](docs/DEPLOYMENT.md) for
Cloudflare setup and local Wrangler deployment.

## Development commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Build the embedded Worker and start localhost on port 4173 |
| `npm test` | Run regression and standalone Worker tests |
| `npm run build` | Produce the deployable `dist/` directory |
| `npm run validate` | Validate the generated deployment artifact |
| `npm run verify` | Run test, build, and validation in order |
| `npm run deploy` | Deploy using a configured local `wrangler.toml` |

## Technical documentation

- [Calculation reference](docs/FORMULAS.md)
- [Data provenance](docs/DATA-PROVENANCE.md)
- [Configuration boundaries](docs/CONFIGURATION.md)
- [Technical audit](docs/TECHNICAL-AUDIT.md)

## Publishing to GitHub

Create an empty GitHub repository, then run from this project root:

```bash
git init
git add .
git commit -m "Initialize Nalu Markets"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/Nalu-Markets.git
git push -u origin main
```

Replace the example URL with the new repository URL. Never commit secrets,
database contents, `.dev.vars`, or `wrangler.toml`.

## Important boundaries

- This is an analytical tool and does not place trades.
- Order-book impact and volume metrics are estimates, not executable quotes.
- Historical vendor gaps, unsupported pairs, and rate limits are possible.
- The standalone Worker is designed for one private owner, not multi-user use.
