import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULTS,
  validateRecipe,
  migrateSaved,
  OUTPUT_PRESETS,
  DEFAULT_SOURCE_NOTATION,
  HOLDING_TITLE,
  titleForSelectionChange,
  recipeFor,
} from "../src/settings.js";
import {
  followLatest,
  activeRange,
  retainPayload,
  provenanceLabel,
  seriesSummary,
} from "../src/data-state.js";
import {
  freezeBriefing,
  openBriefing,
  auditCSV,
  withDPI,
} from "../src/export.js";
import { renderChart, wrapText, textWidth } from "../src/chart.js";
import { chartData, parseCSV, normaliseRows } from "../src/data.js";
import { SNAPSHOT } from "../src/snapshot.js";

test("custom source notation survives settings and frozen exports without changing provenance", () => {
  const settings = {
    ...DEFAULTS,
    sourceNotation: 'Source: Research & analysis <team> "IMF".',
  };
  assert.equal(
    validateRecipe(recipeFor(settings)).sourceNotation,
    settings.sourceNotation,
  );
  assert.equal(
    migrateSaved([recipeFor(settings)])[0].settings.sourceNotation,
    settings.sourceNotation,
  );
  assert.equal(
    openBriefing(freezeBriefing(settings, SNAPSHOT)).settings.sourceNotation,
    settings.sourceNotation,
  );
  const data = chartData(SNAPSHOT.series, settings);
  const chart = renderChart(data, settings, SNAPSHOT);
  assert.match(chart.svg, /Research &amp; analysis &lt;team&gt;/);
  assert.match(chart.svg, /Retrieved/);
  assert.match(chart.svg, /Verified bundled IMF snapshot/);
  const csv = auditCSV(data, settings, SNAPSHOT, chart);
  assert.match(csv, /"source_notation"/);
  assert.ok(csv.includes('"' + chart.notation.replaceAll('"', '""') + '"'));
  assert.ok(csv.includes(SNAPSHOT.dataset));
  for (const sourceNotation of [undefined, "", "  "]) {
    assert.ok(
      renderChart(data, { ...settings, sourceNotation }, SNAPSHOT).svg.includes(
        DEFAULT_SOURCE_NOTATION,
      ),
    );
  }
  const legacy = recipeFor(DEFAULTS);
  delete legacy.settings.sourceNotation;
  assert.equal(validateRecipe(legacy).sourceNotation, DEFAULT_SOURCE_NOTATION);
  delete legacy.settings.notationBlock;
  assert.equal(validateRecipe(legacy).notationBlock, null);
});

test("the entire notation block can be replaced or hidden and round trips verbatim", () => {
  const notationBlock =
    'Source: Research & analysis <team>.\nCoverage: selected months.\nRetrieved: checked by author.\nMethod: custom "base".';
  const settings = { ...DEFAULTS, notationBlock };
  assert.equal(
    validateRecipe(recipeFor(settings)).notationBlock,
    notationBlock,
  );
  assert.equal(
    migrateSaved([recipeFor(settings)])[0].settings.notationBlock,
    notationBlock,
  );
  const frozen = openBriefing(freezeBriefing(settings, SNAPSHOT));
  assert.equal(frozen.settings.notationBlock, notationBlock);
  assert.equal(frozen.payload.retrievedAt, SNAPSHOT.retrievedAt);
  for (const preset of Object.values(OUTPUT_PRESETS)) {
    const s = { ...settings, ...preset };
    const data = chartData(SNAPSHOT.series, s);
    const chart = renderChart(data, s, SNAPSHOT);
    assert.equal(chart.notation, notationBlock);
    assert.match(chart.svg, /Research &amp; analysis &lt;team&gt;/);
    assert.doesNotMatch(
      chart.svg,
      /Observations Sept|Rebased to|Verified bundled IMF snapshot/,
    );
    const csv = auditCSV(data, s, SNAPSHOT, chart);
    assert.ok(csv.includes('"' + notationBlock.replaceAll('"', '""') + '"'));
    assert.ok(csv.includes(SNAPSHOT.dataset));
    assert.ok(csv.includes(SNAPSHOT.retrievedAt));
    const hidden = renderChart(data, { ...s, notationBlock: "" }, SNAPSHOT);
    assert.equal(hidden.notation, "");
    assert.doesNotMatch(
      hidden.svg,
      /Observations Sept|Rebased to|Verified bundled IMF snapshot/,
    );
    const automatic = renderChart(
      data,
      { ...s, notationBlock: null },
      SNAPSHOT,
    );
    assert.equal(automatic.notation, automatic.automaticNotation);
    assert.match(
      automatic.notation,
      /Observations Sept.*Retrieved.*\nVerified bundled IMF snapshot\nRebased to/,
    );
  }
  assert.equal(
    validateRecipe(recipeFor({ ...settings, notationBlock: "" })).notationBlock,
    "",
  );
});

test("new live months follow relative ranges while custom historical windows stay fixed", () => {
  const newer = structuredClone(SNAPSHOT.series);
  newer.forEach((series) => series.points.push(["2026-10", 100]));
  const followed = followLatest(DEFAULTS, newer);
  assert.equal(followed.end, "2026-10");
  assert.equal(followed.start, "2021-10");
  const custom = {
    ...DEFAULTS,
    followLatest: false,
    start: "2000-01",
    end: "2010-01",
  };
  assert.deepEqual(followLatest(custom, newer), custom);
  assert.equal(activeRange(followed, newer), "5");
  assert.equal(activeRange(custom, newer), "custom");
});
test("client refuses older data and does not mislabel retained API data as a bundled snapshot", () => {
  const live = {
    ...SNAPSHOT,
    snapshot: false,
    origin: "api",
    refreshStatus: "success",
  };
  const incomplete = {
    ...live,
    series: live.series.map((series) => ({
      ...series,
      points: [series.points.at(-1)],
    })),
  };
  const retained = retainPayload(live, incomplete);
  assert.equal(retained.origin, "api");
  assert.equal(retained.refreshStatus, "failed");
  assert.match(provenanceLabel(retained), /IMF API.*refresh failed/);
  assert.doesNotMatch(provenanceLabel(retained), /bundled/);
});
test("legacy recipes and same-title saved charts migrate without losing separate identities", () => {
  const legacy = { version: 1, settings: { ...DEFAULTS } };
  delete legacy.settings.followLatest;
  assert.equal(validateRecipe(legacy).followLatest, false);
  const records = migrateSaved([legacy, legacy]);
  assert.equal(records.length, 2);
  assert.notEqual(records[0].id, records[1].id);
  assert.deepEqual(records[0].settings.ids, DEFAULTS.ids);
  assert.deepEqual(
    validateRecipe({ version: 2, settings: DEFAULTS }),
    DEFAULTS,
  );
});
test("frozen briefing round trip preserves exact observations and fixed dates", () => {
  const frozen = freezeBriefing(DEFAULTS, SNAPSHOT);
  const reopened = openBriefing(JSON.parse(JSON.stringify(frozen)));
  assert.equal(reopened.payload.origin, "frozen");
  assert.equal(reopened.settings.followLatest, false);
  assert.equal(reopened.payload.retrievedAt, SNAPSHOT.retrievedAt);
  assert.deepEqual(
    reopened.payload.series.map((series) => series.points),
    DEFAULTS.ids.map(
      (id) => SNAPSHOT.series.find((series) => series.id === id).points,
    ),
  );
  assert.equal(retainPayload(reopened.payload, SNAPSHOT), reopened.payload);
  frozen.data.series[0].unit = "Original benchmark unit";
  assert.equal(
    openBriefing(frozen).payload.series[0].unit,
    "Original benchmark unit",
  );
  frozen.data.series[0].points[0][1] = null;
  assert.throws(() => openBriefing(frozen), /invalid monthly/);
});
test("custom-axis disclosure survives SVG and audit export with exact bounds", () => {
  const settings = { ...DEFAULTS, scale: "manual", yMin: "90", yMax: "110" };
  const data = chartData(SNAPSHOT.series, settings),
    chart = renderChart(data, settings, SNAPSHOT);
  assert.equal(chart.clipped, true);
  assert.match(
    chart.svg,
    /Custom vertical axis: 90–110; values outside this range are omitted/,
  );
  const csv = auditCSV(data, settings, SNAPSHOT, chart);
  assert.match(csv, /"vertical_min","vertical_max","values_clipped"/);
  assert.match(csv, /"manual","90","110","true"/);
});
test("publication presets render with point-sized typography and measured wrapping", () => {
  for (const preset of Object.values(OUTPUT_PRESETS)) {
    const settings = { ...DEFAULTS, ...preset };
    const chart = renderChart(
      chartData(SNAPSHOT.series, settings),
      settings,
      SNAPSHOT,
    );
    assert.equal(chart.typography.axisPt, 9);
    assert.equal(chart.typography.sourcePt, 7.5);
    assert.ok(chart.plot.bottom > chart.plot.top + 130);
  }
  const lines = wrapText("W".repeat(140), 300, 30);
  assert.ok(lines.length > 1);
  assert.ok(lines.every((line) => textWidth(line, 30) <= 300));
});
test("compact event key and unlabeled markers remain available in exports", () => {
  const settings = {
    ...DEFAULTS,
    events: true,
    eventStyle: "key",
    eventIds: ["ukraine", "iran-strikes"],
  };
  const data = chartData(SNAPSHOT.series, settings);
  const key = renderChart(data, settings, SNAPSHOT);
  assert.match(key.svg, /1 · Feb 2022: Russia invades Ukraine/);
  assert.equal(key.eventLabels.length, 0);
  const lines = renderChart(
    data,
    { ...settings, eventStyle: "none" },
    SNAPSHOT,
  );
  assert.equal((lines.svg.match(/data-event=/g) || []).length, 2);
  assert.equal(lines.eventLabels.length, 0);
});
test("descriptive comparisons use valid endpoints and avoid undefined ratios", () => {
  const summary = seriesSummary([
    { date: "2020-01", value: 100 },
    { date: "2020-02", value: 200 },
    { date: "2020-03", value: 150 },
  ]);
  assert.equal(summary.change, 50);
  assert.equal(summary.fromPeak, -25);
  assert.equal(seriesSummary([{ date: "2020-01", value: 0 }]).change, null);
});
test("CSV schema and non-finite exponent scaling are rejected", () => {
  assert.throws(() => parseCSV("INDICATOR,OBS_VALUE\nA,1"), /format/);
  assert.throws(() => parseCSV('"unfinished'), /Unclosed/);
  assert.throws(
    () =>
      normaliseRows(
        [
          {
            INDICATOR: "A",
            COUNTRY: "G001",
            FREQUENCY: "M",
            DATA_TRANSFORMATION: "USD",
            TIME_PERIOD: "2020-M01",
            OBS_VALUE: "1",
            SCALE: "999",
          },
        ],
        [{ id: "A", transformation: "USD" }],
      ),
    /Non-finite/,
  );
});
test("PNG resolution metadata uses intended physical size and a valid pHYs chunk", async () => {
  const png = await withDPI(new Blob([new Uint8Array(33)]), 381);
  const bytes = new Uint8Array(await png.arrayBuffer()),
    view = new DataView(bytes.buffer);
  assert.equal(new TextDecoder().decode(bytes.slice(37, 41)), "pHYs");
  assert.equal(view.getUint32(41), 15000);
  assert.equal(view.getUint32(45), 15000);
  assert.equal(bytes[49], 1);
});
test("changing selection replaces a preset title with a holding title while preserving custom titles", () => {
  assert.equal(titleForSelectionChange(DEFAULTS), DEFAULTS.title);
  assert.equal(
    titleForSelectionChange({ ...DEFAULTS, ids: DEFAULTS.ids.slice(0, 2) }),
    HOLDING_TITLE,
  );
  assert.equal(
    titleForSelectionChange({ ...DEFAULTS, ids: [] }),
    HOLDING_TITLE,
  );
  assert.equal(
    titleForSelectionChange({
      ...DEFAULTS,
      title: "Custom analyst heading",
      ids: DEFAULTS.ids.slice(0, 2),
    }),
    "Custom analyst heading",
  );
});
