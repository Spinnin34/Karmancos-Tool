// Lectura de PDF en el hilo principal: pdf.js trae su propio worker y necesita canvas.
import * as pdfjs from "pdfjs-dist";
import { esc } from "./util";

pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.mjs";
export type Tick = (p: number) => void;

export async function open(bytes: Uint8Array) {
  try {
    return await pdfjs.getDocument({ data: bytes.slice(), fontExtraProperties: true, cMapUrl: "/vendor/pdfjs/cmaps/", cMapPacked: true, standardFontDataUrl: "/vendor/pdfjs/standard_fonts/", wasmUrl: "/vendor/pdfjs/wasm/", iccUrl: "/vendor/pdfjs/iccs/" } as any).promise;
  } catch (e: any) {
    throw new Error(e?.name === "PasswordException" ? "El PDF está protegido con contraseña" : "El PDF está dañado o no es un PDF");
  }
}
type Doc = Awaited<ReturnType<typeof open>>;
const png = async (c: HTMLCanvasElement) => new Uint8Array(await (await new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error("La página es demasiado grande"))), "image/png"))).arrayBuffer());

/** Dibuja cada página a PNG. max = lado mayor en píxeles; 0 = 200 ppp. */
export async function pages(doc: Doc, max: number, tick: Tick, count = doc.numPages): Promise<Uint8Array[]> {
  const out: Uint8Array[] = [];
  for (let i = 1; i <= count; i++) {
    const page = await doc.getPage(i), v0 = page.getViewport({ scale: 1 }), side = Math.max(v0.width, v0.height);
    const viewport = page.getViewport({ scale: Math.min(max ? max / side : 200 / 72, 8000 / side) });
    const c = document.createElement("canvas");
    c.width = Math.round(viewport.width); c.height = Math.round(viewport.height);
    await page.render({ canvas: c, viewport, background: "#fff" } as any).promise;
    out.push(await png(c));
    c.width = 0; page.cleanup(); tick(i / count);
  }
  return out;
}

interface Run { x: number; w: number; s: string; b: boolean; i: boolean }
interface Line { y: number; x: number; r: number; h: number; runs: Run[] }
const cells = (l: Line): Run[][] => {
  const out: Run[][] = [];
  let end = -1e9;
  for (const r of l.runs) { if (r.x - end > l.h * 1.1 || !out.length) out.push([]); out[out.length - 1]!.push(r); end = r.x + r.w; }
  return out;
};
const plain = (rs: Run[]) => {
  let s = "", end = 0;
  for (const r of rs) { if (s && r.x - end > 1 && !/\s$/.test(s) && !/^\s/.test(r.s)) s += " "; s += r.s; end = r.x + r.w; }
  return s.replace(/\s+/g, " ").trim();
};
const rich = (rs: Run[], heading = false) => {
  let s = "", end = 0, b = false, i = false;
  const set = (nb: boolean, ni: boolean) => { if (i && (!ni || nb !== b)) { s += "</em>"; i = false; } if (b && !nb) s += "</strong>"; if (nb && !b) s += "<strong>"; if (ni && !i) s += "<em>"; b = nb; i = ni; };
  for (const r of rs) { if (s && r.x - end > 1 && !/\s$/.test(s) && !/^\s/.test(r.s)) s += " "; if (r.s.trim()) set(r.b && !heading, r.i); s += esc(r.s); end = r.x + r.w; }
  set(false, false);
  return s.trim();
};

async function lines(page: pdfjs.PDFPageProxy): Promise<Line[]> {
  const tc = await page.getTextContent(), out: Line[] = [];
  const style = (id: string) => { try { const n = String((page.commonObjs.get(id) as any)?.name ?? ""); return [/bold|black|heavy|semibold|demi/i.test(n), /italic|oblique/i.test(n)] as const; } catch { return [false, false] as const; } };
  let cur: Line | undefined;
  for (const it of tc.items as any[]) {
    // los espacios sueltos miden todo el hueco y taparían la separación entre columnas
    if (!it.str?.trim()) continue;
    const [, , c, d, x, y] = it.transform, h = Math.hypot(c, d) || it.height || 10;
    if (!cur || Math.abs(cur.y - y) > Math.max(h, cur.h) * 0.45) { out.push(cur = { y, x, r: x, h, runs: [] }); }
    const [b, i] = style(it.fontName);
    cur.runs.push({ x, w: it.width, s: it.str, b, i });
    cur.x = Math.min(cur.x, x); cur.r = Math.max(cur.r, x + it.width); cur.h = Math.max(cur.h, h);
  }
  // celdas de una misma fila escritas por separado: se unen por altura
  const rows: Line[] = [];
  for (const l of out) {
    const same = rows.slice(-6).find(r => Math.abs(r.y - l.y) < 2 && (l.x > r.r || l.r < r.x));
    if (same) { same.runs.push(...l.runs); same.x = Math.min(same.x, l.x); same.r = Math.max(same.r, l.r); } else rows.push(l);
  }
  rows.forEach(l => l.runs.sort((a, b) => a.x - b.x));
  return rows;
}

async function images(page: pdfjs.PDFPageProxy): Promise<{ y: number; html: string }[]> {
  const ops = await page.getOperatorList(), O = pdfjs.OPS, out: { y: number; html: string }[] = [];
  let m = [1, 0, 0, 1, 0, 0]; const stack: number[][] = [];
  const mul = (a: number[], b: number[]) => [a[0]! * b[0]! + a[2]! * b[1]!, a[1]! * b[0]! + a[3]! * b[1]!, a[0]! * b[2]! + a[2]! * b[3]!, a[1]! * b[2]! + a[3]! * b[3]!, a[0]! * b[4]! + a[2]! * b[5]! + a[4]!, a[1]! * b[4]! + a[3]! * b[5]! + a[5]!];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const f = ops.fnArray[i], a = ops.argsArray[i] as any;
    if (f === O.save || f === O.paintFormXObjectBegin) { stack.push(m); if (f === O.paintFormXObjectBegin && a?.[0]) m = mul(m, [...a[0]]); }
    else if (f === O.restore || f === O.paintFormXObjectEnd) m = stack.pop() ?? m;
    else if (f === O.transform) m = mul(m, Array.from(a.length === 1 ? a[0] : a) as number[]);
    else if (f === O.paintImageXObject) {
      const id = a[0] as string, pool = id.startsWith("g_") ? page.commonObjs : page.objs;
      const img: any = await Promise.race([new Promise(r => pool.get(id, r)), new Promise(r => setTimeout(r, 4000))]);
      if (!img || img.width < 24 || img.height < 24) continue;
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      const g = c.getContext("2d")!;
      if (img.bitmap) g.drawImage(img.bitmap, 0, 0);
      else if (img.data) {
        const n = img.width * img.height, px = g.createImageData(img.width, img.height), step = img.data.length / n;
        if (step < 1) { const row = (img.width + 7) >> 3; for (let k = 0; k < n; k++) { const v = (img.data[((k / img.width) | 0) * row + ((k % img.width) >> 3)] >> (7 - ((k % img.width) & 7))) & 1 ? 255 : 0; px.data.set([v, v, v, 255], k * 4); } }
        else for (let k = 0; k < n; k++) { const o = k * step; px.data.set(step === 1 ? [img.data[o], img.data[o], img.data[o], 255] : [img.data[o], img.data[o + 1], img.data[o + 2], step === 4 ? img.data[o + 3] : 255], k * 4); }
        g.putImageData(px, 0, 0);
      } else continue;
      out.push({ y: Math.max(m[5]!, m[5]! + m[3]!), html: `<p><img src="${c.toDataURL("image/png")}" width="${Math.round(Math.hypot(m[0]!, m[1]!) * 96 / 72)}"/></p>` });
    }
  }
  return out;
}

const BULLET = /^\s*(?:[•●▪◦‣·–-]|\uf0b7)\s+/, NUM = /^\s*\d{1,2}[.)]\s+/;
/** Reconstruye títulos, párrafos, listas, tablas e imágenes. Devuelve "" si el PDF no tiene texto. */
export async function toHtml(doc: Doc, tick: Tick): Promise<string> {
  const all: { ls: Line[]; im: { y: number; html: string }[]; h: number }[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i), im = await images(page).catch(() => []);
    all.push({ ls: await lines(page), im, h: page.view[3]! - page.view[1]! });
    page.cleanup(); tick((i / doc.numPages) * 0.7);
  }
  const size = new Map<number, number>();
  for (const p of all) for (const l of p.ls) { const k = Math.round(l.h * 2) / 2; size.set(k, (size.get(k) ?? 0) + plain(l.runs).length); }
  if (!size.size) return "";
  const body = [...size].sort((a, b) => b[1] - a[1])[0]![0];
  const heads = [...size.keys()].filter(s => s > body * 1.15).sort((a, b) => b - a);
  const html: string[] = [];
  let para = "", list = "";
  const flush = () => { if (para) html.push(list ? `<li>${para}</li>` : `<p>${para}</p>`); para = ""; };
  const setList = (t: string) => { if (list !== t) { flush(); if (list) html.push(`</${list}>`); if (t) html.push(`<${t}>`); list = t; } };
  for (const { ls, im, h } of all) {
    const right = Math.max(...ls.map(l => l.r), 0);
    const pics = im.sort((a, b) => b.y - a.y);
    let prev: Line | undefined;
    for (let k = 0; k < ls.length; k++) {
      const l = ls[k]!, text = plain(l.runs);
      if (l.y < h * 0.08 && /^(p[áa]g(ina|\.)?\s*)?\d+(\s*(\/|de|of)\s*\d+)?$/i.test(text)) continue;
      while (pics[0] && pics[0].y > l.y + l.h) { setList(""); flush(); html.push(pics.shift()!.html); prev = undefined; }
      // tabla: dos o más líneas seguidas con varias celdas
      let n = k; while (n < ls.length && cells(ls[n]!).length > 1 && !BULLET.test(plain(ls[n]!.runs)) && !NUM.test(plain(ls[n]!.runs))) n++;
      if (n - k >= 2) {
        setList(""); flush();
        const g = grid(ls.slice(k, n));
        html.push(`<table><thead><tr>${g[0]!.map(c => `<th>${rich(c, true)}</th>`).join("")}</tr></thead><tbody>${g.slice(1).map(r => `<tr>${r.map(c => `<td>${rich(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
        k = n - 1; prev = undefined; continue;
      }
      const hs = Math.round(l.h * 2) / 2, level = heads.indexOf(hs) + 1;
      if (level && text.length < 200) { setList(""); flush(); const t = `h${Math.min(level, 4)}`; html.push(`<${t}>${rich(l.runs, true)}</${t}>`); prev = undefined; continue; }
      const mark = BULLET.test(text) ? "ul" : NUM.test(text) ? "ol" : "";
      const gap = prev ? prev.y - l.y : 0;
      const brk = !prev || mark || gap > l.h * 1.75 || gap < 0 || prev.r < right - (right - prev.x) * 0.18 || (l.x > prev.x + l.h * 0.9 && !list);
      if (brk) { flush(); if (mark || !list || gap > l.h * 1.75 || l.x < (prev?.x ?? 0) - 2) setList(mark); }
      const s = rich(l.runs).replace(mark === "ul" ? /^((?:<\w+>)*)\s*(?:[•●▪◦‣·–-]|\uf0b7)\s*/ : mark === "ol" ? /^((?:<\w+>)*)\s*\d{1,2}[.)]\s*/ : /^(?!)/, "$1");
      para = para ? (/[\p{L}]-$/u.test(para) && /^\p{Ll}/u.test(s) ? para.slice(0, -1) + s : para + " " + s) : s;
      prev = l;
    }
    if (pics.length) { setList(""); flush(); html.push(...pics.map(p => p.html)); }
  }
  setList(""); flush();
  return html.join("\n");
}

/** Alinea celdas de varias filas en columnas comunes según su posición horizontal. */
function grid(ls: Line[]): Run[][][] {
  const rows = ls.map(cells), spans: [number, number][] = [];
  for (const r of rows) for (const c of r) {
    let a = c[0]!.x, b = c[c.length - 1]!.x + c[c.length - 1]!.w;
    for (let i = spans.length - 1; i >= 0; i--) if (spans[i]![0] < b && spans[i]![1] > a) { a = Math.min(a, spans[i]![0]); b = Math.max(b, spans[i]![1]); spans.splice(i, 1); }
    spans.push([a, b]);
  }
  spans.sort((p, q) => p[0] - q[0]);
  return rows.map(r => spans.map(([a, b]) => r.filter(c => c[0]!.x >= a - 0.5 && c[0]!.x < b).flat()));
}
export async function toTable(doc: Doc, tick: Tick): Promise<string[][]> {
  const out: string[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const ls = await lines(await doc.getPage(i));
    for (let k = 0; k < ls.length; ) {
      let n = k; while (n < ls.length && cells(ls[n]!).length > 1) n++;
      if (n > k) { for (const r of grid(ls.slice(k, n))) out.push(r.map(plain)); k = n; } else out.push([plain(ls[k++]!.runs)]);
    }
    tick(i / doc.numPages);
  }
  return out;
}
