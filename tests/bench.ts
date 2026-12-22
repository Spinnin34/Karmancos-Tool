// Banco de pruebas: genera semillas, recorre todas las salidas de cada una y reabre cada resultado como entrada.
// Se abre en /bench.html?g=imagen (o documento, hoja, datos, audio, video, comprimido, 3d, fuente, subtitulo).
import { convert } from "../src/convert";
import { FORMATS, inputs, route, targets, suggest } from "../src/formats";
import * as T from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";

const enc = (s: string) => new TextEncoder().encode(s);
const canvas = async (w = 120, h = 80, type = "image/png") => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d")!; g.fillStyle = "#f01"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff"; g.fillRect(10, 10, 40, 30); g.fillStyle = "#026"; g.fillRect(60, 30, 50, 40); return new Uint8Array(await (await new Promise<Blob>(r => c.toBlob(b => r(b!), type))).arrayBuffer()); };
const wav = () => { const n = 16000, d = new DataView(new ArrayBuffer(44 + n * 2)), s = (o: number, t: string) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0))); s(0, "RIFF"); d.setUint32(4, 36 + n * 2, true); s(8, "WAVEfmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 16000, true); d.setUint32(28, 32000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, "data"); d.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) d.setInt16(44 + i * 2, Math.sin(i / 6) * 9000, true); return new Uint8Array(d.buffer); };
const MD = "# Informe anual ñ\n\nUn **texto** con *énfasis*, `código` y una [web](https://example.com).\n\n## Lista\n\n- uno\n- dos\n\n1. primero\n2. segundo\n\n| Mes | Ventas |\n|---|---|\n| Enero | 10 |\n| Febrero | 25 |\n\nFórmula $x^2+1$.\n";
const seeds: Record<string, () => Promise<[string, Uint8Array][]>> = {
  imagen: async () => [["png", await canvas()], ["svg", enc('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><rect width="20" height="10" fill="red"/></svg>')]],
  documento: async () => [["md", enc(MD)]],
  hoja: async () => [["csv", enc("nombre,edad,fecha\nAna,31,2024-05-01\nLuis,28,2023-01-15\n")]],
  datos: async () => [["json", enc('{"titulo":"prueba","n":3,"ok":true,"lista":[{"a":1,"b":"x"},{"a":2,"b":"y"}],"sub":{"k":"v"}}')]],
  audio: async () => [["wav", wav()]],
  video: async () => { const [v] = await convert(new Blob([wav() as any]), "v.wav", "wav", "mp4", O, () => {}); return [["mp4", v!.bytes]]; },
  comprimido: async () => { const { zipSync } = await import("fflate"); return [["zip", zipSync({ "a.txt": enc("hola"), "dir/ñ.txt": enc("adiós") })]]; },
  "3d": async () => [["stl", new Uint8Array((new STLExporter().parse(new T.Mesh(new T.TorusGeometry(1, 0.4, 8, 16)), { binary: true }) as DataView).buffer as ArrayBuffer)]],
  fuente: async () => [["ttf", new Uint8Array(await (await fetch("/vendor/fonts/LiberationSans-Regular.ttf")).arrayBuffer())]],
  subtitulo: async () => [["srt", enc("1\n00:00:01,000 --> 00:00:02,500\nHola <i>mundo</i>\n\n2\n00:00:03,000 --> 00:00:04,000\nDos\nlíneas\n")]],
};
const O = { quality: 80, max: 0 };
const R: any = ((window as any).R = { ok: [], bad: [], slow: [], done: false }), F: Record<string, Uint8Array> = ((window as any).F = {});
(window as any).T = { convert, targets, inputs, route, FORMATS, suggest, O };
async function one(a: string, b: string, bytes: Uint8Array) {
  const t = performance.now();
  try { const o = await convert(new Blob([bytes as any]), "prueba." + a, a, b, O, () => {}); R.ok.push(`${a}>${b}:${o.map(x => x.bytes.length).join("+")}`); F[b] ??= o[0]!.bytes; }
  catch (e: any) { R.bad.push(`${a}>${b}: ${String(e?.message ?? e).slice(0, 150)}`); }
  const ms = performance.now() - t; if (ms > 4000) R.slow.push(`${a}>${b} ${Math.round(ms)}ms`);
  document.querySelector("#log")!.textContent = `${R.ok.length} bien, ${R.bad.length} mal\n${R.bad.join("\n")}`;
}
(window as any).fix = async (file: string, tos: string[]) => { const a = file.split(".").pop()!, b = new Uint8Array(await (await fetch("/fix/" + file)).arrayBuffer()); const out: string[] = []; for (const t of tos) { const s = performance.now(); try { const o = await convert(new Blob([b as any]), file, a, t, O, () => {}); (window as any).last = o; out.push(`${a}>${t} ${o.map(x => x.name + ":" + x.bytes.length).slice(0, 3)} ${Math.round(performance.now() - s)}ms`); } catch (e: any) { out.push(`${a}>${t} ERROR ${e.message}`); } } return out; };
const g = new URLSearchParams(location.search).get("g");
if (g) {
  const used = new Set<string>();
  for (const [id, b] of await seeds[g]!()) { used.add(id); F[id] = b; for (const t of targets(id)) await one(id, t, b); }
  for (const id of Object.keys(F)) if (!used.has(id) && inputs().includes(id) && FORMATS.get(id)!.group === g) await one(id, route(id, "png") && g === "imagen" ? "png" : suggest(id), F[id]!);
  R.untested = inputs().filter(i => FORMATS.get(i)!.group === g && !F[i]);
  R.done = true;
}
