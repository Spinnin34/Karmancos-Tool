// Empaqueta la web y copia los motores (wasm, fuentes) a dist/.
import { cp, mkdir, rm } from "node:fs/promises";
const nm = "node_modules/";
export async function build({ clean = true, bench = false } = {}) {
  if (clean) await rm("dist", { recursive: true, force: true });
  const r = await Bun.build({
    entrypoints: ["src/main.ts", ...(bench ? ["tests/bench.ts"] : [])], outdir: "dist", target: "browser", splitting: true, minify: true, naming: { entry: "[name].[ext]", chunk: "chunks/[name]-[hash].[ext]" },
  });
  const w = await Bun.build({
    entrypoints: ["src/engines/worker.ts"], outdir: "dist", target: "browser", splitting: true, minify: true, naming: { entry: "[name].[ext]", chunk: "chunks/w-[name]-[hash].[ext]" },
    external: ["module", "fs", "path", "crypto", "url", "worker_threads"],
  });
  const f = await Bun.build({ entrypoints: [nm + "@ffmpeg/ffmpeg/dist/esm/worker.js"], outdir: "dist/vendor", target: "browser", format: "esm", minify: true, naming: "ffmpeg-worker.js" });
  for (const x of [r, w, f]) if (!x.success) throw new AggregateError(x.logs, "Falló la compilación");
  await mkdir("dist/vendor/fonts", { recursive: true });
  const copy = (a: string, b: string) => cp(a, "dist/" + b, { recursive: true });
  await Promise.all([
    copy("src/index.html", "index.html"), copy("src/style.css", "style.css"), copy("src/favicon.svg", "favicon.svg"), copy("src/favicon.png", "favicon.png"), copy("src/iphone-icon.png", "iphone-icon.png"), copy("src/iphone-icon.png", "apple-touch-icon.png"), ...(bench ? [copy("tests/bench.html", "bench.html")] : []),
    copy(nm + "@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2", "archivo.woff2"),
    copy(nm + "@fontsource-variable/tektur/files/tektur-latin-wdth-normal.woff2", "tektur.woff2"),
    copy(nm + "@imagemagick/magick-wasm/dist/x86/magick.wasm", "vendor/magick.wasm"),
    copy(nm + "pandoc-wasm/src/pandoc.wasm", "vendor/pandoc.wasm"),
    copy(nm + "@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm", "vendor/typst.wasm"),
    copy(nm + "7z-wasm/7zz.wasm", "vendor/7zz.wasm"), copy(nm + "fonteditor-core/woff2/woff2.wasm", "vendor/woff2.wasm"),
    copy(nm + "@ffmpeg/core/dist/esm/ffmpeg-core.js", "vendor/ffmpeg-core.js"), copy(nm + "@ffmpeg/core/dist/esm/ffmpeg-core.wasm", "vendor/ffmpeg-core.wasm"),
    copy(nm + "pdfjs-dist/build/pdf.worker.min.mjs", "vendor/pdf.worker.mjs"),
    ...["cmaps", "standard_fonts", "wasm", "iccs"].map(d => copy(nm + "pdfjs-dist/" + d, "vendor/pdfjs/" + d)),
    ...["Regular", "Bold", "Italic", "BoldItalic"].map(s => copy(`${nm}pdfjs-dist/standard_fonts/LiberationSans-${s}.ttf`, `vendor/fonts/LiberationSans-${s}.ttf`)),
    ...["DejaVuSans", "DejaVuSans-Bold", "DejaVuSansMono", "DejaVuSansMono-Bold", "DejaVuMathTeXGyre"].map(s => copy(`${nm}dejavu-fonts-ttf/ttf/${s}.ttf`, `vendor/fonts/${s}.ttf`)),
  ]);
}
if (import.meta.main) { const t = performance.now(); await build(); console.log(`dist/ listo en ${Math.round(performance.now() - t)} ms`); }
