import { expect, test } from "bun:test";
import * as X from "xlsx";
import { readDoc } from "../src/engines/doc";
import { parse, write } from "../src/engines/subs";
import { COUNT, detect, FORMATS, inputs, route, search, suggest, targets } from "../src/formats";

test("cada ruta apunta a un formato registrado y nunca a sí misma", () => {
  for (const a of inputs()) for (const b of targets(a)) { expect(FORMATS.has(a) && FORMATS.has(b)).toBe(true); expect(a).not.toBe(b); }
  expect(COUNT).toBeGreaterThan(1000);
});
test("toda entrada tiene una sugerencia válida", () => { for (const a of inputs()) expect(route(a, suggest(a))).toBeDefined(); });
test("detecta extensiones dobles, alias y desconocidas", () => {
  expect(detect("a.tar.gz")).toBe("tgz"); expect(detect("FOTO.HEIC")).toBe("heic"); expect(detect("x.nada")).toBe(""); expect(detect("sin")).toBe("");
});
test("la búsqueda entiende apodos", () => { expect(search(targets("pdf"), "world")[0]).toBe("docx"); expect(search(targets("pdf"), "exel")[0]).toBe("xlsx"); });
test("subtítulos: ida y vuelta", () => {
  const c = parse("1\n00:00:01,000 --> 00:00:02,500\nHola\ndos\n", "srt");
  for (const f of ["vtt", "ass", "ssa", "sbv", "ttml"]) expect(parse(write(c, f), f)).toEqual(c);
});
test(".doc: lee piezas de 8 y 16 bits en orden", () => {
  const word = new Uint8Array(1024), v = new DataView(word.buffer), a = "Hola mundo\r", b = "Año ñandú €\r";
  v.setUint16(0, 0xa5ec, true); v.setUint16(0x0a, 0x200, true); v.setUint32(0x4c, a.length + b.length, true);
  [...a].forEach((c, i) => (word[600 + i] = c.charCodeAt(0))); [...b].forEach((c, i) => v.setUint16(700 + i * 2, c.charCodeAt(0), true));
  const t = new Uint8Array(4200), tv = new DataView(t.buffer); // la tabla empieza en 16
  t[16] = 2; tv.setUint32(17, 4 + 2 * 12, true);
  [0, a.length, a.length + b.length].forEach((n, i) => tv.setUint32(21 + i * 4, n, true));
  tv.setUint32(33 + 2, (600 * 2) | 0x40000000, true); tv.setUint32(41 + 2, 700, true);
  v.setUint32(0x1a2, 16, true); v.setUint32(0x1a6, 33, true);
  const C = (X as any).CFB, f = C.utils.cfb_new(); C.utils.cfb_add(f, "/WordDocument", word); C.utils.cfb_add(f, "/1Table", t);
  expect(readDoc(new Uint8Array(C.write(f, { type: "array" })))).toBe("Hola mundo\nAño ñandú €\n");
});
