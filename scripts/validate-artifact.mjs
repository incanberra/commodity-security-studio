import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const workerPath = resolve(projectRoot, "dist/server/index.js");
const manifestPath = resolve(projectRoot, "dist/.openai/hosting.json");

const [source, manifest] = await Promise.all([
  readFile(workerPath, "utf8"),
  readFile(manifestPath, "utf8"),
]);
JSON.parse(manifest);

// A data URL forces ESM parsing even though the generated output has no package.json.
const moduleUrl = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const workerModule = await import(moduleUrl);
assert.equal(
  typeof workerModule.default?.fetch,
  "function",
  `${pathToFileURL(workerPath)} must export default.fetch`,
);

console.log("Artifact is valid ESM and exports default.fetch");

// Exercise the packaged routes, not only the source modules.
const packaged = workerModule.default;
const snapshot = await packaged.fetch(
  new Request("https://artifact.test/api/snapshot"),
);
assert.equal(snapshot.status, 200);
assert.equal((await snapshot.json()).origin, "bundled");
const queue = ["/index.html"],
  visited = new Set();
while (queue.length) {
  const path = queue.shift();
  if (visited.has(path)) continue;
  visited.add(path);
  const response = await packaged.fetch(
    new Request("https://artifact.test" + path),
  );
  assert.equal(response.status, 200, path + " must be embedded in the Worker");
  const body = await response.text();
  assert.ok(body.length, path + " must not be empty");
  if (path.endsWith(".html")) {
    for (const match of body.matchAll(
      /(?:src|href)="((?:\.|\/)[^"]+\.(?:js|css))"/g,
    ))
      queue.push(new URL(match[1], "https://artifact.test" + path).pathname);
  } else if (path.endsWith(".js")) {
    for (const match of body.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
      queue.push(new URL(match[1], "https://artifact.test" + path).pathname);
    }
  }
}
const head = await packaged.fetch(
  new Request("https://artifact.test/", { method: "HEAD" }),
);
assert.equal(await head.text(), "");
console.log(
  "Packaged snapshot and " + visited.size + " browser asset routes verified.",
);
