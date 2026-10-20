export function parseCSV(text) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (quoted) throw new Error("Unclosed quote in IMF CSV response");
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  if (!rows.length) throw new Error("Empty IMF response");
  const headers = rows.shift().map((x) => x.replace(/^\uFEFF/, ""));
  for (const name of [
    "INDICATOR",
    "COUNTRY",
    "FREQUENCY",
    "TIME_PERIOD",
    "OBS_VALUE",
    "DATA_TRANSFORMATION",
    "SCALE",
  ])
    if (!headers.includes(name))
      throw new Error("Unexpected IMF response format");
  if (new Set(headers).size !== headers.length)
    throw new Error("Duplicate IMF CSV columns");
  return rows.map((values) =>
    Object.fromEntries(headers.map((h, i) => [h, values[i] ?? ""])),
  );
}
export function normaliseRows(rows, catalogue) {
  const byId = Object.fromEntries(
    catalogue.map((c) => [c.id, { ...c, points: [] }]),
  );
  for (const r of rows) {
    const target = byId[r.INDICATOR];
    if (
      !target ||
      r.COUNTRY !== "G001" ||
      r.FREQUENCY !== "M" ||
      r.DATA_TRANSFORMATION !== target.transformation
    )
      continue;
    const match = /^(\d{4})-M?(\d{2})$/.exec(r.TIME_PERIOD);
    if (!match || +match[2] < 1 || +match[2] > 12 || r.OBS_VALUE.trim() === "")
      continue;
    const value = Number(r.OBS_VALUE),
      scale = r.SCALE === "" ? 0 : Number(r.SCALE);
    if (!Number.isFinite(value) || !Number.isFinite(scale)) continue;
    const scaled = value * 10 ** scale;
    if (!Number.isFinite(scaled))
      throw new Error("Non-finite scaled IMF observation");
    target.points.push([match[1] + "-" + match[2], scaled]);
  }
  for (const c of Object.values(byId))
    c.points = [...new Map(c.points.map((p) => [p[0], p])).values()].sort(
      (a, b) => a[0].localeCompare(b[0]),
    );
  return Object.values(byId);
}
export const monthNumber = (date) =>
  Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
export const monthString = (n) =>
  Math.floor(n / 12) + "-" + String((n % 12) + 1).padStart(2, "0");
export function chartData(series, settings) {
  const selected = settings.ids
    .map((id) => series.find((s) => s.id === id))
    .filter(Boolean);
  if (selected.length !== settings.ids.length)
    throw new Error(
      "Some selected benchmarks are unavailable in this dataset. Return to current IMF data to add them.",
    );
  if (!selected.length)
    throw new Error("Choose at least one commodity to create a chart.");
  const validMonth = (date) =>
    /^\d{4}-(0[1-9]|1[0-2])$/.test(date) &&
    Number(date.slice(0, 4)) >= 1900 &&
    Number(date.slice(0, 4)) <= 2100;
  if (
    !validMonth(settings.start) ||
    !validMonth(settings.end) ||
    settings.start > settings.end
  )
    throw new Error(
      "Choose a valid date range between 1900 and 2100; the start must be before the end.",
    );
  if (
    settings.mode === "native" &&
    new Set(selected.map((s) => s.unit)).size > 1
  )
    throw new Error(
      "These commodities use different units. Choose indexed comparison or percentage change, or select commodities with the same unit.",
    );
  const start = monthNumber(settings.start),
    end = monthNumber(settings.end);
  let base = settings.base || settings.start;
  if (settings.mode === "index") {
    const explicit = Boolean(settings.base);
    if (explicit && (base < settings.start || base > settings.end))
      throw new Error(
        "The index base month must fall within the chart date range.",
      );
    if (!explicit) {
      const common = selected[0].points
        .map((p) => p[0])
        .find(
          (date) =>
            date >= settings.start &&
            date <= settings.end &&
            selected.every((s) =>
              s.points.some((p) => p[0] === date && p[1] > 0),
            ),
        );
      if (!common)
        throw new Error(
          "No common base month is available. Shorten the date range or choose other commodities.",
        );
      base = common;
    }
  }
  const result = selected.map((s) => {
    const map = new Map(s.points),
      baseValue = map.get(base);
    if (
      settings.mode === "index" &&
      (!Number.isFinite(baseValue) || baseValue <= 0)
    )
      throw new Error(
        s.name + " has no positive observation in the chosen base month.",
      );
    let points = [];
    for (let m = start; m <= end; m++) {
      const date = monthString(m),
        raw = map.get(date);
      let value = raw;
      if (raw === undefined) value = null;
      else if (settings.mode === "index") value = (raw / baseValue) * 100;
      else if (settings.mode === "yoy" || settings.mode === "mom") {
        const previous = map.get(
          monthString(m - (settings.mode === "yoy" ? 12 : 1)),
        );
        value =
          previous === undefined || previous <= 0
            ? null
            : (raw / previous - 1) * 100;
      }
      points.push({ date, value, raw: raw ?? null });
    }
    if (settings.smooth > 1)
      points = points.map((p, i) => {
        const window = points.slice(i - settings.smooth + 1, i + 1);
        return {
          ...p,
          value:
            i >= settings.smooth - 1 &&
            window.length === settings.smooth &&
            window.every((x) => x.value !== null)
              ? window.reduce((a, b) => a + b.value, 0) / settings.smooth
              : null,
        };
      });
    return { ...s, points };
  });
  if (!result.some((s) => s.points.some((p) => p.value !== null)))
    throw new Error(
      "No observations are available for this selection and date range.",
    );
  const unit =
    settings.mode === "native"
      ? selected[0].unit
      : settings.mode === "index"
        ? "Index (" + base + " = 100)"
        : settings.mode === "yoy"
          ? "Year-on-year change (%)"
          : "Month-on-month change (%)";
  return { series: result, unit, base, start, end };
}
