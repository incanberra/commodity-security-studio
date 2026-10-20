import { readFile, readdir } from "node:fs/promises";

export async function browserAssets() {
  const assets = {};
  for (const name of await readdir(new URL("../src/", import.meta.url))) {
    if (
      ["assets.js", "snapshot.js"].includes(name) ||
      !/\.(js|html|css)$/.test(name)
    )
      continue;
    const type = name.endsWith(".js")
      ? "text/javascript"
      : name.endsWith(".css")
        ? "text/css"
        : "text/html";
    assets["/" + name] = {
      body: await readFile(new URL("../src/" + name, import.meta.url), "utf8"),
      type: type + "; charset=utf-8",
    };
  }
  return assets;
}
