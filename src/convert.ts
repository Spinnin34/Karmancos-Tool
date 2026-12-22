// Decide qué motor hace cada conversión y encadena los pasos.
import { route } from "./formats";
import { b64 } from "./engines/util";
import type { Job, Opts, Out } from "./engines/worker";
export type { Opts, Out };

const SCAN = "El PDF es un escaneo sin texto. Conviértelo a imagen, Word o PowerPoint";
let worker: Worker | undefined, seq = 0, stopNow: ((e: Error) => void) | undefined;
const pending = new Map<number, { ok: (o: Out[]) => void; no: (e: Error) => void }>();
function drop(why: string) { worker?.terminate(); worker = undefined; for (const p of pending.values()) p.no(new Error(why)); pending.clear(); }

function send(j: Omit<Job, "id">): Promise<Out[]> {
  if (!worker) {
    worker = new Worker("/worker.js", { type: "module" });
    worker.onmessage = e => { const p = pending.get(e.data.id); pending.delete(e.data.id); if (e.data.error) p?.no(new Error(e.data.error)); else p?.ok(e.data.out); };
    worker.onerror = e => drop("El motor falló: " + (e.message || "memoria insuficiente"));
  }
  const id = ++seq;
  return new Promise((ok, no) => { pending.set(id, { ok, no }); worker!.postMessage({ ...j, id }); });
}
/** Suelta la interfaz al momento, aunque el motor esté cargando o trabajando fuera del worker. */
export function cancel() {
  stopNow?.(new Error("Cancelado")); stopNow = undefined;
  drop("Cancelado");
  import("./engines/media").then(m => m.abort());
}
export function convert(...a: Parameters<typeof work>): Promise<Out[]> {
  return Promise.race([work(...a), new Promise<never>((_, no) => { stopNow = no; })]);
}

async function svgToPng(bytes: Uint8Array, gz: boolean, max: number): Promise<Uint8Array> {
  let blob = new Blob([bytes as any], { type: "image/svg+xml" });
  if (gz) blob = new Blob([await new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()], { type: "image/svg+xml" });
  // sin tamaño propio algunos navegadores no lo dibujan
  const xml = new DOMParser().parseFromString(await blob.text(), "image/svg+xml"), root = xml.documentElement;
  if (root.nodeName !== "svg") throw new Error("El SVG no es válido");
  const vb = (root.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number), px = (k: string) => { const v = root.getAttribute(k) ?? ""; return /^[\d.]+(px)?$/.test(v) ? parseFloat(v) : 0; };
  const w = px("width") || vb[2] || 1024, h = px("height") || vb[3] || w, k = max ? max / Math.max(w, h) : Math.max(1, 1024 / Math.max(w, h));
  if (!root.hasAttribute("viewBox")) root.setAttribute("viewBox", `0 0 ${w} ${h}`);
  root.setAttribute("width", String(w * k)); root.setAttribute("height", String(h * k));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(xml)], { type: "image/svg+xml" }));
  try {
    const im = new Image(); im.src = url;
    await im.decode().catch(() => { throw new Error("El SVG no es válido"); });
    const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height);
    return new Uint8Array(await (await new Promise<Blob>(r => c.toBlob(b => r(b!), "image/png"))).arrayBuffer());
  } finally { URL.revokeObjectURL(url); }
}

async function work(file: Blob, fileName: string, from: string, to: string, opts: Opts, tick: (p: number) => void): Promise<Out[]> {
  const engine = route(from, to);
  if (!engine) throw new Error(`No hay conversión de ${from.toUpperCase()} a ${to.toUpperCase()}`);
  const base = fileName.replace(/\.tar\.\w+$|\.[^.]+$/i, "") || "archivo";
  if (engine === "media") return (await import("./engines/media")).media(file, base, from, to, opts, tick);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!bytes.length) throw new Error("El archivo está vacío");
  const job = (o: Partial<Job>) => send({ engine, bytes, base, from, to, opts, ...o } as Job);
  const images = async (pngs: Uint8Array[]): Promise<Out[]> => {
    const o = { ...opts, max: 0 };
    // un solo TIFF con todas las páginas sería lo ideal, pero un archivo por página abre en cualquier sitio
    const out: Out[] = [];
    for (let i = 0; i < pngs.length; i++) {
      const name = pngs.length > 1 ? `${base}-${String(i + 1).padStart(String(pngs.length).length, "0")}` : base;
      if (to === "png") out.push({ name: name + ".png", bytes: pngs[i]! });
      else out.push(...await job({ engine: "image", bytes: pngs[i]!, from: "png", base: name, opts: o }));
      tick(0.6 + 0.4 * (i + 1) / pngs.length);
    }
    return out;
  };
  const embed = (pngs: Uint8Array[]) => pngs.map(p => `<p><img src="data:image/png;base64,${b64(p)}"/></p>`).join("\n");
  const html = (h: string) => job({ engine: "html-doc", bytes: new TextEncoder().encode(h) });

  switch (engine) {
    case "model": return (await import("./engines/model")).model(bytes, base, from, to);
    case "svg": {
      const png = await svgToPng(bytes, from === "svgz", opts.max);
      if (to === "png") return [{ name: base + ".png", bytes: png }];
      return job({ engine: route("png", to) as any, bytes: png, from: "png" });
    }
    case "doc-image": {
      const [pdf] = await job({ engine: "doc", to: "pdf" });
      tick(0.3);
      const P = await import("./engines/pdf"), d = await P.open(pdf!.bytes);
      try { return await images(await P.pages(d, opts.max, p => tick(0.3 + p * 0.3))); } finally { d.loadingTask.destroy(); }
    }
    case "pdf-image": case "pdf-pptx": case "pdf-doc": case "pdf-sheet": {
      const P = await import("./engines/pdf"), d = await P.open(bytes);
      try {
        if (engine === "pdf-image") return await images(await P.pages(d, opts.max, p => tick(p * 0.6)));
        if (engine === "pdf-pptx") return await html(embed(await P.pages(d, opts.max || 2000, p => tick(p * 0.8))));
        if (engine === "pdf-sheet") {
          const rows = await P.toTable(d, p => tick(p * 0.8));
          if (!rows.length) throw new Error(SCAN);
          const csv = rows.map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
          return job({ engine: "sheet", from: "csv", bytes: new TextEncoder().encode(csv) });
        }
        let h = await P.toHtml(d, tick);
        if (!h) { if (!["docx", "odt", "epub", "html", "rtf", "htm", "xhtml", "fodt"].includes(to)) throw new Error(SCAN); h = embed(await P.pages(d, opts.max || 2000, tick)); }
        return await html(h);
      } finally { d.loadingTask.destroy(); }
    }
    default: return job({});
  }
}
