import { readFile, mkdir, writeFile, copyFile } from "node:fs/promises";
import { browserAssets } from "./assets.mjs";
const assets = await browserAssets();
const stripImports = (source) =>
  source.replace(/^import[\s\S]*?from\s+['"][^'"]+['"];?\r?\n/gm, "");
const modules = await Promise.all(
  ["catalogue", "data", "data-state", "snapshot"].map(async (name) =>
    stripImports(await readFile("src/" + name + ".js", "utf8")).replace(
      /^export /gm,
      "",
    ),
  ),
);
const worker = stripImports(await readFile("worker/index.js", "utf8"));
await mkdir("dist/server", { recursive: true });
await mkdir("dist/.openai", { recursive: true });
await writeFile(
  "dist/server/index.js",
  modules.join("\n") +
    "\nconst ASSETS = " +
    JSON.stringify(assets) +
    ";\n" +
    worker,
);
await copyFile(".openai/hosting.json", "dist/.openai/hosting.json");
console.log(
  "Built a self-contained Worker with " +
    Object.keys(assets).length +
    " browser assets.",
);
