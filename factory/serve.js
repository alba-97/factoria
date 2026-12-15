import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";

const root = import.meta.dirname;
const port = Number(process.env.PORT ?? 8000);
const types = {
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const pathname = decodeURIComponent(url.pathname === "/" ? "/dashboard.html" : url.pathname);
    const file = normalize(join(root, pathname));

    if (!file.startsWith(root + sep)) {
      res.writeHead(403, { "content-type": "text/plain" }).end("forbidden");
      return;
    }

    try {
      const body = await readFile(file);
      res.writeHead(200, {
        "content-type": types[extname(file).toLowerCase()] ?? "application/octet-stream",
        "cache-control": "no-store",
      });
      res.end(body);
    } catch {
      res.writeHead(404, { "content-type": "text/plain" }).end("not found");
    }
  })
  .listen(port, () => {
    console.log(`Factory dashboard: http://localhost:${port}`);
  });
