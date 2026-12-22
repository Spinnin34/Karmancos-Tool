import * as X from "xlsx";
import * as yaml from "js-yaml";
import * as toml from "smol-toml";
import { XMLParser, XMLBuilder } from "fast-xml-parser";
import { DATA, SHEET_OUT } from "../formats";
import { dec, enc, esc } from "./util";
import type { Job, Out } from "./worker";

type Row = Record<string, unknown>;
const BOOK: Record<string, X.BookType> = { slk: "sylk", xltx: "xlsx", xls: "biff8" };
const ALL = [...SHEET_OUT] as string[];
const isObj = (v: unknown): v is Row => !!v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);

function parse(t: string, from: string): unknown {
  switch (from) {
    case "json": return JSON.parse(t.replace(/^\uFEFF/, ""));
    case "ndjson": case "jsonl": return t.split(/\r?\n/).filter(l => l.trim()).map(l => JSON.parse(l));
    case "yaml": case "yml": { const r = (yaml as any).loadAll(t) as unknown[]; return r.length === 1 ? r[0] : r; }
    case "toml": return toml.parse(t);
    case "xml": return new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", ignoreDeclaration: true, ignorePiTags: true } as any).parse(t, true);
    case "ini": case "properties": case "env": {
      const root: Row = {}; let cur = root;
      for (const raw of t.split(/\r?\n/)) {
        const l = raw.trim();
        if (!l || /^[#;!]/.test(l)) continue;
        const s = l.match(/^\[(.+)\]$/);
        if (s) { cur = (root[s[1]!] ??= {}) as Row; continue; }
        const m = l.replace(/^export\s+/, "").match(/^([^=:]+?)\s*[=:]\s*(.*)$/);
        if (m) cur[m[1]!] = m[2]!.replace(/^(["'])(.*)\1$/, "$2");
      }
      return root;
    }
    case "plist": {
      const tree = new XMLParser({ preserveOrder: true, ignoreDeclaration: true, ignorePiTags: true, parseTagValue: false } as any).parse(t);
      const text = (n: any[]) => n.map(x => x["#text"] ?? "").join("");
      const val = (n: any): unknown => {
        const k = Object.keys(n).find(x => x !== ":@")!, c = n[k] as any[];
        if (k === "dict") { const o: Row = {}; for (let i = 0; i + 1 < c.length; i += 2) o[text(c[i].key)] = val(c[i + 1]); return o; }
        if (k === "array") return c.map(val);
        if (k === "true" || k === "false") return k === "true";
        return k === "integer" || k === "real" ? Number(text(c)) : text(c);
      };
      const root = tree.find((n: any) => n.plist);
      if (!root) throw new Error("No es un plist en XML");
      return val(root.plist[0]);
    }
  }
  throw new Error("Formato de datos no admitido");
}
/** TOML y plist no tienen nulos ni raíces que no sean objeto. */
const clean = (v: any): any => Array.isArray(v) ? v.filter(x => x != null).map(clean) : isObj(v) ? Object.fromEntries(Object.entries(v).filter(e => e[1] != null).map(([k, x]) => [k, clean(x)])) : v;
const root = (v: unknown): Row => (isObj(v) ? v : { datos: v });
const flat = (v: unknown, p = "", o: Record<string, string> = {}) => {
  if (v && typeof v === "object" && !(v instanceof Date)) for (const [k, x] of Object.entries(v)) flat(x, p ? p + "." + k : k, o);
  else o[p || "valor"] = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
  return o;
};
const plist = (v: unknown): string => v === true ? "<true/>" : v === false ? "<false/>" : v == null ? "<string></string>"
  : typeof v === "number" ? (Number.isInteger(v) ? `<integer>${v}</integer>` : `<real>${v}</real>`)
  : Array.isArray(v) ? `<array>${v.map(plist).join("")}</array>`
  : isObj(v) ? `<dict>${Object.entries(v).map(([k, x]) => `<key>${esc(k)}</key>${plist(x)}`).join("")}</dict>` : `<string>${esc(v instanceof Date ? v.toISOString() : String(v))}</string>`;
const tag = (k: string) => k.trim().replace(/[^\p{L}\p{N}_.-]+/gu, "_").replace(/^(?![\p{L}_])/u, "_");
const xmlSafe = (v: any): any => Array.isArray(v) ? v.map(xmlSafe) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k.startsWith("@") || k === "#text" ? k : tag(k), xmlSafe(x)])) : v instanceof Date ? v.toISOString() : v;

function rows(v: unknown): Row[] {
  let a = v;
  if (isObj(a)) { const lists = Object.values(a).filter(x => Array.isArray(x) && x.some(isObj)); a = lists.length === 1 ? lists[0] : isObj(a) && Object.keys(a).length === 1 && isObj(Object.values(a)[0]) ? rows(Object.values(a)[0]) : [a]; }
  if (!Array.isArray(a)) a = [a];
  return (a as unknown[]).map(r => isObj(r) ? Object.fromEntries(Object.entries(r).map(([k, x]) => [k, x && typeof x === "object" && !(x instanceof Date) ? JSON.stringify(x) : x])) : { valor: r });
}
function sql(r: Row[], name: string): string {
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`, cols = [...new Set(r.flatMap(x => Object.keys(x)))];
  const val = (v: unknown) => v == null || v === "" ? "NULL" : typeof v === "number" ? String(v) : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : `'${(v instanceof Date ? v.toISOString() : String(v)).replace(/'/g, "''")}'`;
  const type = (c: string) => r.every(x => x[c] == null || x[c] === "" || typeof x[c] === "number") ? "NUMERIC" : "TEXT";
  return `CREATE TABLE ${q(name)} (\n${cols.map(c => `  ${q(c)} ${type(c)}`).join(",\n")}\n);\n` + r.map(x => `INSERT INTO ${q(name)} VALUES (${cols.map(c => val(x[c])).join(", ")});`).join("\n") + "\n";
}
export function writeData(v: unknown, to: string, base: string): string {
  switch (to) {
    case "json": return JSON.stringify(v, null, 2) + "\n";
    case "ndjson": case "jsonl": return (Array.isArray(v) ? v : [v]).map(x => JSON.stringify(x)).join("\n") + "\n";
    case "yaml": case "yml": return (yaml as any).dump(clean(v), { lineWidth: 120 });
    case "toml": return toml.stringify(clean(root(v))) + "\n";
    case "xml": { const o = root(v), one = Object.keys(o).length === 1 && !Array.isArray(Object.values(o)[0]) && isObj(Object.values(o)[0]);
      return `<?xml version="1.0" encoding="UTF-8"?>\n` + new XMLBuilder({ ignoreAttributes: false, attributeNamePrefix: "@", format: true }).build(xmlSafe(one ? o : { raiz: Array.isArray(v) ? { elemento: v } : o })); }
    case "plist": return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">${plist(v)}</plist>\n`;
    case "ini": { const o = root(v); let s = ""; for (const [k, x] of Object.entries(o)) if (!isObj(x) && !Array.isArray(x)) s += `${k}=${x ?? ""}\n`;
      for (const [k, x] of Object.entries(o)) if (isObj(x) || Array.isArray(x)) s += `\n[${k}]\n` + Object.entries(flat(x)).map(([a, b]) => `${a}=${b.replace(/\r?\n/g, "\\n")}`).join("\n") + "\n"; return s; }
    case "properties": return Object.entries(flat(v)).map(([a, b]) => `${a.replace(/[ =:]/g, "\\$&")}=${b.replace(/\r?\n/g, "\\n")}`).join("\n") + "\n";
    case "env": return Object.entries(flat(v)).map(([a, b]) => `${a.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}=${JSON.stringify(b)}`).join("\n") + "\n";
    case "sql": return sql(rows(v), base);
  }
  throw new Error("Formato de datos no admitido");
}

function readBook(j: Job): X.WorkBook {
  const o = { cellDates: true, dense: false } as const;
  if (["csv", "tsv"].includes(j.from)) return X.read(dec(j.bytes), { ...o, type: "string", FS: j.from === "tsv" ? "\t" : undefined, raw: false });
  if (["dif", "slk", "prn"].includes(j.from)) return X.read(dec(j.bytes), { ...o, type: "string" });
  return X.read(j.bytes, { ...o, type: "array" });
}
function writeBook(wb: X.WorkBook, j: Job): Out[] {
  const single = ["csv", "tsv", "dif", "slk", "prn", "dbf", "eth"].includes(j.to), names = single ? wb.SheetNames : [wb.SheetNames[0]!];
  // el escritor SYLK falla con fechas que no llevan formato
  if (j.to === "slk") for (const n of names) for (const c of Object.values(wb.Sheets[n]!) as any[]) if (c?.t === "d") c.z ??= "yyyy-mm-dd";
  return names.map(n => {
    const name = `${j.base}${names.length > 1 ? "-" + n.replace(/[\\/:*?"<>|]/g, "_") : ""}.${j.to}`;
    if (j.to === "csv" || j.to === "tsv") return { name, bytes: enc((j.to === "csv" ? "\uFEFF" : "") + X.utils.sheet_to_csv(wb.Sheets[n]!, { FS: j.to === "tsv" ? "\t" : ",", dateNF: "yyyy-mm-dd" }) + "\n") };
    return { name, bytes: new Uint8Array(X.write(wb, { type: "array", bookType: (BOOK[j.to] ?? j.to) as X.BookType, sheet: single ? n : undefined, compression: true })) };
  }).filter((o, i) => names.length === 1 || wb.Sheets[names[i]!]!["!ref"]);
}
const table = (wb: X.WorkBook) => wb.SheetNames.filter(n => wb.Sheets[n]!["!ref"]).map(n => {
  const r = X.utils.sheet_to_json<unknown[]>(wb.Sheets[n]!, { header: 1, raw: false, defval: "", blankrows: false, dateNF: "yyyy-mm-dd" });
  const row = (c: unknown[], t: string) => `<tr>${c.map(x => `<${t}>${esc(String(x))}</${t}>`).join("")}</tr>`;
  return `${wb.SheetNames.length > 1 ? `<h2>${esc(n)}</h2>` : ""}<table><thead>${row(r[0] ?? [], "th")}</thead><tbody>${r.slice(1).map(x => row(x, "td")).join("")}</tbody></table>`;
}).join("\n");

export async function run(j: Job): Promise<Out[]> {
  let wb: X.WorkBook | undefined, value: unknown;
  if (DATA.includes(j.from)) value = parse(dec(j.bytes), j.from); else wb = readBook(j);
  const sheet = ALL.includes(j.to);
  if (!wb && (sheet || j.to === "html" || j.to === "md")) { wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.json_to_sheet(rows(value)), "Datos"); }
  if (sheet) return writeBook(wb!, j);
  if ([...DATA, "sql"].includes(j.to)) {
    if (wb) {
      const all = Object.fromEntries(wb.SheetNames.map(n => [n, X.utils.sheet_to_json<Row>(wb!.Sheets[n]!, { defval: null, UTC: true } as any)]));
      value = wb.SheetNames.length === 1 ? all[wb.SheetNames[0]!] : all;
      if (j.to === "sql") return [{ name: `${j.base}.sql`, bytes: enc(Object.entries(all).filter(e => e[1].length).map(([n, r]) => sql(r, wb!.SheetNames.length === 1 ? j.base : n)).join("\n")) }];
    }
    return [{ name: `${j.base}.${j.to}`, bytes: enc(writeData(value, j.to, j.base)) }];
  }
  return (await import("./doc")).fromHtml(table(wb!), j);
}
