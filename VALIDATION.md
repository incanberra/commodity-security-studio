# Validation record

Validated on 8 October 2026 (Australia/Sydney).

- IMF metadata and CSV API requests succeeded. The retrieved data contain annual, quarterly and monthly frequencies; monthly is the highest available. All 44 curated series have monthly observations through September 2026.
- The verified snapshot contains 16,507 finite, unique monthly observations.
- All 14 Node tests passed: common-base indexing, calendar YoY/MoM, missing-month gaps, unit checks, smoothing, CSV quoting and scale, global monthly filtering, snapshot integrity, all five preset exports, escaped text, log/custom axes, API fallback, endpoint/method checks and restricted-cache live refresh.
- The local browser fetched live IMF data successfully and reported its retrieval date.
- An actual browser-generated PNG download was verified as 2400 × 1350 pixels with 299.9994 dpi metadata (PNG's integer pixels-per-metre representation of 300 dpi).
- Original-price food charts rendered correctly. A mixed-unit energy chart was blocked with an explanatory message.
- Strategic metal comparisons, 3-month trailing smoothing, dark theme, 4:3 format and browser-local saved chart settings were exercised.
- CSV download produced 305 chart rows across five selected series. Recipe export and import restored the chart's selection, theme, format and smoothing. The mobile layout had matching document and scroll widths, with no horizontal overflow.
- Initial hosted testing identified a Sites restriction on Cloudflare's default cache. Public IMF observations now use an isolate-memory cache for up to six hours; forced refresh bypasses it and isolate restarts retrieve fresh data. A regression test simulates the forbidden default cache and verifies successful live retrieval and refresh bypass.
- Visual review identified and corrected spacing between the horizontal axis and source footer. Dark-theme default line colours were adjusted for contrast. Series order now follows the user's selection consistently in the chart and colour controls.

The tests validate calculations and rendering behavior, not the accuracy of IMF source observations or benchmark representativeness. Specialist price units needing reconciliation are deliberately exposed as IMF indices. Snapshot fallback is explicitly labelled.

## Selectable event markers update

- Expanded to 15 events with primary-source links and monthly reference dates.
- All 17 tests pass, including individual event filtering, range boundaries, legacy recipe defaults, empty choices and layout in all three export formats.
- Browser testing verified Select in range, individual removal and a three-event PNG download at 2400 × 1350 pixels. Selected dates and the numbered key appear in the export.
- Event choices are included in existing saved-chart and recipe settings.

## Five-event catalogue update

- Reduced choices to China joins WTO, Lehman Brothers collapse, COVID-19 pandemic, Russia invades Ukraine and US attacks Iran.
- The Iran marker is February 2026, the launch of Operation Epic Fury on 28 February, confirmed by CENTCOM’s official release on DVIDS and selected by the user.
- All 17 checks passed. Tests cover removal of unsupported event IDs from older recipes, event filtering and dated keys in all export formats.
- Local browser verification showed exactly five choices, five markers for the full date range, and four markers after deselecting US attacks Iran.

## Direct event labels update

- Replaced numbered event markers and the lower event key with vertical names directly beside each dashed line. Long names wrap; close labels can switch sides or move down to avoid overlap.
- All 17 checks passed, including labels within plot bounds, non-overlap and removal of event numbering in each export format.
- Browser verification and an actual 2400 × 1350 PNG download showed all five event names beside their lines across the full available energy date range.
