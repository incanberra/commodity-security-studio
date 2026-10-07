# Validation record

Validated on 8 October 2026 (Australia/Sydney).

- IMF metadata and CSV API requests succeeded. The retrieved data contain annual, quarterly and monthly frequencies; monthly is the highest available. All 44 curated series have monthly observations through September 2026.
- The verified snapshot contains 16,507 finite, unique monthly observations.
- All 13 Node tests passed: common-base indexing, calendar YoY/MoM, missing-month gaps, unit checks, smoothing, CSV quoting and scale, global monthly filtering, snapshot integrity, all five preset exports, escaped text, log/custom axes, API fallback, endpoint/method checks.
- The local browser fetched live IMF data successfully and reported its retrieval date.
- An actual browser-generated PNG download was verified as 2400 × 1350 pixels with 299.9994 dpi metadata (PNG's integer pixels-per-metre representation of 300 dpi).
- Original-price food charts rendered correctly. A mixed-unit energy chart was blocked with an explanatory message.
- Strategic metal comparisons, 3-month trailing smoothing, dark theme, 4:3 format and browser-local saved chart settings were exercised.
- Visual review identified and corrected spacing between the horizontal axis and source footer. Dark-theme default line colours were adjusted for contrast. Series order now follows the user's selection consistently in the chart and colour controls.

The tests validate calculations and rendering behavior, not the accuracy of IMF source observations or benchmark representativeness. Specialist price units needing reconciliation are deliberately exposed as IMF indices. Snapshot fallback is explicitly labelled.
