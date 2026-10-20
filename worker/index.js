import { CATALOGUE, SOURCE_URL, API_BASE } from "../src/catalogue.js";
import { parseCSV, normaliseRows } from "../src/data.js";
import {
  coverageOf,
  validateCoverage,
  APP_VERSION,
} from "../src/data-state.js";
import { SNAPSHOT } from "../src/snapshot.js";
import { ASSETS } from "../src/assets.js";

const headers = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com; form-action 'self'",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};
const json = (value) =>
  new Response(JSON.stringify(value), {
    headers: {
      ...headers,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
const snapshotPayload = () => ({
  ...SNAPSHOT,
  origin: "bundled",
  refreshStatus: "idle",
  coverage: coverageOf(SNAPSHOT.series),
  appVersion: APP_VERSION,
});

// Isolate memory only: the Sites platform does not expose the default cache.
let cachedData = null;
let pendingRequest = null;
async function retrieveData() {
  try {
    const codes = CATALOGUE.map((series) => series.id).join("+");
    const url = API_BASE + "G001." + codes + ".USD+INDEX.M";
    const response = await fetch(url, {
      headers: { Accept: "application/vnd.sdmx.data+csv;version=2.0" },
      signal: AbortSignal.timeout(45000),
    });
    if (!response.ok) throw new Error("IMF response " + response.status);
    const series = normaliseRows(parseCSV(await response.text()), CATALOGUE);
    const coverage = validateCoverage(series, (cachedData || SNAPSHOT).series);
    cachedData = {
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
    return cachedData;
  } catch (error) {
    const retained = cachedData || snapshotPayload();
    return {
      ...retained,
      refreshStatus: "failed",
      fallback: true,
      cached: Boolean(cachedData),
      failureReason: String(
        error?.message || "IMF connection unavailable",
      ).slice(0, 200),
      warning:
        "Refresh failed. Retaining the best available observations and their original retrieval date.",
    };
  }
}
async function getData(request) {
  const force = new URL(request.url).searchParams.get("refresh") === "1";
  if (
    cachedData &&
    !force &&
    Date.now() - Date.parse(cachedData.retrievedAt) < 21600000
  ) {
    return json({ ...cachedData, cached: true });
  }
  if (!pendingRequest)
    pendingRequest = retrieveData().finally(() => {
      pendingRequest = null;
    });
  return json(await pendingRequest);
}
export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (!["GET", "HEAD"].includes(request.method)) {
      return new Response("Method not allowed", {
        status: 405,
        headers: { ...headers, Allow: "GET, HEAD" },
      });
    }
    let response;
    if (url.pathname === "/api/snapshot") response = json(snapshotPayload());
    else if (url.pathname === "/api/data") response = await getData(request);
    else {
      const path = url.pathname === "/" ? "/index.html" : url.pathname;
      const asset = ASSETS[path];
      response = asset
        ? new Response(asset.body, {
            headers: {
              ...headers,
              "Content-Type": asset.type,
              "Cache-Control": path.endsWith(".html")
                ? "no-cache"
                : "public, max-age=300",
            },
          })
        : new Response("Not found", { status: 404, headers });
    }
    return request.method === "HEAD"
      ? new Response(null, {
          status: response.status,
          headers: response.headers,
        })
      : response;
  },
};
