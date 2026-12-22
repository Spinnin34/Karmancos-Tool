import { dec, enc, esc } from "./util";
import type { Job, Out } from "./worker";

interface Cue { a: number; b: number; t: string }
const FPS = 25;
const ms = (s: string): number => {
  const m = s.trim().match(/^(?:(\d+):)?(\d+):(\d+)(?:[.,](\d+))?$/);
  if (!m) { const x = s.match(/^([\d.]+)(ms|s)$/); return x ? Math.round(+x[1]! * (x[2] === "s" ? 1000 : 1)) : NaN; }
  return (+(m[1] ?? 0) * 3600 + +m[2]! * 60 + +m[3]!) * 1000 + Math.round(+("0." + (m[4] ?? 0)) * 1000);
};
const pad = (n: number, l = 2) => String(n).padStart(l, "0");
const time = (t: number, sep: string, d = 3) => { t = Math.max(0, Math.round(t)); return `${pad(Math.floor(t / 3.6e6))}:${pad(Math.floor(t / 6e4) % 60)}:${pad(Math.floor(t / 1000) % 60)}${sep}${pad(Math.floor((t % 1000) / 10 ** (3 - d)), d)}`; };
const plain = (s: string) => s.replace(/<[^>]+>/g, "").replace(/\{[^}]*\}/g, "");

export function parse(t: string, from: string): Cue[] {
  t = t.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const out: Cue[] = [];
  if (from === "ass" || from === "ssa") {
    let cols = ["Layer", "Start", "End", "Style", "Name", "MarginL", "MarginR", "MarginV", "Effect", "Text"], ev = false;
    for (const l of t.split("\n")) {
      if (l.startsWith("[")) ev = /events/i.test(l);
      else if (ev && l.startsWith("Format:")) cols = l.slice(7).split(",").map(x => x.trim());
      else if (ev && l.startsWith("Dialogue:")) {
        const p = l.slice(9).split(","), n = cols.length - 1, g = (k: string) => p[cols.indexOf(k)] ?? "";
        out.push({ a: ms(g("Start")), b: ms(g("End")), t: p.slice(n).join(",").replace(/\\N/gi, "\n").replace(/\\h/g, " ").replace(/\{\\i1\}/g, "<i>").replace(/\{\\i0\}/g, "</i>").replace(/\{\\b1\}/g, "<b>").replace(/\{\\b0\}/g, "</b>").replace(/\{[^}]*\}/g, "").trim() });
      }
    }
  } else if (from === "lrc") {
    for (const l of t.split("\n")) { const x = [...l.matchAll(/\[(\d+:\d+(?:[.:]\d+)?)\]/g)]; const s = l.replace(/\[[^\]]*\]/g, "").trim(); for (const m of x) out.push({ a: ms(m[1]!.replace(/^(\d+:\d+):/, "$1.")), b: 0, t: s }); }
    out.sort((p, q) => p.a - q.a);
    out.forEach((c, i) => { c.b = out[i + 1]?.a ?? c.a + 4000; });
  } else if (from === "sub") {
    const fps = +(t.match(/^\{1\}\{1\}([\d.]+)/)?.[1] ?? FPS);
    for (const m of t.matchAll(/^\{(\d+)\}\{(\d*)\}(.*)$/gm)) if (!(m[1] === "1" && m[2] === "1")) out.push({ a: +m[1]! / fps * 1000, b: (m[2] ? +m[2] : +m[1]! + fps * 3) / fps * 1000, t: m[3]!.replace(/\{[^}]*\}/g, "").replace(/\|/g, "\n") });
  } else if (from === "ttml") {
    const un = (s: string) => s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    for (const m of t.matchAll(/<(?:\w+:)?p\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?p>/g)) { const g = (k: string) => m[1]!.match(new RegExp(`\\b${k}="([^"]+)"`))?.[1] ?? ""; const a = ms(g("begin")); out.push({ a, b: g("end") ? ms(g("end")) : a + ms(g("dur")), t: un(m[2]!).trim() }); }
  } else {
    // srt, vtt y sbv: bloques separados por líneas en blanco
    for (const blk of t.split(/\n\s*\n/)) {
      const ls = blk.split("\n"), i = ls.findIndex(l => from === "sbv" ? /^\d+:\d+:\d+\.\d+,/.test(l) : l.includes("-->"));
      if (i < 0) continue;
      const [a, b] = ls[i]!.split(from === "sbv" ? "," : "-->");
      out.push({ a: ms(a!), b: ms(b!.trim().split(/\s/)[0]!), t: ls.slice(i + 1).join("\n").trim() });
    }
  }
  const ok = out.filter(c => Number.isFinite(c.a) && Number.isFinite(c.b) && c.t);
  if (!ok.length) throw new Error("No se encontraron subtítulos en el archivo");
  return ok;
}
export function write(c: Cue[], to: string): string {
  const ass = (s: string) => s.replace(/<i>/g, "{\\i1}").replace(/<\/i>/g, "{\\i0}").replace(/<b>/g, "{\\b1}").replace(/<\/b>/g, "{\\b0}").replace(/<[^>]+>/g, "").replace(/\n/g, "\\N");
  switch (to) {
    case "srt": return c.map((x, i) => `${i + 1}\n${time(x.a, ",")} --> ${time(x.b, ",")}\n${x.t}\n`).join("\n");
    case "vtt": return "WEBVTT\n\n" + c.map(x => `${time(x.a, ".")} --> ${time(x.b, ".")}\n${x.t}\n`).join("\n");
    case "sbv": return c.map(x => `${time(x.a, ".").slice(1)},${time(x.b, ".").slice(1)}\n${plain(x.t)}\n`).join("\n");
    case "lrc": return c.map(x => `[${pad(Math.floor(x.a / 6e4))}:${pad(Math.floor(x.a / 1000) % 60)}.${pad(Math.floor((x.a % 1000) / 10))}]${plain(x.t).replace(/\n/g, " ")}`).join("\n") + "\n";
    case "sub": return `{1}{1}${FPS}\n` + c.map(x => `{${Math.round(x.a / 1000 * FPS)}}{${Math.round(x.b / 1000 * FPS)}}${plain(x.t).replace(/\n/g, "|")}`).join("\n") + "\n";
    case "ttml": return `<?xml version="1.0" encoding="UTF-8"?>\n<tt xmlns="http://www.w3.org/ns/ttml" xml:lang="es"><body><div>\n${c.map(x => `<p begin="${time(x.a, ".")}" end="${time(x.b, ".")}">${esc(plain(x.t)).replace(/\n/g, "<br/>")}</p>`).join("\n")}\n</div></body></tt>\n`;
    case "ass": case "ssa": { const v4 = to === "ssa";
      return `[Script Info]\nScriptType: v4.00${v4 ? "" : "+"}\n\n[V4${v4 ? "" : "+"} Styles]\n` + (v4 ? "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, TertiaryColour, BackColour, Bold, Italic, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, AlphaLevel, Encoding\nStyle: Default,Arial,20,16777215,65535,0,0,0,0,1,1,1,2,10,10,10,0,1" : "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,20,&H00FFFFFF,&H0000FFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1,1,2,10,10,10,1")
        + `\n\n[Events]\nFormat: ${v4 ? "Marked" : "Layer"}, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` + c.map(x => `Dialogue: ${v4 ? "Marked=0" : "0"},${time(x.a, ".", 2).slice(1)},${time(x.b, ".", 2).slice(1)},Default,,0,0,0,,${ass(x.t)}`).join("\n") + "\n"; }
    case "txt": return c.map(x => plain(x.t)).join("\n") + "\n";
    case "csv": return "\uFEFFinicio,fin,texto\n" + c.map(x => `${time(x.a, ".")},${time(x.b, ".")},"${plain(x.t).replace(/"/g, '""')}"`).join("\n") + "\n";
    case "json": return JSON.stringify(c.map(x => ({ inicio: x.a / 1000, fin: x.b / 1000, texto: plain(x.t) })), null, 2) + "\n";
  }
  throw new Error("Formato de subtítulos no admitido");
}
export const run = async (j: Job): Promise<Out[]> => [{ name: `${j.base}.${j.to}`, bytes: enc(write(parse(dec(j.bytes), j.from), j.to)) }];
