import {
  APP_VERSION,
  DATA_SCHEMA_VERSION,
  provenanceOf,
  coverageOf,
} from "./data-state.js";
import { recipeFor, validateRecipe, sourceNotationFor } from "./settings.js";
import { CATALOGUE } from "./catalogue.js";

export function auditCSV(data, settings, payload, rendered) {
  const quote = (value) =>
    '"' + String(value ?? "").replaceAll('"', '""') + '"';
  const { origin, refreshStatus } = provenanceOf(payload);
  const rows = [
    [
      "series_code",
      "commodity",
      "month",
      "raw_value",
      "raw_unit",
      "displayed_value",
      "displayed_unit",
      "comparison",
      "base_month",
      "trailing_average_months",
      "retrieved_at_utc",
      "source",
      "source_notation",
      "data_origin",
      "refresh_status",
      "vertical_scale",
      "vertical_min",
      "vertical_max",
      "values_clipped",
      "app_version",
    ],
  ];
  for (const series of data.series)
    for (const point of series.points) {
      rows.push([
        series.id,
        series.name,
        point.date,
        point.raw,
        series.unit,
        point.value,
        data.unit,
        settings.mode,
        settings.mode === "index" ? data.base : "",
        settings.smooth,
        payload.retrievedAt,
        payload.dataset,
        sourceNotationFor(settings),
        origin,
        refreshStatus,
        settings.scale,
        settings.scale === "manual" ? settings.yMin : "",
        settings.scale === "manual" ? settings.yMax : "",
        rendered.clipped,
        APP_VERSION,
      ]);
    }
  return "\uFEFF" + rows.map((row) => row.map(quote).join(",")).join("\r\n");
}

export function freezeBriefing(settings, payload) {
  const ids = new Set(settings.ids);
  return {
    kind: "commodity-security-briefing",
    schemaVersion: DATA_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    createdAt: new Date().toISOString(),
    ...recipeFor({ ...settings, followLatest: false }),
    data: {
      ...structuredClone(payload),
      series: structuredClone(
        payload.series.filter((series) => ids.has(series.id)),
      ),
    },
  };
}

export function openBriefing(input) {
  if (
    input?.kind !== "commodity-security-briefing" ||
    input.schemaVersion !== DATA_SCHEMA_VERSION
  ) {
    throw new Error("This is not a supported frozen briefing.");
  }
  const settings = validateRecipe(input);
  const data = input.data;
  if (
    !settings.ids.length ||
    !data ||
    !Array.isArray(data.series) ||
    !Number.isFinite(Date.parse(data.retrievedAt)) ||
    data.frequency !== "M" ||
    data.dataset !== "IMF.RES:PCPS(9.0.0)"
  )
    throw new Error("The briefing data or provenance are invalid.");
  const series = settings.ids.map((id) => {
    const supplied = data.series.find((item) => item.id === id);
    const known = CATALOGUE.find((item) => item.id === id);
    if (!supplied?.points?.length || supplied.points.length > 2500)
      throw new Error("The briefing is missing observations.");
    let previous = "";
    for (const point of supplied.points) {
      if (
        !Array.isArray(point) ||
        point.length !== 2 ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(point[0]) ||
        !Number.isFinite(point[1]) ||
        point[0] <= previous
      )
        throw new Error("The briefing contains invalid monthly data.");
      previous = point[0];
    }
    for (const field of ["name", "unit", "reason", "detail"]) {
      if (typeof supplied[field] !== "string" || supplied[field].length > 2000)
        throw new Error("The briefing contains invalid benchmark metadata.");
    }
    if (!["USD", "INDEX"].includes(supplied.transformation))
      throw new Error("The briefing contains an invalid transformation.");
    return {
      ...known,
      name: supplied.name,
      unit: supplied.unit,
      reason: supplied.reason,
      detail: supplied.detail,
      transformation: supplied.transformation,
      points: structuredClone(supplied.points),
    };
  });
  return {
    settings: { ...settings, followLatest: false },
    payload: {
      ...data,
      series,
      coverage: coverageOf(series),
      originalOrigin: provenanceOf(data).origin,
      origin: "frozen",
      refreshStatus: "idle",
      cached: false,
      fallback: false,
    },
    appVersion: input.appVersion,
  };
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function withDPI(blob, dpi = 300) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunk = new Uint8Array(21),
    view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set([112, 72, 89, 115], 4);
  const pixelsPerMetre = Math.round(dpi / 0.0254);
  view.setUint32(8, pixelsPerMetre);
  view.setUint32(12, pixelsPerMetre);
  chunk[16] = 1;
  let crc = 0xffffffff;
  for (const byte of chunk.slice(4, 17)) {
    crc ^= byte;
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  view.setUint32(17, (crc ^ 0xffffffff) >>> 0);
  return new Blob([bytes.slice(0, 33), chunk, bytes.slice(33)], {
    type: "image/png",
  });
}

export async function pngBlob(svg, width, height, physicalWidthMm) {
  const url = URL.createObjectURL(
    new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
  );
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () =>
        reject(new Error("The chart image could not be rendered."));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d").drawImage(image, 0, 0, width, height);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (!blob) throw new Error("PNG export failed.");
    return withDPI(blob, width / (physicalWidthMm / 25.4));
  } finally {
    URL.revokeObjectURL(url);
  }
}
