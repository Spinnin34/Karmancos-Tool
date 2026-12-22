export const enc = (s: string) => new TextEncoder().encode(s);
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const load = async (path: string) => {
  const r = await fetch("/vendor/" + path);
  if (!r.ok) throw new Error("No se pudo cargar el motor (" + path + ")");
  return r.arrayBuffer();
};
/** Decodifica texto respetando BOM; si no es UTF-8 válido, usa Windows-1252. */
export function dec(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); }
}
export function b64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return btoa(s);
}
