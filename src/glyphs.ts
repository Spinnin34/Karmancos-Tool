// Letras propias hechas de bloques: tres columnas por cinco filas, solo ángulos rectos.
// 1 = bloque; a, b = bloque sin la esquina exterior de arriba o de abajo; h = media anchura.
const SRC: Record<string, string> = {
  A: "111 101 111 101 101", B: "11a 101 11h 101 11b", C: "111 100 100 100 111", D: "11a 101 101 101 11b", E: "111 100 110 100 111",
  F: "111 100 110 100 100", G: "111 100 101 101 111", H: "101 101 111 101 101", I: "1 1 1 1 1", J: "001 001 001 101 111",
  K: "101 101 110 101 101", L: "100 100 100 100 111", M: "11111 10101 10101 10101 10101", N: "1001 1101 1011 1001 1001", O: "111 101 101 101 111",
  P: "111 101 111 100 100", Q: "111 101 101 111 001", R: "111 101 11h 101 101", S: "111 100 111 001 111", T: "111 010 010 010 010",
  U: "101 101 101 101 111", V: "101 101 101 101 010", W: "10101 10101 10101 10101 11111", X: "101 101 010 101 101", Y: "101 101 111 010 010", Z: "111 001 010 100 111",
  0: "111 101 101 101 111", 1: "110 010 010 010 111", 2: "111 001 111 100 111", 3: "111 001 011 001 111", 4: "101 101 111 001 001",
  5: "111 100 111 001 11b", 6: "111 100 111 101 111", 7: "111 001 001 001 001", 8: "111 101 111 101 111", 9: "111 101 111 001 111", "?": "111 001 011 000 010",
};
export const glyph = (c: string) => (SRC[c] ?? SRC["?"]!).split(" ");
/** Ancho de una palabra en celdas, con bloques de kx celdas y separación gap. */
export const width = (word: string, kx: number, gap: number) => [...word].reduce((n, c) => n + glyph(c)[0]!.length * kx + gap, -gap);
const cut = (bit: string, u: number, v: number, ky: number) => u >= 0.5 && (bit === "h" || (bit === "a" && v < 0.4) || (bit === "b" && v >= 1 - Math.ceil(ky * 0.4) / ky - 1e-6));
/** Celdas llenas de una palabra: cada bloque son kx × ky celdas. */
export function cells(word: string, kx: number, ky: number, gap: number) {
  const out: [number, number][] = [];
  let left = 0;
  for (const c of word) {
    const g = glyph(c);
    g.forEach((row, r) => [...row].forEach((bit, q) => { if (bit !== "0") for (let v = 0; v < ky; v++) for (let u = 0; u < kx; u++) if (!cut(bit, u / kx, v / ky, ky)) out.push([left + q * kx + u, r * ky + v]); }));
    left += g[0]!.length * kx + gap;
  }
  return out;
}
