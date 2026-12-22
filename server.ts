import { watch } from "node:fs";
import { build } from "./build";
const dev = process.argv.includes("--watch");
if (dev || !(await Bun.file("dist/index.html").exists())) await build({ bench: dev });
if (dev) {
  let t: Timer | undefined;
  for (const d of ["src", "tests"]) watch(d, { recursive: true }, () => { clearTimeout(t); t = setTimeout(() => build({ clean: false, bench: true }).then(() => console.log("recompilado"), e => console.error(e)), 120); });
}
const root = import.meta.dir + "/dist";
const server = Bun.serve({
  port: Number(process.env.PORT ?? 4321),
  hostname: !dev && process.env.SERVER_PORT ? "0.0.0.0" : "localhost",
  async fetch(req) {
    const p = decodeURIComponent(new URL(req.url).pathname);
    if (p.includes("..") || p.includes("\\")) return new Response("No encontrado", { status: 404 });
    const f = Bun.file(dev && p.startsWith("/fix/") ? import.meta.dir + "/tests/fixtures" + p.slice(4) : root + (p === "/" ? "/index.html" : p));
    if (!(await f.exists())) return new Response("No encontrado", { status: 404 });
    // los motores pesan mucho y solo cambian al actualizar dependencias
    return new Response(f, { headers: { "Cache-Control": !dev && p.startsWith("/vendor/") ? "public, max-age=604800" : "no-cache", "X-Content-Type-Options": "nosniff" } });
  },
});
console.log(`Tool en http://${server.hostname}:${server.port}`);
