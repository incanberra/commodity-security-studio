import { PRESETS, CATALOGUE } from "./catalogue.js";
import { DEFAULT_EVENT_IDS, normaliseEventIds } from "./events.js";

export const DEFAULT_SOURCE_NOTATION =
  "Source: IMF Primary Commodity Price System · IMF.RES:PCPS(9.0.0) · Monthly averages.";

export const HOLDING_TITLE = "Add your chart title";

/**
 * Replaces a preset title with a holding title when the selected commodities
 * no longer match that preset, while preserving custom analyst-written titles.
 */
export function titleForSelectionChange(settings) {
  const matchedPreset = PRESETS.find(
    (preset) => preset.title === settings.title,
  );
  if (!matchedPreset) return settings.title;
  const presetSet = new Set(matchedPreset.ids);
  const sameSelection =
    settings.ids.length === presetSet.size &&
    settings.ids.every((id) => presetSet.has(id));
  return sameSelection ? settings.title : HOLDING_TITLE;
}

export function sourceNotationFor(settings) {
  return settings.sourceNotation?.trim() || DEFAULT_SOURCE_NOTATION;
}

export const OUTPUT_PRESETS = {
  "report-wide": {
    label: "Report · 160 mm wide",
    physicalWidthMm: 160,
    width: 2400,
    aspect: "report",
  },
  "report-column": {
    label: "Report column · 85 mm wide",
    physicalWidthMm: 85,
    width: 1200,
    aspect: "portrait",
  },
  slide: {
    label: "Presentation · 280 mm wide",
    physicalWidthMm: 280,
    width: 3300,
    aspect: "wide",
  },
};
export const DEFAULTS = {
  ids: PRESETS[0].ids,
  title: PRESETS[0].title,
  subtitle: "",
  note: "",
  credit: "",
  sourceNotation: DEFAULT_SOURCE_NOTATION,
  notationBlock: null,
  mode: "index",
  start: "2021-09",
  end: "2026-09",
  base: "",
  smooth: 1,
  followLatest: true,
  rangeYears: 5,
  theme: "paper",
  font: "sans",
  palette: "security",
  colours: {},
  outputPreset: "report-wide",
  ...OUTPUT_PRESETS["report-wide"],
  lineWidth: 3,
  scale: "auto",
  yMin: "",
  yMax: "",
  endLabels: true,
  events: false,
  eventIds: DEFAULT_EVENT_IDS,
  eventStyle: "vertical",
  grid: true,
  showInsights: true,
};
delete DEFAULTS.label;

export function validateRecipe(input) {
  if (
    ![1, 2].includes(input?.version) ||
    !input.settings ||
    typeof input.settings !== "object"
  ) {
    throw new Error("This is not a supported chart settings recipe.");
  }
  const s = { ...structuredClone(DEFAULTS), ...input.settings };
  s.ids = [
    ...new Set(
      (Array.isArray(s.ids) ? s.ids : []).filter((id) =>
        CATALOGUE.some((item) => item.id === id),
      ),
    ),
  ].slice(0, 6);
  s.eventIds = normaliseEventIds(s.eventIds);
  s.notationBlock =
    s.notationBlock == null ? null : String(s.notationBlock).slice(0, 1500);
  for (const field of [
    "title",
    "subtitle",
    "note",
    "credit",
    "sourceNotation",
    "start",
    "end",
    "base",
    "yMin",
    "yMax",
  ]) {
    const max =
      { title: 140, subtitle: 180, note: 260, credit: 80, sourceNotation: 300 }[
        field
      ] || 20;
    s[field] = String(s[field] ?? "").slice(0, max);
  }
  const choices = {
    mode: ["native", "index", "yoy", "mom"],
    theme: ["paper", "warm", "dark"],
    font: ["sans", "serif"],
    palette: ["security", "accessible", "mono"],
    aspect: ["wide", "report", "square", "portrait"],
    scale: ["auto", "zero", "log", "manual"],
    eventStyle: ["vertical", "key", "none"],
    outputPreset: [...Object.keys(OUTPUT_PRESETS), "custom"],
  };
  for (const [field, values] of Object.entries(choices)) {
    if (!values.includes(s[field])) s[field] = DEFAULTS[field];
  }
  s.smooth = [1, 3, 12].includes(Number(s.smooth)) ? Number(s.smooth) : 1;
  s.width = Math.round(Math.min(6000, Math.max(1200, Number(s.width) || 2400)));
  s.physicalWidthMm = Math.min(
    320,
    Math.max(85, Number(s.physicalWidthMm) || 160),
  );
  s.rangeYears = [0, 3, 5, 10].includes(Number(s.rangeYears))
    ? Number(s.rangeYears)
    : -1;
  s.lineWidth = [2, 3, 4.5].includes(Number(s.lineWidth))
    ? Number(s.lineWidth)
    : 3;
  s.colours = Object.fromEntries(
    Object.entries(s.colours || {}).filter(
      ([id, value]) =>
        CATALOGUE.some((item) => item.id === id) &&
        /^#[0-9a-f]{6}$/i.test(value),
    ),
  );
  for (const field of [
    "events",
    "endLabels",
    "grid",
    "followLatest",
    "showInsights",
  ])
    s[field] = Boolean(s[field]);
  // Legacy recipes represented fixed historical windows.
  if (input.version === 1 && input.settings.followLatest === undefined)
    s.followLatest = false;
  if (input.version === 1 && input.settings.outputPreset === undefined)
    s.outputPreset = "custom";
  return Object.fromEntries(Object.keys(DEFAULTS).map((key) => [key, s[key]]));
}

export function migrateSaved(records) {
  if (!Array.isArray(records)) return [];
  return records.slice(0, 20).flatMap((record) => {
    try {
      return [
        {
          id: typeof record.id === "string" ? record.id : crypto.randomUUID(),
          version: 2,
          settings: validateRecipe(record),
          updatedAt: record.updatedAt || null,
        },
      ];
    } catch {
      return [];
    }
  });
}

export function recipeFor(settings) {
  return {
    version: 2,
    app: "Commodity Security Studio",
    settings: structuredClone(settings),
  };
}
