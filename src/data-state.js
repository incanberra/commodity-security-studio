import { monthNumber, monthString } from "./data.js";

export const APP_VERSION = "2.0.0";
export const DATA_SCHEMA_VERSION = 1;

export function latestMonth(series) {
  return series.reduce((latest, item) => {
    const end = item.points.at(-1)?.[0] || "";
    return end > latest ? end : latest;
  }, "");
}
export function coverageOf(series) {
  return Object.fromEntries(
    series.map((item) => [
      item.id,
      {
        observations: item.points.length,
        first: item.points[0]?.[0] || null,
        latest: item.points.at(-1)?.[0] || null,
      },
    ]),
  );
}
export function validateCoverage(series, baseline) {
  if (!Array.isArray(series))
    throw new Error("Missing commodity observations.");
  for (const expected of baseline) {
    const item = series.find((candidate) => candidate.id === expected.id);
    if (!item?.points?.length)
      throw new Error("Missing history for " + expected.name);
    let previous = "";
    for (const point of item.points) {
      if (
        !Array.isArray(point) ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(point[0]) ||
        !Number.isFinite(point[1]) ||
        point[0] <= previous
      ) {
        throw new Error(
          "Invalid or duplicate monthly observations for " + expected.name,
        );
      }
      previous = point[0];
    }
    // Allow legitimate gaps and revisions, but not material loss of known history.
    const dates = new Set(item.points.map((point) => point[0]));
    const retained = expected.points.filter((point) =>
      dates.has(point[0]),
    ).length;
    if (
      retained < Math.ceil(expected.points.length * 0.95) ||
      item.points.at(-1)[0] < expected.points.at(-1)[0]
    ) {
      throw new Error(
        "IMF history is incomplete or older for " + expected.name,
      );
    }
  }
  return coverageOf(series);
}
export function provenanceOf(payload) {
  return {
    origin: payload.origin || (payload.snapshot ? "bundled" : "api"),
    refreshStatus:
      payload.refreshStatus ||
      (payload.fallback ? "failed" : payload.snapshot ? "idle" : "success"),
  };
}
export function provenanceLabel(payload) {
  const { origin, refreshStatus } = provenanceOf(payload);
  const source =
    origin === "frozen"
      ? "Frozen briefing observations"
      : origin === "bundled"
        ? "Verified bundled IMF snapshot"
        : "IMF API observations";
  return (
    source +
    (refreshStatus === "failed"
      ? " · refresh failed; retained data"
      : payload.cached
        ? " · cached"
        : "")
  );
}
export function retainPayload(current, incoming) {
  if (!current) return incoming;
  if (provenanceOf(current).origin === "frozen") return current;
  try {
    validateCoverage(incoming.series, current.series);
    return incoming;
  } catch {
    return {
      ...current,
      refreshStatus: "failed",
      warning:
        "The response lost known history. Retaining the previous observations.",
    };
  }
}
export function latestForSelection(series, ids) {
  return latestMonth(series.filter((item) => ids.includes(item.id)));
}
export function followLatest(settings, series) {
  if (!settings.followLatest) return settings;
  const selected = series.filter((item) => settings.ids.includes(item.id));
  const end = latestMonth(selected);
  if (!end) return settings;
  const span = monthNumber(settings.end) - monthNumber(settings.start);
  const start =
    settings.rangeYears === 0
      ? selected
          .map((item) => item.points[0]?.[0])
          .filter(Boolean)
          .sort()[0]
      : monthString(
          monthNumber(end) -
            (settings.rangeYears > 0 ? settings.rangeYears * 12 : span),
        );
  return {
    ...settings,
    start,
    end,
    base:
      settings.base && (settings.base < start || settings.base > end)
        ? ""
        : settings.base,
  };
}
export function activeRange(settings, series) {
  const end = latestForSelection(series, settings.ids);
  if (settings.end !== end) return "custom";
  for (const years of [3, 5, 10]) {
    if (settings.start === monthString(monthNumber(end) - years * 12))
      return String(years);
  }
  const earliest = series
    .filter((item) => settings.ids.includes(item.id))
    .map((item) => item.points[0]?.[0])
    .filter(Boolean)
    .sort()[0];
  return settings.start === earliest ? "0" : "custom";
}
export function seriesSummary(points) {
  const observed = points.filter((point) => point.value !== null);
  if (!observed.length) return null;
  const first = observed[0],
    last = observed.at(-1);
  const peak = Math.max(...observed.map((point) => point.value));
  return {
    first,
    last,
    peak,
    difference: last.value - first.value,
    change: first.value > 0 ? (last.value / first.value - 1) * 100 : null,
    fromPeak: peak > 0 ? (last.value / peak - 1) * 100 : null,
  };
}
