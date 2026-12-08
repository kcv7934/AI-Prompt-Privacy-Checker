import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = await realpath(path.join(projectRoot, "dist"));
const fixtures = path.join(projectRoot, "test", "fixtures");
const contentTypes = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".wasm": "application/wasm"
};

const server = createServer(async (request, response) => {
  const requestPath = new URL(request.url, "http://127.0.0.1").pathname;
  const relative = requestPath === "/" ? "demo/index.html" : requestPath.replace(/^\//, "");
  const fixturePrefix = "test/fixtures/";
  const isFixture = relative.startsWith(fixturePrefix);
  const allowedRoot = isFixture ? fixtures : root;
  const file = path.resolve(allowedRoot, isFixture ? relative.slice(fixturePrefix.length) : relative);

  if (!file.startsWith(`${allowedRoot}${path.sep}`)) {
    response.writeHead(403).end("Forbidden");
    return;
  }

  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error("Not a file");
    response.writeHead(200, { "content-type": contentTypes[path.extname(file)] || "application/octet-stream" });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404).end("Not found");
  }
});

server.listen(4173, "127.0.0.1", () => {
  console.log("Local demo: http://127.0.0.1:4173/");
});

