import test from "node:test";
import assert from "node:assert/strict";
import { EVENTS, normaliseEventIds, visibleEvents } from "../src/events.js";
import { renderChart } from "../src/chart.js";
import { chartData } from "../src/data.js";
import { PRESETS } from "../src/catalogue.js";
import { SNAPSHOT } from "../src/snapshot.js";

test("event selections preserve legacy defaults, explicit empty choices and valid unique IDs", () => {
  assert.deepEqual(normaliseEventIds(undefined), ["covid", "ukraine"]);
  assert.deepEqual(normaliseEventIds([]), []);
  assert.deepEqual(
    normaliseEventIds([
      "iran-strikes",
      "unknown",
      "iran-strikes",
      "red-sea",
      "suez",
    ]),
    ["iran-strikes"],
  );
  assert.deepEqual(
    EVENTS.map((e) => e.id),
    ["china-wto", "lehman", "covid", "ukraine", "iran-strikes"],
  );
  assert.ok(
    EVENTS.every(
      (e) =>
        /^\d{4}-(0[1-9]|1[0-2])$/.test(e.date) &&
        e.source.startsWith("https://"),
    ),
  );
});
test("event markers require enablement, individual selection and an inclusive chart range", () => {
  const s = { events: true, eventIds: ["covid", "ukraine", "iran-strikes"] };
  assert.deepEqual(
    visibleEvents(s, "2022-02", "2026-02").map((e) => e.id),
    ["ukraine", "iran-strikes"],
  );
  assert.deepEqual(
    visibleEvents(s, "2022-02", "2026-01").map((e) => e.id),
    ["ukraine"],
  );
  assert.deepEqual(
    visibleEvents({ ...s, events: false }, "1980-01", "2026-09"),
    [],
  );
  assert.deepEqual(
    visibleEvents({ ...s, eventIds: [] }, "1980-01", "2026-09"),
    [],
  );
});
test("selected events render direct labels alongside dashed lines in every export format", () => {
  for (const aspect of ["wide", "report", "square"]) {
    const settings = {
      ids: PRESETS[0].ids,
      start: "1980-01",
      end: "2026-09",
      mode: "index",
      base: "",
      smooth: 1,
      title: "Energy security",
      aspect,
      width: 2400,
      font: "sans",
      theme: "paper",
      palette: "security",
      colours: {},
      scale: "auto",
      lineWidth: 3,
      endLabels: true,
      grid: true,
      events: true,
      eventIds: EVENTS.map((e) => e.id),
    };
    const result = renderChart(
      chartData(SNAPSHOT.series, settings),
      settings,
      SNAPSHOT,
    );
    assert.equal((result.svg.match(/data-event=/g) || []).length, 5);
    assert.ok(result.svg.includes('data-event-label="iran-strikes"'));
    assert.equal(result.eventLabels.length, 5);
    assert.ok(result.svg.includes("rotate(-90"));
    for (const label of result.eventLabels) {
      assert.ok(
        label.x >= result.plot.left &&
          label.x + label.width <= result.plot.right,
      );
      assert.ok(
        label.y >= result.plot.top &&
          label.y + label.height <= result.plot.bottom,
      );
      for (const other of result.eventLabels.filter(
        (other) => other.id !== label.id,
      ))
        assert.ok(
          label.x + label.width <= other.x ||
            other.x + other.width <= label.x ||
            label.y + label.height <= other.y ||
            other.y + other.height <= label.y,
        );
    }
    assert.ok(!result.svg.includes("1. Dec 2001"));
    assert.ok(
      !result.svg.includes('<circle cx="' + result.eventLabels[0].xx + '"'),
    );
    assert.ok(!result.svg.includes('data-event="red-sea"'));
    assert.ok(result.plot.bottom - result.plot.top >= 130);
    const subset = renderChart(
      chartData(SNAPSHOT.series, settings),
      { ...settings, eventIds: ["iran-strikes"] },
      SNAPSHOT,
    );
    assert.equal((subset.svg.match(/data-event=/g) || []).length, 1);
    assert.ok(!subset.svg.includes("China joins WTO"));
  }
});
