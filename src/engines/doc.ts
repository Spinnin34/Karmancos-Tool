import { createPandocInstance } from "pandoc-wasm/core";
import initTypst, { TypstCompilerBuilder, type TypstCompiler } from "@myriaddreamin/typst-ts-web-compiler";
import * as CFB from "xlsx";
import { DOC_IN, DOC_OUT } from "../formats";
import { dec, enc, esc, load } from "./util";
import type { Job, Out } from "./worker";

let pandoc: ReturnType<typeof createPandocInstance> | undefined;
let typst: Promise<TypstCompiler> | undefined;
const FONTS = ["LiberationSans-Regular", "LiberationSans-Bold", "LiberationSans-Italic", "LiberationSans-BoldItalic", "DejaVuSans", "DejaVuSans-Bold", "DejaVuSansMono", "DejaVuSansMono-Bold", "DejaVuMathTeXGyre"];
const BINARY = new Set(["docx", "odt", "epub", "pptx"]);
const ZIPIN = new Set(["docx", "odt", "epub", "pptx"]);

async function compiler() {
  const [wasm, ...fonts] = await Promise.all([load("typst.wasm"), ...FONTS.map(f => load(`fonts/${f}.ttf`))]);
  await initTypst({ module_or_path: wasm } as any);
  const b = new TypstCompilerBuilder();
  b.set_dummy_access_model();
  for (const f of fonts) await b.add_raw_font(new Uint8Array(f));
  return b.build();
}

/** Texto de un .doc de Word 97-2003: recorre la tabla de piezas del formato binario. */
export function readDoc(bytes: Uint8Array): string {
  const head = dec(bytes.subarray(0, 200)).trimStart();
  if (head.startsWith("{\\rtf") || head.startsWith("<")) throw new Error("Este .doc es en realidad RTF o HTML: cámbiale la extensión");
  const cfb = (CFB as any).CFB, file = cfb.read(bytes, { type: "array" });
  const stream = (n: string) => { const e = cfb.find(file, n); if (!e) throw new Error("No es un documento de Word válido"); return Uint8Array.from(e.content); };
  const doc = stream("WordDocument"), dv = new DataView(doc.buffer);
  const flags = dv.getUint16(0x0a, true);
  if (flags & 0x100) throw new Error("El documento está protegido con contraseña");
  const table = stream(flags & 0x200 ? "1Table" : "0Table"), tv = new DataView(table.buffer);
  let p = dv.getUint32(0x1a2, true);
  const end = p + dv.getUint32(0x1a6, true);
  while (p < end && table[p] === 1) p += 3 + tv.getUint16(p + 1, true);
  if (table[p] !== 2) throw new Error("No se encontró el texto del documento");
  const lcb = tv.getUint32(p + 1, true), n = (lcb - 4) / 12, base = p + 5;
  let text = "", left = dv.getUint32(0x4c, true);
  for (let i = 0; i < n && left > 0; i++) {
    const len = Math.min(left, tv.getUint32(base + 4 * (i + 1), true) - tv.getUint32(base + 4 * i, true));
    const fc = tv.getUint32(base + 4 * (n + 1) + 8 * i + 2, true), small = fc & 0x40000000, at = small ? (fc & 0x3fffffff) / 2 : fc;
    text += new TextDecoder(small ? "windows-1252" : "utf-16le").decode(doc.subarray(at, at + (small ? len : len * 2)));
    left -= len;
  }
  return text.replace(/\x13[^\x14\x15]*\x14?/g, "").replace(/[\x15\x01\x08]/g, "").replace(/\x07/g, "\t").replace(/[\r\x0c]/g, "\n").replace(/\x0b/g, "\n");
}
const paras = (t: string) => t.split(/\r?\n/).map(l => (l.trim() ? `<p>${esc(l)}</p>` : "")).join("\n");

async function pdf(p: Awaited<NonNullable<typeof pandoc>>, opts: any, stdin: string | null, files: any): Promise<Uint8Array> {
  const r = await p.convert({ ...opts, to: "typst", standalone: true, "extract-media": "media", variables: { papersize: "a4", margin: { x: "2.2cm", y: "2.2cm" } } }, stdin, files);
  if (!r.stdout) throw new Error(r.stderr || "No se pudo leer el documento");
  const c = await (typst ??= compiler());
  c.reset_shadow();
  for (const [name, blob] of Object.entries({ ...r.files, ...r.mediaFiles } as Record<string, Blob>))
    c.map_shadow("/" + name.replace(/^\.?\//, ""), new Uint8Array(await new Blob([blob]).arrayBuffer()));
  const style = `#set text(font: ("Liberation Sans", "DejaVu Sans"))\n#show math.equation: set text(font: "DejaVu Math TeX Gyre")\n#show raw: set text(font: "DejaVu Sans Mono", size: 0.9em)\n#show link: underline\n#set table(stroke: 0.5pt + luma(160))\n#set par(spacing: 1.15em)\n#show heading: set block(above: 1.5em, below: 0.9em)\n`;
  // La plantilla de pandoc fija su propia tabla sin bordes; la nuestra va después.
  const main = r.stdout.replace(/^#show: doc => conf\(/m, m => style + m);
  c.add_source("/main.typ", main);
  const o = c.compile("/main.typ", undefined, "pdf", 1);
  if (!o.result) throw new Error("No se pudo maquetar el PDF: " + String(o.diagnostics?.[0] ?? "").slice(0, 160));
  return o.result;
}

async function convert(opts: any, stdin: string | null, files: any, j: Job): Promise<Out[]> {
  const p = await (pandoc ??= load("pandoc.wasm").then(createPandocInstance));
  const to = DOC_OUT[j.to]!, name = `${j.base}.${j.to}`;
  if (to === "pdf") return [{ name, bytes: await pdf(p, opts, stdin, files) }];
  const o: any = { ...opts, to, standalone: !["plain", "gfm", "markdown"].includes(to) };
  // sin título, HTML y EPUB avisan o dejan el nombre vacío
  if (["html", "epub", "fb2", "tei"].includes(to)) o.metadata = { title: j.base, lang: "es" };
  if (to === "html") { o["embed-resources"] = true; o.variables = { "title-prefix": "" }; }
  if (to === "epub" || to === "pptx" || to === "docx" || to === "odt") o["output-file"] = "out." + j.to;
  const text = !BINARY.has(to) && !["html", "rtf", "fb2", "fodt", "ipynb"].includes(to);
  if (text) o["extract-media"] = "media";
  if (to === "plain") o.wrap = "none";
  const r = await p.convert(o, stdin, files);
  if (o["output-file"]) {
    const b = (r.files as any)[o["output-file"]];
    if (!b) throw new Error(r.stderr || "No se pudo escribir el documento");
    return [{ name, bytes: new Uint8Array(await new Blob([b]).arrayBuffer()) }];
  }
  if (!r.stdout.trim()) throw new Error(r.stderr || "El documento no tiene texto que extraer");
  const out: Out[] = [{ name, bytes: enc(r.stdout) }];
  if (text && to !== "plain") for (const [n, b] of Object.entries(r.mediaFiles)) out.push({ name: n.replace(/^\.?\//, ""), bytes: new Uint8Array(await (b as Blob).arrayBuffer()) });
  return out;
}

export const fromHtml = (html: string, j: Job) => convert({ from: "html" }, `<!doctype html><html><body>${html}</body></html>`, {}, j);

export async function run(j: Job): Promise<Out[]> {
  if (j.engine === "html-doc") return fromHtml(dec(j.bytes), j);
  const from = DOC_IN[j.from]!;
  if (from === "txt") return fromHtml(paras(dec(j.bytes)), j);
  if (from === "doc") return fromHtml(paras(readDoc(j.bytes)), j);
  if (ZIPIN.has(from)) return convert({ from, "input-files": ["in." + from] }, null, { ["in." + from]: new Blob([j.bytes as any]) }, j);
  return convert({ from }, dec(j.bytes), {}, j);
}
