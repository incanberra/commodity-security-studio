import test from "node:test";
import assert from "node:assert/strict";
import { CATALOGUE } from "../src/catalogue.js";
import { SNAPSHOT } from "../src/snapshot.js";

const freshWorker = async () =>
  (await import("../worker/index.js?test=" + crypto.randomUUID())).default;
function csv(series = SNAPSHOT.series) {
  return (
    "INDICATOR,COUNTRY,FREQUENCY,DATA_TRANSFORMATION,TIME_PERIOD,OBS_VALUE,SCALE\n" +
    series
      .flatMap((item) =>
        item.points.map(([month, value]) =>
          [
            item.id,
            "G001",
            "M",
            CATALOGUE.find((known) => known.id === item.id).transformation,
            month,
            value,
            0,
          ].join(","),
        ),
      )
      .join("\n")
  );
}
const request = (path = "/api/data?refresh=1", method = "GET") =>
  new Request("https://example.test" + path, { method });
async function withFetch(mock, run) {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
}

test("snapshot endpoint provides explicit provenance, coverage and private app headers", async () => {
  const worker = await freshWorker(),
    response = await worker.fetch(request("/api/snapshot"));
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.ok(
    response.headers
      .get("content-security-policy")
      .includes("script-src 'self'"),
  );
  const body = await response.json();
  assert.equal(body.origin, "bundled");
  assert.equal(body.refreshStatus, "idle");
  assert.equal(Object.keys(body.coverage).length, 44);
});
test("first live failure returns a dated bundled snapshot", async () => {
  const worker = await freshWorker();
  await withFetch(
    async () => {
      throw new Error("network unavailable");
    },
    async () => {
      const body = await (await worker.fetch(request())).json();
      assert.equal(body.origin, "bundled");
      assert.equal(body.refreshStatus, "failed");
      assert.equal(body.retrievedAt, SNAPSHOT.retrievedAt);
      assert.equal(body.series.length, 44);
    },
  );
});
test("successful refresh then outage retains newer live data and the exact retrieval timestamp", async () => {
  const worker = await freshWorker();
  const newer = structuredClone(SNAPSHOT.series);
  newer.forEach((item) => item.points.push(["2026-10", 12345]));
  let failed = false;
  await withFetch(
    async () => {
      if (failed) throw new Error("outage");
      return new Response(csv(newer));
    },
    async () => {
      const before = await (await worker.fetch(request())).json();
      assert.equal(before.origin, "api");
      failed = true;
      const after = await (await worker.fetch(request())).json();
      assert.equal(after.origin, "api");
      assert.equal(after.snapshot, false);
      assert.equal(after.refreshStatus, "failed");
      assert.equal(after.retrievedAt, before.retrievedAt);
      assert.deepEqual(after.series, before.series);
    },
  );
});
test("truncated or older history is rejected without replacing known-good data", async () => {
  const worker = await freshWorker();
  let current = SNAPSHOT.series;
  await withFetch(
    async () => new Response(csv(current)),
    async () => {
      const before = await (await worker.fetch(request())).json();
      current = SNAPSHOT.series.map((item) => ({
        ...item,
        points: [item.points.at(-1)],
      }));
      const truncated = await (await worker.fetch(request())).json();
      assert.equal(truncated.refreshStatus, "failed");
      assert.deepEqual(truncated.series, before.series);
      current = SNAPSHOT.series.map((item) => ({
        ...item,
        points: item.points.slice(0, -1),
      }));
      const older = await (await worker.fetch(request())).json();
      assert.equal(older.refreshStatus, "failed");
      assert.match(older.failureReason, /incomplete or older/);
    },
  );
});
test("legitimate revisions and small missing-data changes remain acceptable", async () => {
  const worker = await freshWorker();
  const revised = structuredClone(SNAPSHOT.series);
  revised[0].points[4][1] += 0.1;
  revised[1].points.splice(10, 1);
  await withFetch(
    async () => new Response(csv(revised)),
    async () => {
      const result = await (await worker.fetch(request())).json();
      assert.equal(result.refreshStatus, "success");
      assert.deepEqual(result.series[0].points, revised[0].points);
    },
  );
});
test("memory cache, refresh bypass and request coalescing work without platform cache access", async () => {
  const worker = await freshWorker(),
    originalCaches = globalThis.caches;
  let calls = 0;
  globalThis.caches = {
    get default() {
      throw new Error("Default cache forbidden");
    },
  };
  try {
    await withFetch(
      async () => {
        calls++;
        return new Response(csv());
      },
      async () => {
        await Promise.all([worker.fetch(request()), worker.fetch(request())]);
        assert.equal(calls, 1);
        const cached = await (await worker.fetch(request("/api/data"))).json();
        assert.equal(cached.cached, true);
        assert.equal(calls, 1);
        await worker.fetch(request());
        assert.equal(calls, 2);
      },
    );
  } finally {
    if (originalCaches === undefined) delete globalThis.caches;
    else globalThis.caches = originalCaches;
  }
});
test("unsupported methods, missing paths and HEAD responses are handled correctly", async () => {
  const worker = await freshWorker();
  assert.equal((await worker.fetch(request("/api/data", "POST"))).status, 405);
  assert.equal((await worker.fetch(request("/missing"))).status, 404);
  assert.equal(
    await (await worker.fetch(request("/api/snapshot", "HEAD"))).text(),
    "",
  );
});
