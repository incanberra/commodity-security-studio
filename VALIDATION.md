# Validation record

Implementation review: 21 October 2026 (Australia/Sydney).

## Observed results

- 32 unit and regression tests passed.
- 27 browser tests passed across desktop, tablet and phone viewports.
- Formatting checks passed.
- Build and packaged artifact validation passed, including the snapshot endpoint and all 11 browser asset routes.
- The final local Chrome preview successfully retrieved live IMF observations. Tablet and phone layouts were visually inspected.

## Automated coverage

The unit/regression suite covers:

- Exact calendar YoY/MoM, common-base indexing, unit compatibility and missing-data gaps.
- Consecutive-month smoothing, BOM/quoted CSV fields, required schema and finite exponent scaling.
- Bundled snapshot integrity and curated benchmark coverage.
- API success followed by failure retaining the exact dataset and retrieval timestamp.
- Rejection of truncated or older history; acceptance of legitimate value revisions and small gaps.
- Isolate-memory cache, forced refresh and concurrent request coalescing without platform default-cache access.
- Explicit origin/refresh state, HTTP method handling and bodyless HEAD responses.
- Follow-latest dates, fixed custom windows and derived range-button state.
- Legacy recipe/save migration and distinct IDs for same-title charts.
- Frozen briefing round trips, invalid observation rejection and protection against background replacement.
- Custom-axis disclosures in SVG and audit CSV.
- Full notation editing and hiding, automatic regeneration, escaped SVG text, audit CSV provenance, saved settings and frozen-briefing round trips, and compatibility with older citation-only recipes.
- Publication presets, measured text wrapping, event labels/key/line modes and PNG physical-resolution metadata.
- Descriptive endpoint/peak comparisons with undefined ratios omitted.

The browser suite exercises desktop (1365 × 1000), tablet (1024 × 900) and phone (390 × 844):

- Consecutive keyboard commodity selection, event focus and arrow-key editor tabs.
- Relative date updates and preservation of custom ranges.
- Invalid-to-valid bounds editing with last-valid preview preservation.
- Mixed-unit recovery, separate saves, explicit updates and removal undo.
- Actual PNG/SVG/frozen-briefing downloads; PNG dimensions and physical-resolution metadata are checked from the downloaded bytes.
- Full multiline notation editing, saved-chart reopening, SVG/frozen export retention, clearing and automatic restoration on all three screen sizes.
- Frozen import/return-to-current-data, settings import, unbroken-title SVG bounds.
- Page overflow, desktop editor placement, mobile drawer and Escape/focus return.
- Whole-chart viewport fitting, visible enlarge/fit transitions, scroll-position reset, portrait formats and window resizing, including wide/short screens. Export dimensions remain unchanged.
- Review screenshots and failure traces.

GitHub Actions runs formatting, unit/regression tests, build/artifact validation and browser tests.

## Scope and limitations

Browser tests mock IMF responses so they remain deterministic. Worker tests exercise realistic full-history CSV fixtures derived from the verified bundle, alongside explicitly simulated failures and newer months. They do not verify the factual accuracy of IMF observations.

The local browser preview is also checked against the live IMF connection when available. This is not a guarantee of future upstream availability. The hosted release must be published separately through the private Sites workflow.

Coverage validation permits up to 5% loss of known monthly observations and rejects a series endpoint moving backwards. A larger legitimate source revision requires deliberate review.

Frozen briefings preserve data and settings, not an executable copy of an old renderer. The originating app version is recorded; rendering can change with future application versions. Preserve an exported PNG/SVG alongside the bundle for the exact issued appearance.

No automatic price-based supply-security score or causal attribution is produced.
