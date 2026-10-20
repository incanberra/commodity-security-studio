# Commodity Security Studio

A private consulting chart studio for economic security analysis using monthly IMF Primary Commodity Price System observations. Includes 44 curated energy, food, fertiliser, industrial/strategic metal, specialist mineral and sector benchmarks.

Live app: https://commodity-security-studio.incanberra.chatgpt.site

See [QUICKSTART.md](QUICKSTART.md) for the user guide.

## Charting and editing

- Searchable commodity catalogue, five briefing presets and up to six series.
- Series / Data / Design / Export editor beside the preview on desktop and tablet; accessible editor drawer on phones.
- Selected-series chips with line colours, removal and ordering controls.
- Original units, common-base comparisons and exact calendar YoY/MoM changes.
- Optional 3/12-month trailing averages, descriptive endpoint comparisons, source details, custom notes, themes and palettes.
- Five sourced event markers with vertical names, a compact numbered key or marker lines.
- Follow-latest date ranges or fixed historical windows; range buttons reflect the actual dates.
- Field-specific validation preserves the last valid preview, with exports paused until corrections are complete.

## Publication and reproducibility

- Report presets: 160 mm wide (2400 px, 4:3) and 85 mm column (1200 px, portrait).
- Presentation preset: 280 mm wide (3300 px, 16:9); custom widths from 85–320 mm and 1200–6000 px.
- Axes are 9 pt and source notes 7.5 pt at the selected physical width. Place exports at that width to preserve legibility.
- PNG resolution metadata encodes the selected print width. SVG has physical millimetre dimensions and vector text/lines.
- Exports include source, observation and retrieval dates, transformations and any custom-axis clipping disclosure.
- Edit Source notation in the Design tab to customise the entire footer, including citation, observation/retrieval dates, data origin and calculation notes. Clear it to hide the block, or choose Use automatic notation to restore text that follows the current chart and data. Custom text stays fixed. Saved charts, settings recipes, frozen briefings and audit CSV retain the notation; underlying audit provenance remains attached. Earlier citation-only settings remain compatible.
- Audit CSV includes raw/displayed values, units, provenance, scale/bounds, clipping state and app version.
- Settings recipes use current data when reopened. Frozen briefing JSON includes exact selected-series observations (including history), settings, provenance and app/schema versions.
- Frozen data stay locked until the user explicitly returns to current IMF observations. Only included benchmarks can be selected.
- Browser-local saves use unique IDs; Save new copy and Update saved chart are separate. Removal has undo. Legacy recipes and saves migrate automatically.

## Run and verify

Requires Node.js 20 or later. The production app has no third-party runtime dependencies or API keys. Development dependencies are limited to formatting and browser testing.

```text
npm ci
npm run dev
npm test
npm run build
npm run validate
npm run format:check
npx playwright install chromium
npm run test:browser
```

The local preview defaults to http://127.0.0.1:4173. Set STUDIO_PORT to use another port. Browser tests use a dedicated server on port 4188 and deterministic mocked IMF responses, across desktop, tablet and phone viewports. CI runs formatting, unit/regression tests, build validation and browser tests.

## Data continuity and provenance

IMF dataflow IMF.RES:PCPS(9.0.0); global area G001; monthly frequency M. Standard commodities use USD observations in benchmark-specific units; specialist minerals and aggregate indices use INDEX.

The server validates schema and finite scaled values. Before replacing known data, each curated series must retain at least 95% of its known monthly history and must not move its latest observation backwards. This allows small gaps and revisions while rejecting material unexplained truncation. Rejections retain previous data and report refresh failure. A major legitimate IMF history revision requires review and an intentional snapshot/code update.

Successful data are cached in isolate memory for up to six hours. Concurrent requests share an upstream request; explicit refresh bypasses the age check. An isolate restart starts with the bundled snapshot. A failed request retains the last successful dataset and its original retrieval timestamp; the bundle is used when no newer server data are available. The browser also refuses a response that materially loses its known history.

Data origin (API, bundle or frozen briefing), refresh status, retrieval date and coverage are separate fields. No failure relabels retained API observations as a bundled snapshot.

Initial bundle: 16,507 monthly observations in 44 series, retrieved 7 October 2026 UTC, latest September 2026. Monthly values are averaged by the IMF. Date filtering happens locally.

Gasoline and heating oil metadata had no observations and are excluded. Cobalt's API price label appears inconsistent with published levels; lithium, rare earth carbonate, chromium and vanadium omit explicit price units. These five series are available as IMF indices only; no unit conversion is inferred from price levels.

To replace the bundle with a fresh unchanged IMF SDMX CSV:

```text
node scripts/import-snapshot.mjs <absolute-path-to-IMF-CSV>
```

Import validates coverage against the current bundle and preserves the file modification time as the retrieval timestamp.

## Hosting

The build embeds browser assets and the snapshot into dist/server/index.js. Hosting identity remains in .openai/hosting.json. Publish through the Sites workflow; never commit credentials or build output.

The app has no third-party runtime scripts, tracking, external fonts or browser-side secrets. Local saves and generated downloads stay on the user's device. Hosted access control is provided by the private Sites project, not by the Worker security headers alone.

See [VALIDATION.md](VALIDATION.md) for validation scope and limitations.
