import { visibleEvents } from "./events.js";
import { provenanceLabel } from "./data-state.js";
import { sourceNotationFor } from "./settings.js";

export const PALETTES = {
  security: ["#17595b", "#c3832e", "#48749b", "#ac546a", "#706894", "#647c3e"],
  accessible: [
    "#0072b2",
    "#d55e00",
    "#009e73",
    "#cc79a7",
    "#a66b00",
    "#606b74",
  ],
  mono: Array(6).fill("#142e39"),
};
export function chartPalette(settings) {
  if (settings.theme !== "dark")
    return PALETTES[settings.palette] || PALETTES.security;
  return settings.palette === "mono"
    ? Array(6).fill("#e2edef")
    : ["#73c6b7", "#efb866", "#7eb5e0", "#e58fa4", "#b6a6e0", "#afc987"];
}
export const escapeXML = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[char],
  );

export function dateLabel(date, full = false) {
  return new Date(date + "-01T00:00:00Z").toLocaleDateString("en-AU", {
    year: "numeric",
    month: full ? "long" : "short",
    timeZone: "UTC",
  });
}
export function numberLabel(value) {
  return value.toLocaleString("en-AU", {
    maximumFractionDigits:
      Math.abs(value) >= 10000 ? 0 : Math.abs(value) >= 100 ? 1 : 2,
  });
}

let measurementContext;
export function textWidth(value, size, font = "Arial") {
  if (typeof document !== "undefined") {
    measurementContext ||= document.createElement("canvas").getContext("2d");
    measurementContext.font = size + "px " + font;
    return measurementContext.measureText(value).width;
  }
  // Conservative server/test fallback; the browser uses actual font metrics.
  return [...String(value)].reduce(
    (sum, char) =>
      sum +
      size * (/[MW@%]/.test(char) ? 1 : /[il.,' ]/.test(char) ? 0.32 : 0.65),
    0,
  );
}
export function wrapText(value, maxWidth, size, font = "Arial") {
  const lines = [];
  let line = "";
  for (const word of String(value || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)) {
    if (line && textWidth(line + " " + word, size, font) <= maxWidth) {
      line += " " + word;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const char of word) {
      if (line && textWidth(line + char, size, font) > maxWidth) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}
export const aspectRatio = (aspect) =>
  ({ wide: 9 / 16, report: 3 / 4, square: 1, portrait: 4 / 3 })[aspect] ||
  9 / 16;

export function renderChart(data, settings, provenance) {
  const W = 1200,
    H = W * aspectRatio(settings.aspect);
  const physicalWidth = settings.physicalWidthMm || 280;
  const pt = W / ((physicalWidth / 25.4) * 72);
  const small = physicalWidth < 110;
  const font = settings.font === "serif" ? "Georgia" : "Arial";
  const sizes = {
    title: (small ? 13 : 16) * pt,
    subtitle: 10 * pt,
    legend: 8.5 * pt,
    axis: 9 * pt,
    source: 7.5 * pt,
    note: 8 * pt,
    event: 8 * pt,
  };
  const dark = settings.theme === "dark";
  const bg = dark
    ? "#102a36"
    : settings.theme === "warm"
      ? "#faf7ef"
      : "#ffffff";
  const ink = dark ? "#eaf1f2" : "#17333d";
  const muted = dark ? "#b5c7ce" : "#536a74";
  const grid = dark ? "#2e4753" : "#e1e7e9";
  const palette = chartPalette(settings);
  const colours = data.series.map(
    (series, i) => settings.colours?.[series.id] || palette[i % palette.length],
  );
  const dashes =
    settings.palette === "mono"
      ? ["", "10 5", "3 5", "14 4 3 4", "8 3 2 3", "2 3"]
      : [];
  const margin = Math.max(42, 12 * pt);
  const contentWidth = W - 2 * margin;
  const values = data.series.flatMap((series) =>
    series.points.map((point) => point.value).filter((value) => value !== null),
  );
  const logarithmic = settings.scale === "log";
  if (logarithmic && values.some((value) => value <= 0))
    throw new Error(
      "Logarithmic charts require positive values. Choose automatic scale.",
    );
  let min = Math.min(...values),
    max = Math.max(...values);
  if (settings.scale === "manual") {
    min = Number(settings.yMin);
    max = Number(settings.yMax);
    if (
      settings.yMin === "" ||
      settings.yMax === "" ||
      !Number.isFinite(min) ||
      !Number.isFinite(max) ||
      max <= min
    ) {
      throw new Error(
        "Enter valid vertical bounds; the maximum must exceed the minimum.",
      );
    }
  } else if (logarithmic) {
    min = Math.log10(min);
    max = Math.log10(max);
    const pad = (max - min || 0.2) * 0.08;
    min -= pad;
    max += pad;
  } else {
    if (settings.scale === "zero") {
      min = Math.min(0, min);
      max = Math.max(0, max);
    }
    const span = max - min || Math.max(Math.abs(max) * 0.2, 1);
    min -= span * 0.08;
    max += span * 0.08;
    const step = niceStep((max - min) / 5);
    min = Math.floor(min / step) * step;
    max = Math.ceil(max / step) * step;
    if (settings.scale === "zero" && values.every((value) => value >= 0))
      min = 0;
  }
  const clipped =
    settings.scale === "manual" &&
    values.some((value) => value < min || value > max);
  const allDates = data.series
    .flatMap((series) =>
      series.points
        .filter((point) => point.value !== null)
        .map((point) => point.date),
    )
    .sort();
  const latest = allDates.at(-1),
    earliest = allDates[0];
  const markedEvents = visibleEvents(
    settings,
    monthFromNumber(data.start),
    monthFromNumber(data.end),
  );
  const eventStyle = settings.eventStyle || "vertical";
  const sourceText = [
    sourceNotationFor(settings),
    "Observations " +
      dateLabel(earliest) +
      "–" +
      dateLabel(latest) +
      " · Retrieved " +
      provenance.retrievedAt.slice(0, 10) +
      " UTC.",
    provenanceLabel(provenance),
    settings.mode === "index"
      ? "Rebased to " +
        dateLabel(data.base) +
        " = 100. Nominal prices / IMF indices; not inflation adjusted."
      : settings.mode === "native"
        ? "Nominal benchmark prices / IMF indices; missing observations remain gaps."
        : (settings.mode === "yoy"
            ? "Change from the same month one year earlier."
            : "Change from the previous month.") +
          " Missing observations remain gaps.",
  ];
  if (settings.smooth > 1)
    sourceText.push(
      settings.smooth + "-month trailing average of the displayed measure.",
    );
  if (settings.scale === "manual")
    sourceText.push(
      "Custom vertical axis: " +
        min +
        "–" +
        max +
        (clipped ? "; values outside this range are omitted." : "."),
    );
  if (markedEvents.length)
    sourceText.push("Events give context and do not establish causation.");
  if (markedEvents.length && eventStyle === "key") {
    sourceText.push(
      ...markedEvents.map(
        (event, i) =>
          i + 1 + " · " + dateLabel(event.date) + ": " + event.label,
      ),
    );
  }
  const automaticNotation = sourceText.join("\n");
  const notation = settings.notationBlock ?? automaticNotation;
  const displayedNotation = notation.split(/\r?\n/);
  if (settings.credit) displayedNotation.push(settings.credit);
  const noteLines = wrapText(settings.note, contentWidth, sizes.note);
  const sourceLines = displayedNotation.flatMap((line) =>
    line.trim()
      ? wrapText(line, contentWidth, sizes.source)
      : notation.trim()
        ? [""]
        : [],
  );
  const footerHeight =
    noteLines.length * sizes.note * 1.35 +
    sourceLines.length * sizes.source * 1.3;
  const titleLines = wrapText(
    settings.title || "Commodity prices",
    contentWidth,
    sizes.title,
    font,
  );
  const subtitleLines = wrapText(
    settings.subtitle,
    contentWidth,
    sizes.subtitle,
  );
  let cursor = margin + sizes.title;
  const text = (x, y, value, size = sizes.axis, fill = ink, extra = "") =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" fill="' +
    fill +
    '" font-size="' +
    size +
    '" ' +
    extra +
    ">" +
    escapeXML(value) +
    "</text>";
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    settings.width +
    '" height="' +
    Math.round((settings.width * H) / W) +
    '" viewBox="0 0 ' +
    W +
    " " +
    H +
    '" role="img" aria-labelledby="chart-title chart-desc">' +
    '<title id="chart-title">' +
    escapeXML(settings.title || "Commodity prices") +
    '</title><desc id="chart-desc">' +
    escapeXML(
      data.unit +
        "; " +
        data.series.map((series) => series.name).join(", ") +
        "; monthly IMF data. " +
        (settings.note || ""),
    ) +
    '</desc><rect width="' +
    W +
    '" height="' +
    H +
    '" fill="' +
    bg +
    '"/><g font-family="Arial, Helvetica, sans-serif">';
  titleLines.forEach((line) => {
    svg += text(
      margin,
      cursor,
      line,
      sizes.title,
      ink,
      'font-family="' +
        font +
        '" font-weight="' +
        (settings.font === "serif" ? 400 : 600) +
        '"',
    );
    cursor += sizes.title * 1.17;
  });
  subtitleLines.forEach((line) => {
    svg += text(margin, cursor, line, sizes.subtitle, muted);
    cursor += sizes.subtitle * 1.3;
  });
  cursor += 8 * pt;
  const columns = small ? 1 : physicalWidth < 190 ? 2 : 3;
  const columnWidth = contentWidth / columns;
  const legendRows = [];
  for (let i = 0; i < data.series.length; i += columns) {
    legendRows.push(
      data.series
        .slice(i, i + columns)
        .map((series) =>
          wrapText(series.name, columnWidth - 28 * pt, sizes.legend),
        ),
    );
  }
  let seriesIndex = 0;
  for (const row of legendRows) {
    row.forEach((lines, column) => {
      const index = seriesIndex++,
        x = margin + column * columnWidth;
      svg +=
        '<line x1="' +
        x +
        '" x2="' +
        (x + 14 * pt) +
        '" y1="' +
        cursor +
        '" y2="' +
        cursor +
        '" stroke="' +
        colours[index] +
        '" stroke-width="' +
        1.5 * pt +
        '" stroke-dasharray="' +
        (dashes[index] || "") +
        '"/>';
      lines.forEach((line, j) => {
        svg += text(
          x + 19 * pt,
          cursor + sizes.legend * (0.3 + 1.2 * j),
          line,
          sizes.legend,
        );
      });
    });
    cursor +=
      Math.max(...row.map((lines) => lines.length)) * sizes.legend * 1.2 +
      5 * pt;
  }
  const tickStep = niceStep((max - min) / 5);
  const ticks = logarithmic
    ? Array.from({ length: 6 }, (_, i) => min + ((max - min) * i) / 5)
    : [];
  if (!logarithmic)
    for (
      let value = Math.ceil(min / tickStep) * tickStep;
      value <= max + tickStep * 0.001;
      value += tickStep
    )
      ticks.push(value);
  const widestTick = Math.max(
    ...ticks.map((value) =>
      textWidth(numberLabel(logarithmic ? 10 ** value : value), sizes.axis),
    ),
  );
  const left = Math.max(margin, widestTick + 12 * pt);
  const endingWidth = Math.max(
    0,
    ...data.series.map((series) => {
      const last = series.points.filter((point) => point.value !== null).at(-1);
      return last ? textWidth(numberLabel(last.value), sizes.axis) : 0;
    }),
  );
  const right = W - margin - (settings.endLabels ? endingWidth + 12 * pt : 0);
  const unitLines = wrapText(
    data.unit + (logarithmic ? " · log scale" : ""),
    right - left,
    sizes.axis,
  );
  const top = cursor + unitLines.length * sizes.axis * 1.2 + 8 * pt;
  const bottom = H - margin - footerHeight - 36 * pt;
  if (bottom - top < Math.max(130, 35 * pt))
    throw new Error(
      "This format has too little space for the chart. Use a taller format, larger print width, or shorter text.",
    );
  unitLines.forEach((line, i) => {
    svg += text(
      left,
      cursor + (i + 1) * sizes.axis * 1.2,
      line,
      sizes.axis,
      muted,
    );
  });
  const x = (month) =>
    left +
    ((month - data.start) / Math.max(1, data.end - data.start)) *
      (right - left);
  const y = (value) =>
    bottom -
    (((logarithmic ? Math.log10(value) : value) - min) / (max - min)) *
      (bottom - top);
  svg +=
    '<defs><clipPath id="plot-clip"><rect x="' +
    left +
    '" y="' +
    top +
    '" width="' +
    (right - left) +
    '" height="' +
    (bottom - top) +
    '"/></clipPath></defs>';
  for (const value of ticks) {
    const actual = logarithmic ? 10 ** value : value,
      yy = y(actual);
    if (settings.grid)
      svg +=
        '<line x1="' +
        left +
        '" x2="' +
        right +
        '" y1="' +
        yy +
        '" y2="' +
        yy +
        '" stroke="' +
        grid +
        '"/>';
    svg += text(
      left - 7 * pt,
      yy + sizes.axis * 0.3,
      numberLabel(actual),
      sizes.axis,
      muted,
      'text-anchor="end"',
    );
  }
  const reference =
    settings.mode === "index"
      ? 100
      : ["yoy", "mom"].includes(settings.mode)
        ? 0
        : null;
  if (
    reference !== null &&
    (!logarithmic || reference > 0) &&
    y(reference) >= top &&
    y(reference) <= bottom
  ) {
    svg +=
      '<line x1="' +
      left +
      '" x2="' +
      right +
      '" y1="' +
      y(reference) +
      '" y2="' +
      y(reference) +
      '" stroke="' +
      muted +
      '" stroke-dasharray="4 5"/>';
  }
  const dateTicks = small ? 3 : 5;
  const step = Math.max(1, Math.ceil((data.end - data.start) / dateTicks));
  for (let month = data.start; month <= data.end; month += step) {
    svg += text(
      x(month),
      bottom + 14 * pt,
      dateLabel(monthFromNumber(month)),
      sizes.axis,
      muted,
      'text-anchor="middle"',
    );
  }
  const eventLabels = [];
  markedEvents.forEach((event, i) => {
    const xx = x(monthNumberFromString(event.date));
    svg +=
      '<g data-event="' +
      event.id +
      '"><title>' +
      escapeXML(dateLabel(event.date) + ": " + event.label) +
      '</title><line x1="' +
      xx +
      '" x2="' +
      xx +
      '" y1="' +
      top +
      '" y2="' +
      bottom +
      '" stroke="' +
      muted +
      '" stroke-dasharray="3 5" stroke-opacity=".55"/></g>';
    if (eventStyle === "key") {
      svg += text(
        xx,
        top + sizes.event,
        String(i + 1),
        sizes.event,
        muted,
        'text-anchor="middle" paint-order="stroke" stroke="' +
          bg +
          '" stroke-width="5"',
      );
    } else if (eventStyle === "vertical") {
      const lines = wrapText(
        event.label,
        Math.min((bottom - top) * 0.65, 90 * pt),
        sizes.event,
      );
      const width = lines.length * sizes.event * 1.3;
      const height =
        Math.max(...lines.map((line) => textWidth(line, sizes.event))) + 4 * pt;
      const candidates = [xx + 4 * pt, xx - 4 * pt - width].filter(
        (lx) => lx >= left && lx + width <= right,
      );
      let box;
      for (
        let yy = top + 5 * pt;
        yy + height <= bottom && !box;
        yy += height + 5 * pt
      ) {
        for (const lx of candidates) {
          const candidate = { x: lx, y: yy, width, height };
          if (
            !eventLabels.some(
              (other) =>
                candidate.x < other.x + other.width &&
                candidate.x + width > other.x &&
                candidate.y < other.y + other.height &&
                candidate.y + height > other.y,
            )
          ) {
            box = candidate;
            break;
          }
        }
      }
      if (!box)
        throw new Error(
          "Event names do not fit this range. Use the compact event key or fewer events.",
        );
      eventLabels.push({ ...box, id: event.id, xx, lines, label: event.label });
    }
  });
  const endings = [];
  data.series.forEach((series, i) => {
    let path = "",
      pen = false;
    for (const point of series.points) {
      if (point.value === null) {
        pen = false;
        continue;
      }
      path +=
        (pen ? " L" : "M") +
        x(monthNumberFromString(point.date)).toFixed(2) +
        " " +
        y(point.value).toFixed(2);
      pen = true;
    }
    svg +=
      '<path d="' +
      path +
      '" clip-path="url(#plot-clip)" fill="none" stroke="' +
      colours[i] +
      '" stroke-width="' +
      (settings.lineWidth * pt) / 1.8 +
      '" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="' +
      (dashes[i] || "") +
      '"/>';
    const last = series.points.filter((point) => point.value !== null).at(-1);
    if (last && y(last.value) >= top && y(last.value) <= bottom) {
      const xx = x(monthNumberFromString(last.date)),
        yy = y(last.value);
      svg +=
        '<circle cx="' +
        xx +
        '" cy="' +
        yy +
        '" r="' +
        1.8 * pt +
        '" fill="' +
        colours[i] +
        '"/>';
      endings.push({ i, value: last.value, xx, yy, labelY: yy });
    }
  });
  if (settings.endLabels) {
    endings.sort((a, b) => a.yy - b.yy);
    endings.forEach((end, i) => {
      end.labelY = Math.max(
        end.yy,
        i ? endings[i - 1].labelY + sizes.axis * 1.3 : top + sizes.axis,
      );
    });
    if (endings.at(-1)?.labelY > bottom) {
      endings.at(-1).labelY = bottom;
      for (let i = endings.length - 2; i >= 0; i--)
        endings[i].labelY = Math.min(
          endings[i].labelY,
          endings[i + 1].labelY - sizes.axis * 1.3,
        );
    }
    for (const end of endings) {
      svg +=
        '<path d="M' +
        end.xx +
        " " +
        end.yy +
        " L" +
        (right + 4 * pt) +
        " " +
        end.labelY +
        '" stroke="' +
        colours[end.i] +
        '" fill="none"/>';
      svg += text(
        right + 6 * pt,
        end.labelY + sizes.axis * 0.3,
        numberLabel(end.value),
        sizes.axis,
        colours[end.i],
      );
    }
  }
  for (const event of eventLabels) {
    svg +=
      '<g class="event-label" data-event-label="' +
      event.id +
      '" aria-label="' +
      escapeXML(event.label) +
      '">';
    event.lines.forEach((line, i) => {
      const xx = event.x + sizes.event + i * sizes.event * 1.3;
      svg += text(
        xx,
        event.y,
        line,
        sizes.event,
        muted,
        'transform="rotate(-90 ' +
          xx +
          " " +
          event.y +
          ')" text-anchor="end" paint-order="stroke" stroke="' +
          bg +
          '" stroke-width="4"',
      );
    });
    svg += "</g>";
  }
  cursor = H - margin - footerHeight;
  svg +=
    '<line x1="' +
    margin +
    '" x2="' +
    (W - margin) +
    '" y1="' +
    (cursor - 7 * pt) +
    '" y2="' +
    (cursor - 7 * pt) +
    '" stroke="' +
    grid +
    '"/>';
  for (const line of noteLines) {
    cursor += sizes.note * 1.35;
    svg += text(margin, cursor, line, sizes.note);
  }
  for (const line of sourceLines) {
    cursor += sizes.source * 1.3;
    svg += text(margin, cursor, line, sizes.source, muted);
  }
  svg += "</g></svg>";
  return {
    svg,
    notation,
    automaticNotation,
    eventLabels,
    plot: { left, right, top, bottom, W, H },
    latest,
    colours,
    clipped,
    width: settings.width,
    height: Math.round((settings.width * H) / W),
    physicalWidthMm: physicalWidth,
    typography: { axisPt: 9, sourcePt: 7.5 },
  };
}
function monthFromNumber(month) {
  return (
    Math.floor(month / 12) + "-" + String((month % 12) + 1).padStart(2, "0")
  );
}
function monthNumberFromString(date) {
  return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
}
function niceStep(value) {
  const power = 10 ** Math.floor(Math.log10(value || 1)),
    fraction = value / power;
  return (
    (fraction <= 1
      ? 1
      : fraction <= 2
        ? 2
        : fraction <= 2.5
          ? 2.5
          : fraction <= 5
            ? 5
            : 10) * power
  );
}
