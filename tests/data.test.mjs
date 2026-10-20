import test from "node:test";
import assert from "node:assert/strict";
import { chartData, parseCSV, normaliseRows } from "../src/data.js";
import { CATALOGUE, PRESETS } from "../src/catalogue.js";
import { SNAPSHOT } from "../src/snapshot.js";
import { renderChart } from "../src/chart.js";
const opts = {
  ids: ["A"],
  start: "2020-01",
  end: "2021-02",
  mode: "index",
  base: "",
  smooth: 1,
};
const series = [
  {
    id: "A",
    name: "A",
    unit: "US$/tonne",
    points: [
      ["2020-01", 100],
      ["2020-02", 125],
      ["2021-01", 200],
      ["2021-02", 250],
    ],
  },
  {
    id: "B",
    name: "B",
    unit: "US$/barrel",
    points: [
      ["2020-02", 20],
      ["2021-01", 25],
      ["2021-02", 30],
    ],
  },
];
test("index selects a common base; missing months remain gaps", () => {
  const r = chartData(series, { ...opts, ids: ["A", "B"] });
  assert.equal(r.base, "2020-02");
  assert.equal(r.series[0].points[1].value, 100);
  assert.equal(r.series[1].points[0].value, null);
  assert.equal(r.series[0].points[12].value, 160);
});
test("year-on-year looks up the calendar month, not array position", () => {
  const r = chartData(series, { ...opts, mode: "yoy" });
  assert.equal(r.series[0].points[12].value, 100);
  assert.equal(r.series[0].points[13].value, 100);
  assert.equal(r.series[0].points[11].value, null);
});
test("month-on-month does not bridge a missing month", () => {
  const r = chartData(series, { ...opts, mode: "mom" });
  assert.equal(r.series[0].points[1].value, 25);
  assert.equal(r.series[0].points[12].value, null);
  assert.equal(r.series[0].points[13].value, 25);
});
test("incompatible original units and invalid base months are rejected", () => {
  assert.throws(
    () => chartData(series, { ...opts, ids: ["A", "B"], mode: "native" }),
    /different units/,
  );
  assert.throws(
    () => chartData(series, { ...opts, ids: ["A", "B"], base: "2020-01" }),
    /no positive observation/,
  );
  assert.throws(
    () => chartData(series, { ...opts, base: "2019-01" }),
    /within/,
  );
});
test("smoothing requires consecutive complete months", () => {
  const s = [
    {
      id: "A",
      unit: "x",
      points: [
        ["2020-01", 10],
        ["2020-02", 20],
        ["2020-03", 30],
        ["2020-05", 50],
      ],
    },
  ];
  const r = chartData(s, {
    ...opts,
    end: "2020-05",
    mode: "native",
    smooth: 3,
  });
  assert.deepEqual(
    r.series[0].points.map((p) => p.value),
    [null, null, 20, null, null],
  );
});
test("CSV parsing supports BOM, quoting, missing values and exponent scale", () => {
  const csv =
    '\uFEFFINDICATOR,COUNTRY,FREQUENCY,DATA_TRANSFORMATION,TIME_PERIOD,OBS_VALUE,SCALE,NAME\r\nA,G001,M,USD,2020-M01,1.25,3,"a, b"\r\nA,G001,M,USD,2020-M02,,0,"a ""b"""';
  const rows = parseCSV(csv);
  assert.equal(rows[0].NAME, "a, b");
  assert.equal(rows[1].NAME, 'a "b"');
  const data = normaliseRows(rows, [{ id: "A", transformation: "USD" }]);
  assert.deepEqual(data[0].points, [["2020-01", 1250]]);
});
test("only the selected global monthly transformation is accepted", () => {
  const rows = [
    {
      INDICATOR: "A",
      COUNTRY: "G001",
      FREQUENCY: "A",
      DATA_TRANSFORMATION: "USD",
      TIME_PERIOD: "2020",
      OBS_VALUE: "1",
      SCALE: "0",
    },
    {
      INDICATOR: "A",
      COUNTRY: "USA",
      FREQUENCY: "M",
      DATA_TRANSFORMATION: "USD",
      TIME_PERIOD: "2020-M01",
      OBS_VALUE: "2",
      SCALE: "0",
    },
  ];
  assert.equal(
    normaliseRows(rows, [{ id: "A", transformation: "USD" }])[0].points.length,
    0,
  );
});
test("verified snapshot covers all curated benchmarks with finite unique monthly values", () => {
  assert.equal(SNAPSHOT.series.length, 44);
  assert.equal(new Set(CATALOGUE.map((s) => s.id)).size, 44);
  for (const s of SNAPSHOT.series) {
    assert.ok(s.points.length > 12, s.id);
    assert.equal(s.points.at(-1)[0], "2026-09", s.id);
    assert.equal(new Set(s.points.map((p) => p[0])).size, s.points.length);
    assert.ok(
      s.points.every(
        (p) => Number.isFinite(p[1]) && /^\d{4}-\d{2}$/.test(p[0]),
      ),
    );
  }
});
test("all briefing presets render; exports include dates and escaped analyst text", () => {
  for (const p of PRESETS) {
    const settings = {
      ...opts,
      ids: p.ids,
      start: "2021-09",
      end: "2026-09",
      title: p.title + " <script>",
      subtitle: "An analyst & a reader",
      note: "Evidence, not causality",
      credit: "Practice",
      aspect: "wide",
      width: 2400,
      font: "sans",
      theme: "paper",
      palette: "security",
      colours: {},
      scale: "auto",
      lineWidth: 3,
      endLabels: true,
      grid: true,
    };
    const result = renderChart(
      chartData(SNAPSHOT.series, settings),
      settings,
      SNAPSHOT,
    );
    assert.ok(result.svg.includes('width="2400" height="1350"'));
    assert.ok(result.svg.includes("&lt;script&gt;"));
    assert.ok(result.svg.includes(SNAPSHOT.retrievedAt.slice(0, 10)));
    assert.ok(!result.svg.includes("NaN"));
  }
});
test("logarithmic scale rejects nonpositive values; manual scale marks clipping", () => {
  const settings = {
    ...opts,
    mode: "native",
    title: "Test",
    aspect: "wide",
    width: 2400,
    font: "sans",
    theme: "paper",
    palette: "security",
    colours: {},
    scale: "log",
    lineWidth: 3,
    endLabels: true,
    grid: true,
  };
  const data = chartData(
    [
      {
        id: "A",
        name: "A",
        unit: "USD",
        points: [
          ["2020-01", -1],
          ["2020-02", 2],
        ],
      },
    ],
    { ...opts, mode: "native", end: "2020-02" },
  );
  assert.throws(() => renderChart(data, settings, SNAPSHOT), /positive/);
  assert.equal(
    renderChart(
      data,
      { ...settings, scale: "manual", yMin: "0", yMax: "1" },
      SNAPSHOT,
    ).clipped,
    true,
  );
});
