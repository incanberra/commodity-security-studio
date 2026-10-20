import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { SNAPSHOT } from "../../src/snapshot.js";
import { DEFAULTS } from "../../src/settings.js";

test("fit preview contains the whole chart; enlarge and return work at every screen size", async ({
  page,
}) => {
  const card = page.locator(".chart-card");
  const scroll = page.locator("#previewScroll");
  async function expectFitted() {
    await expect
      .poll(async () => {
        const rect = await card.boundingBox();
        return rect.y + rect.height;
      })
      .toBeLessThanOrEqual(page.viewportSize().height - 12);
    await expect
      .poll(async () =>
        scroll.evaluate(
          (node) =>
            node.scrollWidth <= node.clientWidth + 1 &&
            node.scrollHeight <= node.clientHeight + 1,
        ),
      )
      .toBe(true);
  }

  await expectFitted();
  const originalWidth = await card.evaluate(
    (node) => node.getBoundingClientRect().width,
  );
  const imageSize = await page
    .locator("#chart svg")
    .evaluate((svg) => [svg.getAttribute("width"), svg.getAttribute("height")]);
  await page
    .getByRole("button", { name: "Enlarge preview", exact: true })
    .click();
  await expect
    .poll(async () =>
      card.evaluate((node) => node.getBoundingClientRect().width),
    )
    .toBeGreaterThan(originalWidth + 10);
  await expect
    .poll(async () =>
      scroll.evaluate(
        (node) =>
          node.scrollHeight > node.clientHeight ||
          node.scrollWidth > node.clientWidth,
      ),
    )
    .toBe(true);
  await scroll.evaluate((node) => node.scrollTo(100, 100));
  await page.getByRole("button", { name: "Fit preview", exact: true }).click();
  await expectFitted();
  expect(
    await scroll.evaluate((node) => [node.scrollLeft, node.scrollTop]),
  ).toEqual([0, 0]);
  expect(
    await page
      .locator("#chart svg")
      .evaluate((svg) => [
        svg.getAttribute("width"),
        svg.getAttribute("height"),
      ]),
  ).toEqual(imageSize);

  await editor(page, "Export");
  await page.getByLabel("Format", { exact: true }).selectOption("portrait");
  await preview(page);
  await expectFitted();
  for (const size of [
    { width: 1920, height: 720 },
    { width: 1082, height: 884 },
  ]) {
    await page.setViewportSize(size);
    await expectFitted();
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

async function editor(page, name) {
  if (
    page.viewportSize().width <= 760 &&
    !(await page.locator("#editor").isVisible())
  ) {
    await page.getByRole("button", { name: "Edit chart", exact: true }).click();
  }
  await page.getByRole("tab", { name, exact: true }).click();
}
async function preview(page) {
  if (
    page.viewportSize().width <= 760 &&
    (await page.locator("#editor").isVisible())
  ) {
    await page
      .getByRole("button", { name: "Show preview", exact: true })
      .click();
  }
}
test.beforeEach(async ({ page }) => {
  await page.route("**/api/snapshot", (route) =>
    route.fulfill({
      json: { ...SNAPSHOT, origin: "bundled", refreshStatus: "idle" },
    }),
  );
  await page.route("**/api/data*", (route) =>
    route.fulfill({
      json: {
        ...SNAPSHOT,
        origin: "api",
        refreshStatus: "success",
        snapshot: false,
      },
    }),
  );
  await page.goto("/");
  await expect(page.locator("#chart svg")).toBeVisible();
  await expect(page.locator("#dataStatus")).toContainText("IMF API");
});
test("checkbox and event keyboard focus survives redraw; editor tabs have arrow navigation", async ({
  page,
}) => {
  await editor(page, "Series");
  const wti = page.getByRole("checkbox", { name: "WTI crude", exact: true });
  await wti.focus();
  await wti.press("Space");
  await expect(page.locator("#count")).toHaveText("5 / 6");
  await expect(wti).toBeFocused();
  await wti.press("Tab");
  await expect(
    page.getByRole("checkbox", { name: "Dubai crude", exact: true }),
  ).toBeFocused();
  await page.getByRole("tab", { name: "Series", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("tab", { name: "Data", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page
    .getByRole("tabpanel", { name: "Data", exact: true })
    .getByText("Global event markers", { exact: true })
    .click();
  await page.getByLabel("Show global event markers").check();
  const event = page.getByRole("checkbox", {
    name: "Russia invades Ukraine",
    exact: true,
  });
  await event.focus();
  await event.press("Space");
  await expect(page.locator("#eventCount")).toContainText("1 selected");
  await expect(event).toBeFocused();
  await editor(page, "Design");
  const colour = page.getByLabel("Brent crude line colour", { exact: true });
  await colour.focus();
  await colour.fill("#123456");
  await expect(
    page.locator('#chart path[stroke="#123456"]').first(),
  ).toBeAttached();
  await expect(colour).toBeFocused();
});
test("manual dates show Custom and fresh observations advance only a follow-latest chart", async ({
  page,
}) => {
  const newer = structuredClone(SNAPSHOT);
  newer.origin = "api";
  newer.refreshStatus = "success";
  newer.snapshot = false;
  newer.series.forEach((series) =>
    series.points.push(["2026-10", series.points.at(-1)[1]]),
  );
  await page.route("**/api/data*", (route) => route.fulfill({ json: newer }));
  await page
    .getByRole("button", { name: "Refresh IMF data", exact: true })
    .click();
  await editor(page, "Data");
  await expect(page.getByLabel("To", { exact: true })).toHaveValue("2026-10");
  await page.getByLabel("From", { exact: true }).fill("2020-01");
  await expect(page.locator("#customRange")).toBeVisible();
  await expect(page.getByLabel("Follow latest observations")).not.toBeChecked();
  await preview(page);
  await page
    .getByRole("button", { name: "Refresh IMF data", exact: true })
    .click();
  await editor(page, "Data");
  await expect(page.getByLabel("From", { exact: true })).toHaveValue("2020-01");
});
test("invalid bounds preserve the preview and recover without losing chart work", async ({
  page,
}) => {
  await editor(page, "Design");
  await page
    .getByLabel("Vertical scale", { exact: true })
    .selectOption("manual");
  await expect(page.locator("#chart svg")).toBeAttached();
  await expect(page.locator("#boundsError")).toBeVisible();
  await page.getByLabel("Minimum", { exact: true }).fill("90");
  await page.getByLabel("Maximum", { exact: true }).fill("110");
  await expect(page.locator("#chartError")).toBeHidden();
  await expect(page.locator("#chart")).toContainText(
    "values outside this range are omitted",
  );
  await page.getByLabel("Minimum", { exact: true }).fill("");
  await expect(page.locator("#chartError")).toContainText("last valid preview");
  await page.getByLabel("Minimum", { exact: true }).fill("80");
  await expect(page.locator("#chartError")).toBeHidden();
  await preview(page);
  await expect(
    page.getByRole("button", { name: "Download PNG", exact: true }),
  ).toBeEnabled();
});
test("mixed-unit comparison offers a direct indexed recovery", async ({
  page,
}) => {
  await editor(page, "Data");
  await page.getByLabel("Comparison", { exact: true }).selectOption("native");
  await expect(page.locator("#unitConflict")).toBeVisible();
  await expect(page.locator("#chart svg")).toBeAttached();
  await page
    .getByRole("button", { name: "Use indexed comparison", exact: true })
    .click();
  await expect(page.getByLabel("Comparison", { exact: true })).toHaveValue(
    "index",
  );
  await expect(page.locator("#chartError")).toBeHidden();
});
test("same-title copies, explicit updates and removal undo are independent", async ({
  page,
}) => {
  await editor(page, "Export");
  await page
    .getByRole("button", { name: "Save new copy", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Save new copy", exact: true })
    .click();
  await expect(page.locator("#savedCharts .saved-item")).toHaveCount(2);
  await editor(page, "Design");
  await page.getByLabel("Chart title", { exact: true }).fill("Updated title");
  await editor(page, "Export");
  await page
    .getByRole("button", { name: "Update saved chart", exact: true })
    .click();
  await expect(page.locator("#savedCharts")).toContainText("Updated title");
  await page
    .locator("#savedCharts .saved-item")
    .first()
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  await expect(page.locator("#savedCharts .saved-item")).toHaveCount(1);
  await page.getByRole("button", { name: "Undo remove", exact: true }).click();
  await expect(page.locator("#savedCharts .saved-item")).toHaveCount(2);
});
test("PNG, vector SVG and frozen briefing downloads preserve size and provenance", async ({
  page,
}) => {
  await editor(page, "Design");
  await expect(page.getByLabel("Source notation", { exact: true })).toHaveValue(
    /Source:.*\nObservations .*\nIMF API observations\nRebased to/,
  );
  const notation =
    "Source: IMF; analysis by Research & Strategy.\nCoverage: selected months.\nRetrieved: checked by author.\nMethod: indexed prices.";
  await page.getByLabel("Source notation", { exact: true }).fill(notation);
  for (const line of notation.split("\n"))
    await expect(page.locator("#chart")).toContainText(line);
  await expect(page.locator("#chart")).not.toContainText(
    "IMF API observations",
  );
  await expect(page.locator("#chart")).not.toContainText("Rebased to");
  await editor(page, "Export");
  await page
    .getByRole("button", { name: "Save new copy", exact: true })
    .click();
  await page.reload();
  await editor(page, "Export");
  await page
    .locator("#savedCharts")
    .getByRole("button", { name: "Open", exact: true })
    .click();
  await editor(page, "Design");
  await expect(page.getByLabel("Source notation", { exact: true })).toHaveValue(
    notation,
  );
  await preview(page);
  const pngEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PNG", exact: true }).click();
  const png = await pngEvent,
    bytes = await readFile(await png.path());
  expect(bytes.subarray(1, 4).toString()).toBe("PNG");
  expect(bytes.readUInt32BE(16)).toBe(2400);
  expect(bytes.readUInt32BE(20)).toBe(1800);
  const phys = bytes.indexOf(Buffer.from("pHYs"));
  expect(bytes.readUInt32BE(phys + 4)).toBe(Math.round(2400 / 0.16));
  await page
    .getByRole("button", { name: "More exports", exact: false })
    .click();
  const svgEvent = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "SVG · editable vector", exact: true })
    .click();
  const svg = await svgEvent;
  const source = await readFile(await svg.path(), "utf8");
  expect(source).toContain('width="160mm"');
  expect(source).toContain("<path");
  for (const line of notation.split("\n"))
    expect(source).toContain(line.replaceAll("&", "&amp;"));
  expect(source).not.toContain("IMF API observations");
  await page
    .getByRole("button", { name: "More exports", exact: false })
    .click();
  const bundleEvent = page.waitForEvent("download");
  await page
    .getByRole("button", {
      name: "Freeze briefing · exact data and settings",
      exact: true,
    })
    .click();
  const bundle = await bundleEvent,
    path = await bundle.path();
  const parsed = JSON.parse(await readFile(path, "utf8"));
  expect(parsed.data.series).toHaveLength(4);
  expect(parsed.data.retrievedAt).toBe(SNAPSHOT.retrievedAt);
  expect(parsed.settings.notationBlock).toBe(notation);
  await editor(page, "Export");
  await page.locator("#importRecipe").setInputFiles(path);
  await preview(page);
  await expect(page.locator("#frozenBar")).toBeVisible();
  await editor(page, "Design");
  await expect(page.getByLabel("Source notation", { exact: true })).toHaveValue(
    notation,
  );
  await page.getByLabel("Source notation", { exact: true }).fill("");
  await expect(page.locator("#chart")).not.toContainText("Source:");
  await expect(page.locator("#chart")).not.toContainText("Rebased to");
  await page
    .getByRole("button", { name: "Use automatic notation", exact: true })
    .click();
  await expect(page.locator("#chart")).toContainText(DEFAULTS.sourceNotation);
  await expect(page.getByLabel("Source notation", { exact: true })).toHaveValue(
    /Observations .*\nFrozen briefing observations\nRebased to/,
  );
  await editor(page, "Series");
  await expect(
    page.getByRole("checkbox", { name: "Copper", exact: true }),
  ).toBeDisabled();
  await preview(page);
  await expect(
    page.getByRole("button", { name: "Refresh IMF data", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Return to current IMF data", exact: true })
    .click();
  await expect(page.locator("#frozenBar")).toBeHidden();
});
test("settings recipes round trip and long unbroken titles stay inside the SVG", async ({
  page,
}) => {
  await editor(page, "Export");
  const recipe = {
    version: 2,
    settings: {
      ...DEFAULTS,
      title: "W".repeat(80),
      outputPreset: "slide",
      physicalWidthMm: 280,
      width: 3300,
      aspect: "wide",
    },
  };
  await page.locator("#importRecipe").setInputFiles({
    name: "settings.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(recipe)),
  });
  await expect(page.locator("#chartError")).toBeHidden();
  await preview(page);
  const overflowing = await page.locator("#chart svg").evaluate((svg) =>
    [...svg.querySelectorAll("text")]
      .filter((text) => {
        const box = text.getBBox();
        return (
          !text.getAttribute("transform") &&
          (box.x < -1 || box.x + box.width > svg.viewBox.baseVal.width + 1)
        );
      })
      .map((text) => text.textContent),
  );
  expect(overflowing).toEqual([]);
});
test("responsive layout has no page overflow and keeps the desktop editor beside the chart", async ({
  page,
}, testInfo) => {
  const viewport = page.viewportSize();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  if (viewport.width > 760) {
    const editorBox = await page.locator("#editor").boundingBox(),
      chart = await page.locator(".preview-column").boundingBox();
    expect(editorBox.x + editorBox.width).toBeLessThanOrEqual(chart.x);
    expect(Math.abs(editorBox.y - chart.y)).toBeLessThan(10);
  } else {
    await page.getByRole("button", { name: "Edit chart", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: "Chart editor" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "Edit chart", exact: true }),
    ).toBeFocused();
  }
  await page.screenshot({
    path: testInfo.outputPath("studio.png"),
    fullPage: true,
  });
});
