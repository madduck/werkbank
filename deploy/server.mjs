// Serves the static build: node server.mjs DIR. It has no TLS and no route to
// the engine, so a reverse proxy must stand in front.
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, relative, sep } from "node:path";

const TYPES = {
  ".css": "text/css; charset=utf-8",
  ".eot": "application/vnd.ms-fontobject",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
};

const root = process.argv[2];
// Only files found at startup are served, so no request path reaches the disk.
const files = new Map(
  readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const path = join(entry.parentPath, entry.name);
      return [
        "/" + relative(root, path).split(sep).join("/"),
        { body: readFileSync(path), type: TYPES[extname(path)] },
      ];
    }),
);
const index = files.get("/index.html");
if (!index) throw new Error(`No index.html in ${root}`);

const server = createServer((request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  const path = request.url.split("?", 1)[0];
  // The app routes every other path itself. A missing build file is an error:
  // a tab from before an upgrade must not get HTML for a script.
  const file = files.get(path) ?? (path.startsWith("/_app/") ? null : index);
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader("Content-Type", file.type ?? "application/octet-stream");
  response.setHeader(
    "Cache-Control",
    path.startsWith("/_app/immutable/")
      ? "public, max-age=31536000, immutable"
      : "no-cache",
  );
  response.end(file.body);
});

server.listen(Number(process.env.PORT ?? 3000), () => {
  console.log(`Listening on port ${server.address().port}`);
});

// Node ignores SIGTERM as process 1 unless it is handled.
process.on("SIGTERM", () => process.exit(0));
