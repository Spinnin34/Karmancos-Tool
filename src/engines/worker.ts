// Todo lo que no necesita DOM se ejecuta aquí para no congelar las animaciones.
import type { Engine } from "../formats";
export interface Opts { quality: number; max: number }
export interface Out { name: string; bytes: Uint8Array }
export interface Job { id: number; engine: Engine | "png" | "html-doc"; bytes: Uint8Array; base: string; from: string; to: string; opts: Opts }

const run: Record<string, () => Promise<{ run(j: Job): Promise<Out[]> }>> = {
  image: () => import("./image"), png: () => import("./image"), "image-doc": () => import("./image"),
  doc: () => import("./doc"), "html-doc": () => import("./doc"),
  sheet: () => import("./sheet"), data: () => import("./sheet"),
  archive: () => import("./archive"), font: () => import("./font"), subs: () => import("./subs"),
};
self.onmessage = async (e: MessageEvent<Job>) => {
  const j = e.data;
  try {
    const out = await (await run[j.engine]!()).run(j);
    if (!out.length || out.some(o => !o.bytes.length)) throw new Error("El resultado salió vacío");
    const own = out.map(o => ({ name: o.name, bytes: o.bytes.byteLength === o.bytes.buffer.byteLength ? o.bytes : o.bytes.slice() }));
    postMessage({ id: j.id, out: own }, { transfer: own.map(o => o.bytes.buffer as ArrayBuffer) });
  } catch (err: any) {
    postMessage({ id: j.id, error: String(err?.message ?? err) || "Error desconocido" });
  }
};
