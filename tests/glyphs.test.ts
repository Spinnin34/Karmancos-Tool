import { expect, test } from "bun:test";
import { FORMATS } from "../src/formats";
import { cells, glyph, width } from "../src/glyphs";

test("todas las letras de los formatos tienen dibujo", () => {
  for (const c of new Set([...FORMATS.keys(), "0123456789"].join("").toUpperCase())) expect(glyph(c), c).not.toEqual(glyph("?"));
});
test("las letras tienen cinco filas iguales y caben en su ancho", () => {
  for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789?") {
    const g = glyph(c); expect(g.length).toBe(5); expect(new Set(g.map(r => r.length)).size).toBe(1);
    for (const k of [2, 3, 5]) { const p = cells(c, k, k, 1); expect(Math.max(...p.map(q => q[0]))).toBeLessThan(width(c, k, 1)); }
  }
});
