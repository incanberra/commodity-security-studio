# Commodity Security Studio

A private consulting chart studio for economic security analysis, using the IMF Primary Commodity Price System API. Includes 44 curated energy, food, fertiliser, industrial/strategic metal, specialist mineral and sector benchmarks. Uses monthly observations, the highest frequency found in PCPS 9.0.0.

Live app: https://commodity-security-studio.incanberra.chatgpt.site

See [QUICKSTART.md](QUICKSTART.md) for a nontechnical user guide.

## Features

- Five briefing presets; searchable selection of up to six commodities.
- Original prices / IMF indices, common-base indexed comparisons, exact calendar year-on-year and month-on-month changes.
- Optional trailing averages, custom titles/subtitles/notes/credit, themes, per-series colours, monochrome patterns, serif typography, event markers and axis controls.
- PNG exports at 1200–6000 pixels with 300 dpi metadata, source notes, observation/retrieval dates and transformation notes. 16:9, 4:3 and square formats.
- CSV audit exports, browser-local saved settings, portable JSON recipes.
- Server-side IMF connection, up to six-hour isolate-memory cache, explicit refresh, labelled verified snapshot fallback. Isolate restarts retrieve fresh data.
- Accessible controls, responsive interface and in-app methodology.

## Run and verify

Requires Node.js 20 or later. No packages or API keys needed.

```text
npm run dev
npm test
npm run build
npm run validate
```

The local preview runs at http://127.0.0.1:4173. Source is in `src/` and `worker/index.js`. The cross-platform build embeds all browser assets and the verified snapshot into the self-contained Sites Worker at `dist/server/index.js`.

## Data provenance

IMF dataflow `IMF.RES:PCPS(9.0.0)`; global area `G001`; monthly frequency `M`. Standard commodities use `USD` observations in benchmark-specific units; specialist minerals and aggregate indices use `INDEX`. SDMX CSV accepts `application/vnd.sdmx.data+csv;version=2.0`. A successful IMF refresh must cover every curated series before replacing the snapshot.

Initial verified snapshot: 16,507 monthly observations in 44 series, retrieved 7 October 2026 UTC, with latest observations in September 2026. The bundled snapshot records the exact retrieval timestamp and source URL. Monthly values are averaged by the IMF; this app does not fabricate daily observations. `startPeriod` was not applied by the tested endpoint, so date filtering happens locally.

The API metadata includes series without observations, such as gasoline and heating oil. These were excluded. Cobalt's API price label appears inconsistent with its published levels; lithium, rare earth carbonate, chromium and vanadium omit an explicit price unit. Those five series are available using IMF indices only. This choice is documented in the interface. No unit conversion is inferred from price levels.

To replace the bundled snapshot with a newly downloaded IMF SDMX CSV:

```text
node scripts/import-snapshot.mjs <absolute-path-to-IMF-CSV>
```

This validates coverage and preserves the CSV file's modification time as the retrieval time. Only run against a fresh, unchanged download; live responses use the actual server retrieval time.

## Hosting and repository

The Sites project identity is persisted in `.openai/hosting.json`. Publish through the Sites source helper and private deployment workflow. The helper creates a Git source repository and pushes the exact tested source commit before packaging. Never commit credentials. Build output and local QA artifacts are ignored.

The app has no third-party runtime dependencies, tracking scripts, external fonts or browser-side API secrets. Saved settings are browser-local; downloads are generated on the user's device. The Site remains private unless its owner explicitly changes access.

## Validation

Node tests check calendar transformations, missing-data gaps, common indexing, unit compatibility, consecutive-month smoothing, CSV quoting/scaling, snapshot integrity, source-labelled exports, logarithmic and custom axes, method rejection and failed-API fallback. Browser QA checks the actual PNG download and interface controls. See `VALIDATION.md` for observed results.
