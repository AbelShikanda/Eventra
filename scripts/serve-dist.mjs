import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const dist = path.join(root, "dist");

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const host = arg("--host", process.env.EVENTRA_HOST || "127.0.0.1");
const port = Number(arg("--port", process.env.EVENTRA_PORT || 4173));

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "cache-control": "no-store", ...headers });
  res.end(body);
}

async function serveFile(res, file, cache) {
  const body = await readFile(file);
  res.writeHead(200, {
    "content-type": types[path.extname(file).toLowerCase()] || "application/octet-stream",
    "content-length": body.length,
    "cache-control": cache,
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

    if (url.pathname === "/__health") {
      return send(res, 200, "ok", { "content-type": "text/plain; charset=utf-8" });
    }

    if (url.pathname === "/__shutdown" && req.method === "POST") {
      send(res, 200, "stopping", { "content-type": "text/plain; charset=utf-8" });
      setTimeout(() => server.close(() => process.exit(0)), 150);
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return send(res, 400, "bad request");
    }
    if (pathname === "/") pathname = "/index.html";

    const target = path.resolve(dist, `.${pathname}`);
    if (target !== dist && !target.startsWith(`${dist}${path.sep}`)) {
      return send(res, 403, "forbidden");
    }

    try {
      const info = await stat(target);
      if (info.isFile()) {
        const cache = pathname === "/index.html" ? "no-store" : "public, max-age=31536000, immutable";
        return serveFile(res, target, cache);
      }
    } catch {
      // Fall through to SPA handling below.
    }

    if (path.extname(pathname)) {
      return send(res, 404, "not found", { "content-type": "text/plain; charset=utf-8" });
    }

    return serveFile(res, path.join(dist, "index.html"), "no-store");
  } catch (error) {
    console.error(error);
    send(res, 500, "internal server error", { "content-type": "text/plain; charset=utf-8" });
  }
});

server.on("error", (error) => {
  console.error(`[eventra] ${error.message}`);
  process.exit(1);
});

server.listen(port, host, () => {
  console.log(`[eventra] serving ${dist} at http://${host}:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
