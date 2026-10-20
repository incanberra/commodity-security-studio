import http from "node:http";
import { browserAssets } from "./assets.mjs";
import { ASSETS } from "../src/assets.js";
Object.assign(ASSETS, await browserAssets());
const worker = (await import("../worker/index.js")).default;
const port = Number(process.env.STUDIO_PORT || 4173);
const server = http.createServer(async (req, res) => {
  try {
    const request = new Request("http://127.0.0.1:" + port + req.url, {
      method: req.method,
    });
    const response = await worker.fetch(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500);
    res.end("Local preview error");
  }
});
server.listen(port, "127.0.0.1", () =>
  console.log("Local: http://127.0.0.1:" + port),
);
