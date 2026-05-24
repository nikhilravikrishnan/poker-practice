import { file } from "bun";
import { join, extname } from "node:path";

const ROOT = join(import.meta.dir, "..");
const PORT = Number(process.env.PORT ?? 5173);

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
};

async function bundleEntry(entry: string): Promise<Response> {
  const result = await Bun.build({
    entrypoints: [entry],
    target: "browser",
    format: "esm",
    sourcemap: "inline",
  });
  if (!result.success) {
    const msg = result.logs.map((l) => String(l)).join("\n");
    return new Response(`console.error(${JSON.stringify("Build failed:\n" + msg)});`, {
      status: 500,
      headers: { "content-type": MIME[".js"]! },
    });
  }
  const out = result.outputs[0];
  if (!out) {
    return new Response("// empty build", { headers: { "content-type": MIME[".js"]! } });
  }
  return new Response(await out.text(), { headers: { "content-type": MIME[".js"]! } });
}

const server = Bun.serve({
  port: PORT,
  development: true,
  async fetch(req) {
    const url = new URL(req.url);
    let pathname = url.pathname;

    if (pathname === "/" || pathname === "/index.html") {
      return new Response(file(join(ROOT, "index.html")), {
        headers: { "content-type": MIME[".html"]! },
      });
    }

    if (pathname.startsWith("/src/") && pathname.endsWith(".ts")) {
      return bundleEntry(join(ROOT, pathname));
    }

    if (pathname.startsWith("/public/")) {
      const abs = join(ROOT, pathname);
      const ext = extname(pathname);
      return new Response(file(abs), {
        headers: { "content-type": MIME[ext] ?? "application/octet-stream" },
      });
    }

    if (pathname === "/favicon.ico") {
      return new Response(null, { status: 204 });
    }

    return new Response("Not found", { status: 404 });
  },
});

console.log(`poker-practice dev server: http://localhost:${server.port}`);
