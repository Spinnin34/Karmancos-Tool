import { createFont, woff2 } from "fonteditor-core";
import { deflate, inflate } from "pako";
import { enc } from "./util";
import type { Job, Out } from "./worker";

let ready: Promise<unknown> | undefined;
export async function run(j: Job): Promise<Out[]> {
  // la librería mira window para saber si está en un navegador
  (globalThis as any).window ??= globalThis;
  if (j.from === "woff2" || j.to === "woff2") await (ready ??= woff2.init("/vendor/woff2.wasm"));
  const f = createFont(j.bytes.slice().buffer as any, { type: j.from as any, hinting: true, compound2simple: j.from !== "ttf", inflate: ((d: any) => [...inflate(Uint8Array.from(d))]) as any });
  const r = f.write({ type: j.to as any, hinting: true, deflate: ((d: any) => [...deflate(Uint8Array.from(d))]) as any }) as any;
  return [{ name: `${j.base}.${j.to}`, bytes: typeof r === "string" ? enc(r) : new Uint8Array(r) }];
}
