# Commodity Security Studio: quick start

Open the studio and begin with a briefing preset, or choose benchmarks in the Series editor.

## Shape the chart

1. Select up to six commodities. Chips above the chart let you remove or reorder them. Search filters the catalogue without hiding your selected chips.
2. Open Data to choose indexed, original-price or percentage comparisons. Original-price comparisons require matching units.
3. Leave Follow latest observations enabled for a rolling range. Entering dates manually turns it off. The range buttons show Custom when dates do not match a preset.
4. Use Design to write the title, subtitle, note and credit, and choose colours, typography or axis bounds.
5. Enable event markers in Data if useful. Choose vertical names, a compact key or marker lines. Events give context and do not prove causation.

The editor stays beside the preview on larger screens. On a phone, Edit chart opens the drawer and Show preview closes it. The default preview fits the chart's full width and height within the available screen space. Enlarge preview opens a larger chart inside a bounded scrollable area; Fit preview returns to the whole chart. This changes only the preview, not export dimensions.

Invalid settings show a field message while retaining the last valid preview. Exports are paused until the settings are corrected.

## Publish

In Export, choose the intended publication size:

- Report: 160 mm wide, 4:3.
- Report column: 85 mm wide, portrait.
- Presentation: 280 mm wide, 16:9.
- Custom: choose a physical width, image resolution and format.

Place the image at the selected width to preserve 9-point axis labels and 7.5-point source notes. A larger pixel count improves resolution but does not change the chosen physical size.

Download PNG creates a high-resolution image. More exports includes:

- SVG: editable vector lines/text, with the intended physical dimensions.
- CSV: raw and displayed observations, units, transformations, source and retrieval metadata, axis bounds and clipping state.
- Settings recipe: lightweight settings that use current observations when reopened.
- Freeze briefing: settings plus the exact selected-series data and provenance, for reproducing an issued chart.

Custom axis bounds and omitted values are disclosed in the image itself.

## Keep or reopen your work

Save new copy always creates a separate browser-local chart, even when titles match. Open a saved chart, edit it, then choose Update saved chart to replace that specific saved version. Remove offers an undo action.

Use Open settings recipe or frozen briefing in Export to import a downloaded JSON file. A frozen briefing locks its observations and allows only included benchmarks until you choose Return to current IMF data. Refreshing, opening another tab or background requests cannot silently replace frozen data. A new app version may alter typography; the bundle records its originating app version.

Browser saves belong to this device and browser. Download a settings recipe or frozen briefing for portability.

## Read the data status

The status identifies API observations, the bundled snapshot or a frozen briefing, and shows observation and retrieval dates. A failed refresh retains the best available dataset and its original retrieval time. Monthly IMF benchmarks are not real-time prices or country-level import costs.

The descriptive cards compare displayed values. They do not measure supply security or establish price-movement causes. Review the benchmark notes and methodology before issuing a briefing.
