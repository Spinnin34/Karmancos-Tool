import SevenZip from "7z-wasm";
import { load } from "./util";
import type { Job, Out } from "./worker";

let wasm: Promise<ArrayBuffer> | undefined;
const PACK: Record<string, string> = { tgz: "gzip", tbz2: "bzip2", txz: "xz" };
// Compresores de un solo flujo: si dentro hay un .tar hay que abrirlo también.
const STREAM = new Set(["tgz", "gz", "tbz2", "bz2", "txz", "xz", "zst", "tzst", "lzma", "z", "rpm", "deb"]);

export async function run(j: Job): Promise<Out[]> {
  const log: string[] = [];
  const z = await SevenZip({ wasmBinary: await (wasm ??= load("7zz.wasm")), print: s => log.push(s), printErr: s => log.push(s) });
  const FS = z.FS as any;
  const call = (...a: string[]) => {
    log.length = 0; let code: any = 0;
    try { code = z.callMain(a); } catch (e: any) { code = e?.status ?? 2; }
    if (code > 1) throw new Error(log.some(l => /password|encrypted/i.test(l)) ? "El archivo está protegido con contraseña" : log.some(l => /Can.?t open|Cannot open|Is not archive/i.test(l)) ? "El archivo está dañado o no es del tipo indicado" : "No se pudo procesar el archivo comprimido");
  };
  const list = (d: string): string[] => FS.readdir(d).filter((x: string) => x !== "." && x !== "..");
  FS.mkdir("/w"); FS.mkdir("/w/x");
  let src = `/w/${j.base.replace(/[^\w.-]/g, "_") || "archivo"}.${j.from}`;
  FS.writeFile(src, j.bytes);
  call("x", src, "-o/w/x", "-y", "-p", "-bd");
  FS.unlink(src);
  let dir = "/w/x";
  for (let i = 0; STREAM.has(j.from) && i < 3; i++) {
    const inner = list(dir);
    const next = inner.length === 1 ? inner[0]! : inner.find(n => /^data\.tar/.test(n));
    if (!next || !/\.(tar|cpio)(\.\w+)?$|^data\.tar/.test(next)) break;
    const to = `/w/x${i}`; FS.mkdir(to);
    call("x", `${dir}/${next}`, `-o${to}`, "-y", "-p", "-bd");
    dir = to;
  }
  if (!list(dir).length) throw new Error("El archivo está vacío");
  FS.chdir(dir);
  const pack = PACK[j.to], out = `/w/out.${pack ? "tar" : j.to}`;
  call("a", out, "-r", "-y", "-bd", pack ? "-ttar" : `-t${j.to}`, "--", ...list(dir).map(n => "./" + n));
  let final = out;
  if (pack) { final = `/w/out.${j.to}`; call("a", final, out, `-t${pack}`, "-y", "-bd"); }
  return [{ name: `${j.base}.${j.to}`, bytes: FS.readFile(final) }];
}
