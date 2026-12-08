import { EVENTS } from "./events.js";
import { installPreview } from "./preview.js";
import {
  CATALOGUE,
  GROUPS,
  PRESETS,
  SOURCE_URL,
  API_BASE,
} from "./catalogue.js";
import {
  chartData,
  monthNumber,
  monthString,
  parseCSV,
  normaliseRows,
} from "./data.js";
import {
  renderChart,
  chartPalette,
  dateLabel,
  numberLabel,
  aspectRatio,
} from "./chart.js";
import {
  DEFAULTS,
  OUTPUT_PRESETS,
  validateRecipe,
  migrateSaved,
  recipeFor,
  titleForSelectionChange,
} from "./settings.js";
import {
  APP_VERSION,
  latestMonth,
  latestForSelection,
  followLatest,
  activeRange,
  provenanceOf,
  provenanceLabel,
  retainPayload,
  seriesSummary,
  coverageOf,
  validateCoverage,
} from "./data-state.js";
import {
  auditCSV,
  freezeBriefing,
  openBriefing,
  download,
  pngBlob,
} from "./export.js";

const $ = (id) => document.getElementById(id);
let settings = structuredClone(DEFAULTS);
let payload = null,
  apiPayload = null,
  current = null,
  rendered = null;
let valid = false,
  refreshing = false,
  exporting = false,
  frame = 0,
  toastTimer;
let openedChartId = null,
  removedChart = null,
  userEditedDates = false;
const fieldNames = Object.keys(DEFAULTS).filter((key) => $(key));
const catalogueNodes = new Map(),
  eventNodes = new Map(),
  colourNodes = new Map();
const tabs = ["series", "data", "appearance", "export"];
const storageKey = "css-charts-v1";
let saved = [];
try {
  saved = migrateSaved(JSON.parse(localStorage.getItem(storageKey) || "[]"));
} catch {}

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}
function action(label, handler, focusKey) {
  const button = element("button", "", label);
  button.type = "button";
  button.addEventListener("click", handler);
  if (focusKey) button.dataset.focus = focusKey;
  return button;
}
function notify(message, undo = false) {
  $("toastText").textContent = message;
  $("undo").hidden = !undo;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(
    () => {
      $("toast").hidden = true;
    },
    undo ? 15000 : 6000,
  );
}
function storeSaved() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(saved));
    return true;
  } catch {
    notify(
      "Browser storage is unavailable. Download a settings recipe or frozen briefing.",
    );
    return false;
  }
}
function replaceKeepingFocus(container, children) {
  const active = container.contains(document.activeElement)
    ? document.activeElement.dataset.focus
    : null;
  container.replaceChildren(...children);
  if (active) {
    const replacement = [...container.querySelectorAll("[data-focus]")].find(
      (node) => node.dataset.focus === active,
    );
    if (replacement && !replacement.disabled)
      replacement.focus({ preventScroll: true });
    else if (replacement)
      replacement.parentElement
        .querySelector("button:not(:disabled)")
        ?.focus({ preventScroll: true });
    else $("chartHeading").focus({ preventScroll: true });
  }
}
function syncFields() {
  for (const field of fieldNames) {
    const input = $(field);
    if (typeof DEFAULTS[field] === "boolean") input.checked = settings[field];
    else input.value = fieldValue(field);
  }
}
function fieldValue(field) {
  return field === "notationBlock"
    ? (settings.notationBlock ?? rendered?.automaticNotation ?? "")
    : settings[field];
}
function scheduleRender() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    render();
  });
}
function edit() {
  valid = false;
  setExportState();
  document.body.classList.add("editing");
  scheduleRender();
}

function updateSelection(nextIds) {
  settings.ids = nextIds;
  settings.title = titleForSelectionChange(settings);
  if (payload) settings = followLatest(settings, payload.series);
  syncFields();
  edit();
}
function buildCatalogue() {
  GROUPS.forEach((group, index) => {
    const section = element("section", "group");
    section.append(element("h3", "", group));
    for (const commodity of CATALOGUE.filter((item) => item.group === index)) {
      const label = element("label", "commodity");
      label.title = commodity.reason;
      const input = element("input");
      input.type = "checkbox";
      input.setAttribute("aria-label", commodity.name);
      input.addEventListener("change", () => {
        if (input.checked && settings.ids.length >= 6) {
          input.checked = false;
          notify("Choose up to six series to keep the chart readable.");
          return;
        }
        updateSelection(
          input.checked
            ? [...settings.ids, commodity.id]
            : settings.ids.filter((id) => id !== commodity.id),
        );
      });
      const span = element("span", "", commodity.name);
      span.append(
        element(
          "small",
          "",
          commodity.indexOnly
            ? "Monthly · IMF index"
            : "Monthly · " + commodity.unit,
        ),
      );
      label.append(input, span);
      section.append(label);
      catalogueNodes.set(commodity.id, { label, input, section });
    }
    $("catalogue").append(section);
  });
}
function updateCatalogue() {
  const query = $("search").value.trim().toLowerCase();
  let matches = 0;
  for (const commodity of CATALOGUE) {
    const { label, input } = catalogueNodes.get(commodity.id);
    input.checked = settings.ids.includes(commodity.id);
    input.disabled =
      provenanceOf(payload || {}).origin === "frozen" &&
      !payload.series.some((series) => series.id === commodity.id);
    label.classList.toggle("selected", input.checked);
    label.hidden = ![commodity.name, commodity.reason, commodity.id]
      .join(" ")
      .toLowerCase()
      .includes(query);
    if (!label.hidden) matches++;
  }
  for (const section of $("catalogue").children)
    section.hidden = ![...section.querySelectorAll(".commodity")].some(
      (node) => !node.hidden,
    );
  $("count").textContent = settings.ids.length + " / 6";
  $("noMatches").hidden = matches > 0;
}
function buildEvents() {
  for (const event of EVENTS) {
    const row = element("div", "event-row");
    const label = element("label", "check"),
      input = element("input");
    input.type = "checkbox";
    input.setAttribute("aria-label", event.label);
    input.addEventListener("change", () => {
      settings.eventIds = input.checked
        ? [...settings.eventIds, event.id]
        : settings.eventIds.filter((id) => id !== event.id);
      edit();
    });
    const name = element("span", "", event.label),
      detail = element("small");
    name.append(detail);
    label.append(input, name);
    const source = element("a", "", "Source ↗");
    source.href = event.source;
    source.target = "_blank";
    source.rel = "noopener";
    source.setAttribute("aria-label", event.label + " source");
    row.append(label, source);
    $("eventList").append(row);
    eventNodes.set(event.id, { row, input, detail });
  }
}
function updateEvents() {
  $("eventOptions").hidden = !settings.events;
  let visible = 0;
  for (const event of EVENTS) {
    const { row, input, detail } = eventNodes.get(event.id);
    const inRange = event.date >= settings.start && event.date <= settings.end;
    input.checked = settings.eventIds.includes(event.id);
    row.classList.toggle("outside", !inRange);
    detail.textContent =
      dateLabel(event.date) + (inRange ? "" : " · outside chart range");
    if (inRange && input.checked) visible++;
  }
  $("eventCount").textContent =
    visible + " shown · " + settings.eventIds.length + " selected";
}
function buildColours() {
  for (const commodity of CATALOGUE) {
    const label = element("label", "colour-row", commodity.name),
      input = element("input");
    input.type = "color";
    input.setAttribute("aria-label", commodity.name + " line colour");
    input.addEventListener("input", () => {
      settings.colours[commodity.id] = input.value;
      edit();
    });
    label.append(input);
    $("seriesColours").append(label);
    colourNodes.set(commodity.id, { label, input });
  }
}
function updateColours() {
  const palette = chartPalette(settings);
  for (const [id, { label, input }] of colourNodes) {
    const index = settings.ids.indexOf(id);
    label.hidden = index < 0;
    if (index >= 0 && document.activeElement !== input)
      input.value = settings.colours[id] || palette[index];
  }
}
function updateChips() {
  const palette = chartPalette(settings);
  const chips = settings.ids.map((id, index) => {
    const commodity = CATALOGUE.find((item) => item.id === id),
      chip = element("div", "series-chip");
    const swatch = element("span", "swatch");
    swatch.style.backgroundColor = settings.colours[id] || palette[index];
    swatch.setAttribute("aria-hidden", "true");
    chip.append(swatch, element("span", "", commodity.name));
    for (const [direction, symbol] of [
      [-1, "‹"],
      [1, "›"],
    ]) {
      const button = action(
        symbol,
        () => {
          const next = index + direction;
          [settings.ids[index], settings.ids[next]] = [
            settings.ids[next],
            settings.ids[index],
          ];
          edit();
        },
        id + "-move-" + direction,
      );
      button.setAttribute(
        "aria-label",
        "Move " + commodity.name + (direction < 0 ? " earlier" : " later"),
      );
      button.disabled =
        index + direction < 0 || index + direction >= settings.ids.length;
      chip.append(button);
    }
    const remove = action(
      "×",
      () => {
        updateSelection(settings.ids.filter((selected) => selected !== id));
      },
      id + "-remove",
    );
    remove.setAttribute("aria-label", "Remove " + commodity.name);
    chip.append(remove);
    return chip;
  });
  replaceKeepingFocus($("selectedSeries"), chips);
  $("selectionEmpty").hidden = settings.ids.length > 0;
}
function updatePresetState() {
  const preset = PRESETS.find(
    (candidate) =>
      candidate.ids.join("|") === settings.ids.join("|") &&
      candidate.title === settings.title,
  );
  $("presetName").textContent = preset ? preset.name : "Custom selection";
  [...$("presets").children].forEach((button, i) => {
    button.setAttribute("aria-pressed", String(PRESETS[i] === preset));
    button.disabled =
      provenanceOf(payload || {}).origin === "frozen" &&
      PRESETS[i].ids.some(
        (id) => !payload.series.some((series) => series.id === id),
      );
  });
}
function updateRanges() {
  if (!payload) return;
  const active = activeRange(settings, payload.series);
  for (const button of $("ranges").querySelectorAll("button")) {
    const chosen = button.dataset.years === active;
    button.classList.toggle("chosen", chosen);
    button.setAttribute("aria-pressed", String(chosen));
  }
  $("customRange").hidden = active !== "custom";
  const latest = latestForSelection(payload.series, settings.ids);
  $("rangeInfo").textContent = latest
    ? "Chart ends " +
      (settings.end ? dateLabel(settings.end) : "—") +
      " · Latest selected observation " +
      dateLabel(latest)
    : "Choose a series to see available dates.";
}
function fieldError(id, fields, message) {
  $(id).textContent = message;
  $(id).hidden = !message;
  for (const field of fields)
    $(field).setAttribute("aria-invalid", String(Boolean(message)));
}
function validationMessage() {
  const validMonth = (value) =>
    /^\d{4}-(0[1-9]|1[0-2])$/.test(value) &&
    +value.slice(0, 4) >= 1900 &&
    +value.slice(0, 4) <= 2100;
  const dateError =
    !validMonth(settings.start) ||
    !validMonth(settings.end) ||
    settings.start > settings.end
      ? "Choose a valid range between 1900 and 2100; the start must not follow the end."
      : "";
  const baseError =
    settings.mode === "index" &&
    settings.base &&
    (!validMonth(settings.base) ||
      settings.base < settings.start ||
      settings.base > settings.end)
      ? "The base month must be within the chart range."
      : "";
  const boundsError =
    settings.scale === "manual" &&
    (settings.yMin === "" ||
      settings.yMax === "" ||
      !Number.isFinite(+settings.yMin) ||
      !Number.isFinite(+settings.yMax) ||
      +settings.yMax <= +settings.yMin)
      ? "Enter both bounds; the maximum must exceed the minimum."
      : "";
  const outputError =
    !Number.isInteger(settings.width) ||
    settings.width < 1200 ||
    settings.width > 6000 ||
    !Number.isFinite(settings.physicalWidthMm) ||
    settings.physicalWidthMm < 85 ||
    settings.physicalWidthMm > 320
      ? "Choose 1200–6000 pixels and a print width of 85–320 mm."
      : "";
  fieldError("dateError", ["start", "end"], dateError);
  fieldError("baseError", ["base"], baseError);
  fieldError("boundsError", ["yMin", "yMax"], boundsError);
  fieldError("outputError", ["width", "physicalWidthMm"], outputError);
  const units = [
    ...new Set(
      settings.ids.map((id) => CATALOGUE.find((item) => item.id === id).unit),
    ),
  ];
  const conflict = settings.mode === "native" && units.length > 1;
  $("unitConflict").hidden = !conflict;
  $("unitConflictText").textContent =
    "These selected benchmarks use different units: " +
    units.join(", ") +
    ". Use indices to compare their movements.";
  $("modeHint").textContent =
    settings.mode === "index"
      ? "Compare movements across different units."
      : settings.mode === "native"
        ? "Original values require matching units."
        : settings.mode === "yoy"
          ? "Exactly the same month one year earlier."
          : "Exactly one calendar month earlier.";
  if (!conflict && units.length > 1)
    $("modeHint").textContent +=
      " Original prices are unavailable for this mixed-unit selection.";
  return (
    dateError ||
    baseError ||
    boundsError ||
    outputError ||
    (conflict ? "Choose indexed comparison or series with matching units." : "")
  );
}
function setExportState() {
  const disabled = !valid || exporting;
  for (const id of [
    "exportTop",
    "exportMenuButton",
    "svg",
    "csv",
    "recipe",
    "freeze",
    "save",
  ])
    $(id).disabled = disabled;
  $("updateSaved").disabled =
    disabled ||
    !openedChartId ||
    !saved.some((record) => record.id === openedChartId);
  $("exportTop").textContent = exporting ? "Preparing PNG…" : "Download PNG";
}
function renderDetails() {
  const articles = settings.ids.map((id) => {
    const known = CATALOGUE.find((item) => item.id === id),
      series = payload?.series.find((item) => item.id === id);
    const article = element("article");
    article.append(element("strong", "", known.name + " · " + id));
    article.append(
      element(
        "p",
        "",
        known.reason +
          " " +
          known.detail +
          (series?.points.length
            ? " Available " +
              dateLabel(series.points[0][0]) +
              "–" +
              dateLabel(series.points.at(-1)[0]) +
              "."
            : ""),
      ),
    );
    return article;
  });
  $("benchmarkDetails").replaceChildren(...articles);
}
function renderInsights() {
  $("insights").hidden = !settings.showInsights;
  $("insightMethod").hidden = !settings.showInsights;
  if (!settings.showInsights) return;
  const palette = chartPalette(settings);
  const cards = current.series.flatMap((series, index) => {
    const summary = seriesSummary(series.points);
    if (!summary) return [];
    const card = element("article", "insight");
    card.style.setProperty(
      "--series-colour",
      settings.colours[series.id] || palette[index % palette.length],
    );
    card.append(
      element("strong", "", series.name),
      element(
        "span",
        "value",
        numberLabel(summary.last.value) +
          (["yoy", "mom"].includes(settings.mode) ? "%" : ""),
      ),
    );
    card.append(
      element("small", "", dateLabel(summary.last.date) + " · " + current.unit),
    );
    if (["yoy", "mom"].includes(settings.mode)) {
      card.append(
        element(
          "small",
          "",
          "Change since first displayed month: " +
            numberLabel(summary.difference) +
            " percentage points",
        ),
      );
    } else {
      card.append(
        element(
          "small",
          "",
          "Since " +
            dateLabel(summary.first.date) +
            ": " +
            (summary.change === null
              ? "not defined for a nonpositive start"
              : numberLabel(summary.change) + "%"),
        ),
      );
      card.append(
        element(
          "small",
          "",
          "Peak to latest: " +
            (summary.fromPeak === null
              ? "not defined"
              : numberLabel(summary.fromPeak) + "%"),
        ),
      );
    }
    const missing = series.points.filter((point) => point.raw === null).length;
    card.append(
      element(
        "small",
        "",
        missing
          ? missing + " months without raw observations in range"
          : "Complete raw monthly coverage in range",
      ),
    );
    return [card];
  });
  $("insights").replaceChildren(...cards);
}
function render() {
  updateCatalogue();
  updateEvents();
  updateColours();
  updateChips();
  updatePresetState();
  updateRanges();
  $("baseField").hidden = settings.mode !== "index";
  $("bounds").hidden = settings.scale !== "manual";
  const message = validationMessage();
  const height = Math.round(settings.width * aspectRatio(settings.aspect));
  $("sizeBadge").textContent =
    settings.width +
    " × " +
    height +
    " px · " +
    settings.physicalWidthMm +
    " mm print width";
  $("outputInfo").textContent =
    Math.round(settings.width / (settings.physicalWidthMm / 25.4)) +
    " dpi at this print width. SVG remains vector.";
  renderDetails();
  if (!payload) {
    setExportState();
    return;
  }
  try {
    if (message) throw new Error(message);
    const next = chartData(payload.series, settings);
    const nextRendered = renderChart(next, settings, payload);
    current = next;
    rendered = nextRendered;
    if ($("notationBlock").value !== rendered.notation)
      $("notationBlock").value = rendered.notation;
    $("resetNotation").disabled =
      settings.notationBlock === null &&
      settings.sourceNotation === DEFAULTS.sourceNotation;
    valid = true;
    $("chart").innerHTML = rendered.svg;
    $("hover").hidden = true;
    $("crosshair").hidden = true;
    $("chartError").hidden = true;
    $("previewMeta").textContent =
      "Monthly observations · " +
      (settings.smooth > 1
        ? settings.smooth + "-month trailing average"
        : "no smoothing") +
      (rendered.clipped ? " · values outside custom bounds are omitted" : "");
    renderInsights();
  } catch (error) {
    valid = false;
    $("chartError").replaceChildren(
      element("strong", "", error.message),
      element(
        "p",
        "",
        rendered
          ? "Showing your last valid preview. Exports are paused until these settings are corrected."
          : "Adjust the settings to create your chart.",
      ),
    );
    $("chartError").hidden = false;
  }
  updatePreview();
  setExportState();
}
function showStatus() {
  if (!payload) return;
  const latest = latestMonth(payload.series),
    state = provenanceOf(payload);
  $("dataStatus").textContent =
    provenanceLabel(payload) +
    " · latest " +
    dateLabel(latest, true) +
    " · " +
    payload.series.length +
    " benchmarks · retrieved " +
    payload.retrievedAt.slice(0, 10) +
    " UTC";
  document
    .querySelector(".data-bar")
    .classList.toggle(
      "warning",
      state.refreshStatus === "failed" || state.origin === "bundled",
    );
  $("snapshotInfo").textContent =
    provenanceLabel(payload) +
    ". Retrieved " +
    payload.retrievedAt +
    ". Latest observation: " +
    dateLabel(latest, true) +
    ".";
  const frozen = state.origin === "frozen";
  $("frozenBar").hidden = !frozen;
  $("refresh").disabled = refreshing || frozen;
  $("followLatest").disabled = frozen;
}
async function fetchPayload(path) {
  const response = await fetch(path);
  if (!response.ok) {
    const error = new Error("Data request failed.");
    error.status = response.status;
    throw error;
  }
  const data = await response.json();
  if (
    !Array.isArray(data.series) ||
    !data.series.length ||
    !Number.isFinite(Date.parse(data.retrievedAt))
  ) {
    throw new Error("The data response is invalid.");
  }
  validateCoverage(data.series, data.series);
  return data;
}
async function loadBundledSnapshot() {
  const { SNAPSHOT } = await import("./snapshot.js");
  return {
    ...SNAPSHOT,
    origin: "bundled",
    refreshStatus: "idle",
    coverage: coverageOf(SNAPSHOT.series),
    appVersion: APP_VERSION,
  };
}
async function fetchDirectIMF() {
  const codes = CATALOGUE.map((series) => series.id).join("+");
  const url = API_BASE + "G001." + codes + ".USD+INDEX.M";
  const response = await fetch(url, {
    headers: { Accept: "application/vnd.sdmx.data+csv;version=2.0" },
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error("IMF response " + response.status);
  const series = normaliseRows(parseCSV(await response.text()), CATALOGUE);
  const coverage = validateCoverage(
    series,
    (apiPayload || payload || { series }).series,
  );
  return {
    series,
    coverage,
    retrievedAt: new Date().toISOString(),
    sourceUrl: SOURCE_URL,
    apiUrl: url,
    dataset: "IMF.RES:PCPS(9.0.0)",
    frequency: "M",
    origin: "api",
    refreshStatus: "success",
    snapshot: false,
    fallback: false,
    cached: false,
    appVersion: APP_VERSION,
  };
}
async function refresh(force = false) {
  if (refreshing || provenanceOf(payload || {}).origin === "frozen") return;
  refreshing = true;
  $("refresh").disabled = true;
  $("refresh").textContent = "Connecting to IMF…";
  let staticHost = false;
  try {
    let incoming;
    try {
      incoming = await fetchPayload("./api/data" + (force ? "?refresh=1" : ""));
    } catch (error) {
      if (error?.status !== 404) throw error;
      staticHost = true;
      incoming = await fetchDirectIMF();
    }
    apiPayload = retainPayload(apiPayload, incoming);
    // A frozen briefing may have been opened while this request was in flight.
    if (provenanceOf(payload || {}).origin !== "frozen") {
      payload = retainPayload(payload, apiPayload);
      settings = followLatest(settings, payload.series);
      syncFields();
      showStatus();
      render();
      if (force)
        notify(
          provenanceOf(payload).refreshStatus === "failed"
            ? "Refresh failed. Previous observations and their retrieval date are retained."
            : "IMF observations refreshed.",
        );
    }
  } catch {
    if (staticHost && !force && payload) {
      // Static hosts (e.g. GitHub Pages) have no /api/data proxy; keep the bundled snapshot quietly.
      return;
    }
    if (apiPayload) apiPayload = { ...apiPayload, refreshStatus: "failed" };
    if (payload && provenanceOf(payload).origin !== "frozen") {
      payload = { ...payload, refreshStatus: "failed" };
      showStatus();
      render();
    } else if (!payload)
      $("dataStatus").textContent =
        "Data could not be loaded. Use Refresh IMF data to retry.";
    if (force)
      notify(
        staticHost
          ? "Live IMF refresh is blocked on static hosting. Showing the bundled snapshot."
          : "The connection failed. Available observations were retained.",
      );
  } finally {
    refreshing = false;
    $("refresh").textContent = "Refresh IMF data";
    showStatus();
  }
}
async function init() {
  syncFields();
  renderSaved();
  render();
  let snapshot = null;
  try {
    snapshot = await fetchPayload("./api/snapshot");
  } catch {
    try {
      snapshot = await loadBundledSnapshot();
    } catch {
      /* The live request can still recover. */
    }
  }
  if (snapshot) {
    apiPayload = snapshot;
    if (!payload) {
      payload = snapshot;
      if (!userEditedDates) settings = followLatest(settings, payload.series);
      syncFields();
      showStatus();
      render();
    }
  }
  await refresh();
}

function switchEditor(name, focus = false) {
  for (const tab of tabs) {
    const selected = tab === name;
    $(tab + "Pane").hidden = !selected;
    $(tab + "Tab").setAttribute("aria-selected", String(selected));
    $(tab + "Tab").tabIndex = selected ? 0 : -1;
  }
  if (focus) $(name + "Tab").focus();
}
tabs.forEach((tab, index) => {
  $(tab + "Tab").addEventListener("click", () => switchEditor(tab));
  $(tab + "Tab").addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? tabs.length - 1
          : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) %
            tabs.length;
    switchEditor(tabs[next], true);
  });
});
function closeEditor() {
  document.body.classList.remove("editor-open");
  $("editor").removeAttribute("role");
  $("editor").removeAttribute("aria-modal");
  $("openEditor").focus();
}
$("openEditor").addEventListener("click", () => {
  document.body.classList.add("editor-open");
  $("editor").setAttribute("role", "dialog");
  $("editor").setAttribute("aria-modal", "true");
  $("closeEditor").focus();
});
$("closeEditor").addEventListener("click", closeEditor);
$("editor").addEventListener("keydown", (event) => {
  if (!document.body.classList.contains("editor-open")) return;
  if (event.key === "Escape") {
    closeEditor();
    return;
  }
  if (event.key !== "Tab") return;
  const focusable = [
    ...$("editor").querySelectorAll(
      "button, input, select, textarea, summary, a[href]",
    ),
  ].filter(
    (node) =>
      !node.disabled && node.tabIndex >= 0 && node.getClientRects().length,
  );
  const first = focusable[0],
    last = focusable.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
const mobileMedia = matchMedia("(max-width: 760px)");
mobileMedia.addEventListener("change", () => {
  document.body.classList.remove("editor-open");
  $("editor").removeAttribute("role");
  $("editor").removeAttribute("aria-modal");
});

for (const field of fieldNames) {
  $(field).addEventListener("input", () => {
    settings[field] =
      typeof DEFAULTS[field] === "boolean"
        ? $(field).checked
        : typeof DEFAULTS[field] === "number"
          ? $(field).value === ""
            ? NaN
            : Number($(field).value)
          : $(field).value;
    if (["start", "end"].includes(field)) {
      settings.followLatest = false;
      settings.rangeYears = -1;
      userEditedDates = true;
    }
    if (field === "followLatest" && payload)
      settings = followLatest(settings, payload.series);
    if (field === "outputPreset" && OUTPUT_PRESETS[settings.outputPreset])
      Object.assign(settings, OUTPUT_PRESETS[settings.outputPreset]);
    if (["width", "physicalWidthMm", "aspect"].includes(field))
      settings.outputPreset = "custom";
    if (field === "palette") settings.colours = {};
    // Leave partially entered fields alone; other controls can safely be synchronised.
    for (const name of fieldNames.filter((name) => name !== field)) {
      if (typeof DEFAULTS[name] === "boolean") $(name).checked = settings[name];
      else $(name).value = fieldValue(name);
    }
    edit();
  });
}
$("resetNotation").addEventListener("click", () => {
  settings.notationBlock = null;
  settings.sourceNotation = DEFAULTS.sourceNotation;
  edit();
});
$("search").addEventListener("input", updateCatalogue);
$("clear").addEventListener("click", () => {
  updateSelection([]);
});
$("useIndex").addEventListener("click", () => {
  settings.mode = "index";
  settings.base = "";
  syncFields();
  edit();
});
$("eventsInRange").addEventListener("click", () => {
  settings.eventIds = EVENTS.filter(
    (event) => event.date >= settings.start && event.date <= settings.end,
  ).map((event) => event.id);
  edit();
});
$("eventsNone").addEventListener("click", () => {
  settings.eventIds = [];
  edit();
});
$("refresh").addEventListener("click", () => refresh(true));
for (const preset of PRESETS) {
  const button = action(preset.name, () => {
    settings.ids = [...preset.ids];
    settings.title = preset.title;
    settings.mode = "index";
    settings.base = "";
    settings.colours = {};
    settings.scale = "auto";
    if (payload) settings = followLatest(settings, payload.series);
    syncFields();
    edit();
  });
  button.setAttribute("aria-pressed", "false");
  $("presets").append(button);
}
for (const button of $("ranges").querySelectorAll("button")) {
  button.addEventListener("click", () => {
    if (!payload) return;
    settings.rangeYears = Number(button.dataset.years);
    const selected = payload.series.filter((series) =>
      settings.ids.includes(series.id),
    );
    const end = latestForSelection(payload.series, settings.ids);
    if (!end) return;
    settings.end = end;
    settings.start = settings.rangeYears
      ? monthString(monthNumber(end) - settings.rangeYears * 12)
      : selected
          .map((series) => series.points[0]?.[0])
          .filter(Boolean)
          .sort()[0];
    settings.base = "";
    userEditedDates = true;
    syncFields();
    edit();
  });
}
function switchMain(method) {
  $("studio").hidden = method;
  $("methodology").hidden = !method;
  $("studioTab").classList.toggle("active", !method);
  $("methodTab").classList.toggle("active", method);
  $("studioTab").setAttribute("aria-current", method ? "false" : "page");
  $("methodTab").setAttribute("aria-current", method ? "page" : "false");
  window.scrollTo({ top: 0, behavior: "instant" });
  updatePreview();
}
$("studioTab").addEventListener("click", () => switchMain(false));
$("methodTab").addEventListener("click", () => switchMain(true));
$("back").addEventListener("click", () => switchMain(false));

function renderSaved() {
  const rows = saved.map((record) => {
    const row = element("div", "saved-item");
    row.append(element("span", "", record.settings.title || "Untitled chart"));
    row.append(
      action(
        "Open",
        async () => {
          if (provenanceOf(payload || {}).origin === "frozen") {
            payload = apiPayload;
            showStatus();
          }
          settings = validateRecipe(record);
          openedChartId = record.id;
          userEditedDates = true;
          if (payload) settings = followLatest(settings, payload.series);
          syncFields();
          render();
          renderSaved();
          if (!payload) await refresh();
          notify("Saved settings loaded using current observations.");
        },
        record.id + "-open",
      ),
    );
    row.append(
      action(
        "Remove",
        () => {
          const previous = saved;
          saved = saved.filter((item) => item.id !== record.id);
          if (!storeSaved()) {
            saved = previous;
            return;
          }
          removedChart = {
            record,
            index: previous.findIndex((item) => item.id === record.id),
          };
          renderSaved();
          setExportState();
          notify("Saved chart removed.", true);
        },
        record.id + "-remove",
      ),
    );
    return row;
  });
  replaceKeepingFocus($("savedCharts"), rows);
  $("savedInfo").textContent =
    openedChartId && saved.some((record) => record.id === openedChartId)
      ? "An existing chart is open. Update it explicitly or save a new copy."
      : saved.length + " saved charts in this browser.";
  setExportState();
}
$("save").addEventListener("click", () => {
  if (!valid) return;
  if (saved.length >= 20) {
    notify(
      "You have 20 saved charts. Remove one or download a settings recipe.",
    );
    return;
  }
  const record = {
    id: crypto.randomUUID(),
    ...recipeFor(settings),
    updatedAt: new Date().toISOString(),
  };
  const previous = saved;
  saved = [record, ...saved];
  if (!storeSaved()) {
    saved = previous;
    return;
  }
  openedChartId = record.id;
  renderSaved();
  notify("A new chart copy was saved.");
});
$("updateSaved").addEventListener("click", () => {
  if (!valid || !openedChartId) return;
  const previous = saved;
  saved = saved.map((record) =>
    record.id === openedChartId
      ? {
          id: record.id,
          ...recipeFor(settings),
          updatedAt: new Date().toISOString(),
        }
      : record,
  );
  if (!storeSaved()) {
    saved = previous;
    return;
  }
  renderSaved();
  notify("The open saved chart was updated.");
});
$("undo").addEventListener("click", () => {
  if (!removedChart) return;
  if (saved.length >= 20) {
    notify("Remove another saved chart before restoring this one.", true);
    return;
  }
  const previous = [...saved];
  saved.splice(removedChart.index, 0, removedChart.record);
  if (!storeSaved()) {
    saved = previous;
    return;
  }
  removedChart = null;
  renderSaved();
  notify("Saved chart restored.");
});
$("reset").addEventListener("click", () => {
  settings = structuredClone(DEFAULTS);
  openedChartId = null;
  userEditedDates = false;
  if (provenanceOf(payload || {}).origin === "frozen") {
    settings.ids = payload.series.map((series) => series.id).slice(0, 6);
    settings.title = "Commodity prices";
  }
  if (payload) settings = followLatest(settings, payload.series);
  if (provenanceOf(payload || {}).origin === "frozen")
    settings.followLatest = false;
  $("search").value = "";
  syncFields();
  render();
  renderSaved();
  notify("Chart settings reset.");
});

function fileName() {
  return (
    (String(settings.title || "commodity-chart")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 90) || "commodity-chart") +
    "-" +
    settings.end
  );
}
function closeExportMenu() {
  $("exportMenu").hidden = true;
  $("exportMenuButton").setAttribute("aria-expanded", "false");
}
$("exportMenuButton").addEventListener("click", () => {
  const open = $("exportMenu").hidden;
  $("exportMenu").hidden = !open;
  $("exportMenuButton").setAttribute("aria-expanded", String(open));
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".export-control")) closeExportMenu();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !$("exportMenu").hidden) {
    closeExportMenu();
    $("exportMenuButton").focus();
  }
});
$("exportTop").addEventListener("click", async () => {
  if (!valid || exporting) return;
  const snapshot = {
    chart: rendered,
    settings: structuredClone(settings),
    name: fileName(),
  };
  exporting = true;
  setExportState();
  try {
    const blob = await pngBlob(
      snapshot.chart.svg,
      snapshot.chart.width,
      snapshot.chart.height,
      snapshot.settings.physicalWidthMm,
    );
    download(blob, snapshot.name + ".png");
    notify(
      "PNG downloaded · " +
        snapshot.chart.width +
        " × " +
        snapshot.chart.height +
        " px · " +
        snapshot.settings.physicalWidthMm +
        " mm print width.",
    );
  } catch (error) {
    notify(error.message);
  } finally {
    exporting = false;
    setExportState();
  }
});
for (const [id, extension, mime, content] of [
  ["svg", "svg", "image/svg+xml;charset=utf-8", () => rendered.svg],
  [
    "csv",
    "csv",
    "text/csv;charset=utf-8",
    () => auditCSV(current, settings, payload, rendered),
  ],
  [
    "recipe",
    "settings.json",
    "application/json",
    () => JSON.stringify(recipeFor(settings), null, 2),
  ],
  [
    "freeze",
    "briefing.json",
    "application/json",
    () => JSON.stringify(freezeBriefing(settings, payload), null, 2),
  ],
]) {
  $(id).addEventListener("click", () => {
    if (!valid) return;
    let value = content();
    if (id === "svg")
      value = value.replace(
        /width="\d+" height="\d+"/,
        'width="' +
          settings.physicalWidthMm +
          'mm" height="' +
          settings.physicalWidthMm * aspectRatio(settings.aspect) +
          'mm"',
      );
    download(new Blob([value], { type: mime }), fileName() + "." + extension);
    closeExportMenu();
    notify(
      id === "freeze"
        ? "Frozen briefing downloaded with exact observations, settings and provenance."
        : "Export downloaded.",
    );
  });
}
$("importRecipe").addEventListener("change", async (event) => {
  try {
    const file = event.target.files[0];
    if (!file) return;
    if (file.size > 5000000)
      throw new Error("Choose a recipe or briefing smaller than 5 MB.");
    const input = JSON.parse(await file.text());
    if (input.kind === "commodity-security-briefing") {
      const briefing = openBriefing(input);
      settings = briefing.settings;
      payload = briefing.payload;
      $("frozenInfo").textContent =
        "Created with version " +
        briefing.appVersion +
        ". Data stay fixed until you choose current IMF observations.";
    } else {
      settings = validateRecipe(input);
      if (provenanceOf(payload || {}).origin === "frozen") payload = apiPayload;
      if (payload) settings = followLatest(settings, payload.series);
    }
    openedChartId = null;
    userEditedDates = true;
    syncFields();
    showStatus();
    render();
    renderSaved();
    if (!payload) await refresh();
    notify(
      input.kind === "commodity-security-briefing"
        ? "Frozen briefing opened. Observations are locked."
        : "Settings recipe loaded using current observations.",
    );
  } catch (error) {
    notify(error.message);
  } finally {
    event.target.value = "";
  }
});
$("useCurrent").addEventListener("click", async () => {
  payload = apiPayload;
  if (payload) {
    showStatus();
    render();
  } else {
    $("frozenBar").hidden = true;
    $("refresh").disabled = false;
  }
  await refresh(true);
});

$("chart").addEventListener("pointermove", (event) => {
  if (!rendered || !current || !valid) return;
  const chart = $("chart");
  const rect = chart.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const x = ((event.clientX - rect.left) / rect.width) * rendered.plot.W;
  const y = ((event.clientY - rect.top) / rect.height) * rendered.plot.H;
  if (
    x < rendered.plot.left ||
    x > rendered.plot.right ||
    y < rendered.plot.top ||
    y > rendered.plot.bottom
  ) {
    $("hover").hidden = true;
    $("crosshair").hidden = true;
    return;
  }
  const span = Math.max(1, current.end - current.start);
  const month = Math.round(
    current.start +
      ((x - rendered.plot.left) / (rendered.plot.right - rendered.plot.left)) *
        span,
  );
  const monthX =
    rendered.plot.left +
    ((month - current.start) / span) *
      (rendered.plot.right - rendered.plot.left);
  const crosshair = $("crosshair");
  crosshair.style.left = (monthX / rendered.plot.W) * 100 + "%";
  crosshair.style.top = (rendered.plot.top / rendered.plot.H) * 100 + "%";
  crosshair.style.height =
    ((rendered.plot.bottom - rendered.plot.top) / rendered.plot.H) * 100 + "%";
  crosshair.hidden = false;

  const date = monthString(month),
    lines = [element("strong", "", dateLabel(date))];
  const palette = chartPalette(settings);
  current.series.forEach((series, index) => {
    const point = series.points.find((item) => item.date === date);
    const row = element("div", "hover-row");
    const swatch = element("span", "hover-swatch");
    swatch.style.backgroundColor =
      settings.colours[series.id] || palette[index % palette.length];
    row.append(
      swatch,
      element("span", "hover-name", series.name),
      element(
        "span",
        "hover-value",
        point?.value == null ? "—" : numberLabel(point.value),
      ),
    );
    lines.push(row);
  });
  const hover = $("hover");
  hover.replaceChildren(...lines);
  hover.hidden = false;

  // Place the tooltip beside the crosshair, flipping sides so it stays inside the card.
  const pxX = (monthX / rendered.plot.W) * rect.width;
  const pxY = event.clientY - rect.top;
  const tipWidth = hover.offsetWidth;
  const tipHeight = hover.offsetHeight;
  const gap = 12;
  const placeLeft = pxX + gap + tipWidth > rect.width - 8;
  const left = placeLeft
    ? Math.max(8, pxX - gap - tipWidth)
    : Math.min(rect.width - tipWidth - 8, pxX + gap);
  const plotTopPx = (rendered.plot.top / rendered.plot.H) * rect.height;
  const plotBottomPx = (rendered.plot.bottom / rendered.plot.H) * rect.height;
  const top = Math.max(
    Math.max(8, plotTopPx),
    Math.min(plotBottomPx - tipHeight, pxY - tipHeight / 2),
  );
  hover.style.left = Math.round(left) + "px";
  hover.style.top = Math.round(top) + "px";
});
$("chart").addEventListener("pointerleave", () => {
  $("hover").hidden = true;
  $("crosshair").hidden = true;
});

const updatePreview = installPreview({
  container: $("previewScroll"),
  button: $("zoom"),
});
buildCatalogue();
buildEvents();
buildColours();
init();
