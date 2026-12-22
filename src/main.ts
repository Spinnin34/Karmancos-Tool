import { zipSync } from "fflate";
import { convert, cancel, type Out } from "./convert";
import { COUNT, FORMATS, GROUPS, detect, inputs, route, search, suggest, targets, type Group } from "./formats";
import { Stage } from "./stage";
import { show, viewable } from "./preview";

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const calm = matchMedia("(prefers-reduced-motion: reduce)"), body = document.body;
interface Item { id: number; file: File; from: string; to: string; state: "ready" | "run" | "done" | "err"; p: number; real: boolean; outs: Out[]; msg: string }
let items: Item[] = [], sel = 0, uid = 0, busy = false, stop = false, from = "pdf", to = "docx", chosen = false, lpage = 0;

const A = $<HTMLButtonElement>("#a"), B = $<HTMLButtonElement>("#b"), swap = $<HTMLButtonElement>("#swap"), pct = $("#pct"), go = $<HTMLButtonElement>("#go");
const list = $("#list"), panel = $<HTMLFormElement>("#panel"), fileIn = $<HTMLInputElement>("#file");
const size = (n: number) => { const u = ["B", "KB", "MB", "GB"]; let i = 0; while (n >= 1000 && i < 3) { n /= 1000; i++; } return n.toLocaleString("es", { maximumFractionDigits: n < 10 && i ? 1 : 0 }) + " " + u[i]; };
const store = { get: (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} } };

let stage: Stage;
let tt: Timer;
function toast(s: string) { const t = $("#toast"); t.textContent = s; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 3600); }

// ---------- letras que se barajan al cambiar ----------
const timers = new WeakMap<Element, Timer>();
function scramble(el: Element, text: string) {
  if (el.textContent === text) return;
  clearInterval(timers.get(el));
  if (calm.matches) { el.textContent = text; return; }
  let k = 0; const abc = "ABCDEFGHJKLMNPRSTUVXYZ0123456789";
  timers.set(el, setInterval(() => {
    k += 0.5;
    el.textContent = [...text].map((c, i) => (i < k || c === " " ? c : abc[(Math.random() * abc.length) | 0])).join("");
    if (k >= text.length) { clearInterval(timers.get(el)); el.textContent = text; }
  }, 24));
}
function pair() {
  const it = items[sel], a = it?.from || (it ? "?" : from), b = it ? it.to || "?" : to;
  stage?.set(a.toUpperCase(), b.toUpperCase());
  for (const [el, id, role] of [[A, a, "origen"], [B, b, "destino"]] as const) {
    const name = FORMATS.get(id)?.name ?? "Sin reconocer";
    scramble(el.querySelector("b")!, id); scramble(el.querySelector("i")!, name);
    el.setAttribute("aria-label", `Formato de ${role}: ${id.toUpperCase()}, ${name}. Cambiar`);
  }
  swap.disabled = !!items.length || !route(b, a);
  A.disabled = B.disabled = busy;
}

// ---------- demostración en reposo ----------
const DEMO = [["pdf", "docx"], ["heic", "jpg"], ["mp4", "gif"], ["xlsx", "pdf"], ["wav", "mp3"], ["png", "webp"], ["rar", "zip"], ["docx", "epub"], ["obj", "stl"], ["json", "csv"]];
let demo = 0;
async function idle() {
  const wait = (ms: number) => new Promise(r => setTimeout(r, ms)), free = () => !chosen && !items.length && !$<HTMLDialogElement>("#picker").open;
  for (;;) {
    await wait(2600);
    if (calm.matches || !free() || document.hidden) continue;
    stage.progress(1); await wait(3000);
    if (!free()) { if (!items.length) stage.progress(0); continue; }
    demo = (demo + 1) % DEMO.length; [from, to] = DEMO[demo] as [string, string];
    stage.progress(0, true); pair();
  }
}

// ---------- inversión de color ----------
let inverted = false, wave: Animation | undefined;
function invert(on: boolean, el: Element = B) {
  if (inverted === on) return;
  const root = document.documentElement, flood = $("#flood");
  const set = (v: boolean) => { flood.hidden = true; wave = undefined; root.classList.toggle("inv", v); $("meta[name=theme-color]").setAttribute("content", v ? "#ff0a14" : "#000000"); stage.repaint(); };
  // si había otra inversión a medias, se da por terminada antes de empezar esta
  if (wave) { wave.onfinish = null; wave.cancel(); set(inverted); }
  inverted = on;
  if (calm.matches || document.hidden) return set(on);
  const r = el.getBoundingClientRect(), at = `at ${r.left + r.width / 2}px ${r.top + r.height / 2}px`;
  flood.hidden = false;
  wave = flood.animate([{ clipPath: `circle(0% ${at})` }, { clipPath: `circle(150% ${at})` }], { duration: 750, easing: "cubic-bezier(.76,0,.24,1)", fill: "forwards" });
  const mine = wave, end = () => { if (wave === mine) { set(on); mine.onfinish = null; mine.cancel(); } };
  // el temporizador garantiza el final aunque el navegador congele las animaciones
  mine.onfinish = end; setTimeout(end, 900);
}

// ---------- cola ----------
function add(files: Iterable<File>, x = innerWidth / 2, y = innerHeight * 0.4) {
  const fresh = [...files].map((file): Item => {
    const f = detect(file.name), t = f && (chosen && route(f, to) ? to : suggest(f));
    return { id: ++uid, file, from: f, to: t || "", state: f ? "ready" : "err", p: 0, real: false, outs: [], msg: f ? "" : "Formato no reconocido" };
  });
  if (!fresh.length) return;
  if (stash.length && !items.length) { items = stash; stash = []; showStash(); }
  if (!items.length) lpage = 0;
  const first = items.length; items.push(...fresh); sel = first; lpage = 1e9;
  invert(false); body.classList.add("has");
  stage.progress(0, true); pair(); draw(); stage.burst(x, y);
}
const ROW = 44;
function draw() {
  const per = Math.max(1, Math.floor(list.clientHeight / ROW)), last = Math.max(0, Math.ceil(items.length / per) - 1);
  lpage = Math.min(lpage, last);
  list.replaceChildren(...items.slice(lpage * per, (lpage + 1) * per).map((it, i) => {
    const li = document.createElement("li"), mk = (c: string, t: string, label: string, fn: () => void) => { const b = document.createElement("button"); b.className = c; b.textContent = t; b.setAttribute("aria-label", label); b.onclick = fn; return b; };
    li.dataset.id = String(it.id); li.style.setProperty("--i", String(i));
    const name = mk("n", it.file.name, "Seleccionar " + it.file.name, () => { sel = items.indexOf(it); stage.progress(it.state === "done" ? 1 : 0); pair(); mark(); });
    const target = mk("t", it.from ? `${it.from} → ${it.to}` : "Elegir tipo", `Cambiar formato de ${it.file.name}`, () => { sel = items.indexOf(it); pair(); mark(); openPicker(it.from ? "to" : "from", target); });
    const s = document.createElement("span"); s.className = "s";
    const act = mk("act", "", "", () => { if (it.state === "done") download([it]); else if (it.state === "err" && it.from) { reset(it); start([it]); } });
    const see = mk("see", "Ver", "Ver el resultado de " + it.file.name, () => show(it.from, it.file, it.outs, see));
    const x = mk("x2", "Quitar", "Quitar " + it.file.name, () => { items = items.filter(o => o !== it); sel = Math.min(sel, Math.max(0, items.length - 1)); items.length ? (pair(), draw()) : clear(); });
    li.append(name, target, s, see, act, x); paint(li, it);
    return li;
  }));
  mark();
  const pg = $("#lpager"); pg.hidden = last === 0; pg.querySelector("span")!.textContent = `${lpage + 1}/${last + 1}`;
  const [p, n] = pg.querySelectorAll("button"); p!.disabled = lpage === 0; n!.disabled = lpage === last;
  p!.onclick = () => { lpage--; draw(); }; n!.onclick = () => { lpage++; draw(); };
  bar();
}
function paint(li: HTMLElement, it: Item) {
  li.classList.toggle("done", it.state === "done"); li.classList.toggle("err", it.state === "err");
  li.style.setProperty("--p", String(it.state === "done" ? 1 : 0));
  const total = it.outs.reduce((n, o) => n + o.bytes.length, 0);
  li.querySelector(".s")!.textContent = it.state === "err" ? it.msg : it.state === "done" ? `${size(it.file.size)} → ${size(total)}${it.outs.length > 1 ? `, ${it.outs.length} archivos` : ""}` : it.state === "run" ? (it.real ? `${Math.round(it.p * 100)} %` : "Convirtiendo") : size(it.file.size);
  const act = li.querySelector<HTMLButtonElement>(".act")!, retry = it.state === "err" && !!it.from;
  act.hidden = it.state !== "done" && !retry; act.textContent = retry ? "Reintentar" : "Descargar"; act.setAttribute("aria-label", `${act.textContent} ${it.file.name}`); act.disabled = busy && retry;
  const see = li.querySelector<HTMLButtonElement>(".see")!; see.hidden = it.state !== "done" || !it.outs.some(o => viewable(o.name)); see.disabled = busy;
  li.querySelector<HTMLButtonElement>(".x2")!.hidden = busy; li.querySelector<HTMLButtonElement>(".t")!.disabled = busy;
}
const refresh = (it: Item) => { const li = list.querySelector<HTMLElement>(`[data-id="${it.id}"]`); if (li) paint(li, it); };
const mark = () => list.querySelectorAll<HTMLElement>("li").forEach(li => li.classList.toggle("on", items[sel]?.id === +li.dataset.id!));
const reset = (it: Item) => Object.assign(it, { state: it.from ? "ready" : "err", p: 0, real: false, outs: [], msg: it.from ? "" : "Formato no reconocido" });
function bar() {
  const ready = items.filter(i => i.state === "ready").length, done = items.filter(i => i.state === "done").length;
  go.textContent = busy ? "Cancelar" : ready ? (ready === 1 ? "Convertir" : `Convertir ${ready} archivos`) : done > 1 ? "Descargar todo" : done ? "Descargar" : "Convertir";
  go.disabled = !busy && !ready && !done;
  $("#join").hidden = items.filter(joinable).length < 2;
  for (const id of ["#more", "#opts", "#clear", "#join"]) $<HTMLButtonElement>(id).disabled = busy;
}
function clear() {
  items = []; sel = 0; chosen = false; body.classList.remove("has"); panel.hidden = true; $("#opts").setAttribute("aria-expanded", "false");
  invert(false); stage.progress(0); pair();
}
// ---------- inicio ----------
// Volver al inicio no pierde nada: la lista se guarda y se ofrece recuperarla.
let stash: Item[] = [];
function showStash() { const n = stash.length, r = $("#resume"); r.hidden = !n; r.textContent = n === 1 ? "Volver a tu archivo" : `Volver a tus ${n} archivos`; }
function home() {
  if (busy) { stop = true; cancel(); toast("Conversión detenida. Tus archivos siguen guardados"); }
  if (items.length) { stash = items; clear(); showStash(); }
  chosen = false; stage.sweep();
}
function resume() {
  if (!stash.length) return;
  items = stash; stash = []; sel = 0; lpage = 0; showStash(); body.classList.add("has");
  stage.progress(items[0]!.state === "done" ? 1 : 0); pair(); draw(); stage.sweep();
}

// ---------- unir en un PDF ----------
const joinable = (i: Item) => !!i.from && (i.from === "pdf" || !!route(i.from, "pdf"));
async function join() {
  const todo = items.filter(joinable), skipped = items.length - todo.length;
  if (busy || todo.length < 2) return;
  busy = true; stop = false; panel.hidden = true; invert(false); pair(); draw(); swap.disabled = true;
  stage.set(`${todo.length}`, "PDF"); stage.progress(0, true); stage.hot = true; pct.hidden = false;
  const opts = { quality: +$<HTMLInputElement>("#q").value, max: +$<HTMLSelectElement>("#mx").value }, parts: Out[] = [];
  let ok = false;
  try {
    for (const it of todo) {
      const ready = it.state === "done" && it.to === "pdf" ? it.outs : it.from === "pdf" ? [{ name: it.file.name, bytes: new Uint8Array(await it.file.arrayBuffer()) }] : await convert(it.file, it.file.name, it.from, "pdf", opts, () => {});
      if (stop) break;
      parts.push(...ready); const p = parts.length / (todo.length + 1); stage.progress(p); pct.textContent = String(Math.round(p * 100));
    }
    if (!stop) {
      const r = await (await import("./merge")).merge(parts);
      if (!stop) { ok = true; save(r.bytes, "unido.pdf"); toast(`unido.pdf listo, ${r.pages} páginas${skipped ? `. ${skipped} sin incluir` : ""}`); }
    }
  } catch (e: any) { if (!stop) toast(String(e?.message ?? e)); }
  stage.hot = false; pct.textContent = ""; pct.hidden = true;
  if (ok) { stage.progress(1); finale(); await new Promise(r => setTimeout(r, 1500)); }
  busy = false; stage.progress(items[sel]?.state === "done" ? 1 : 0); pair(); if (items.length) draw();
}
/** Al terminar, los píxeles saltan y vuelven a formar la palabra. */
function finale() { const r = B.getBoundingClientRect(); stage.burst(r.left + r.width / 2, r.top + r.height / 2, 30); }

async function start(todo = items.filter(i => i.state === "ready")) {
  if (busy || !todo.length) return;
  busy = true; stop = false; panel.hidden = true; pct.hidden = false; invert(false);
  const opts = { quality: +$<HTMLInputElement>("#q").value, max: +$<HTMLSelectElement>("#mx").value };
  stage.hot = true;
  for (const it of todo) {
    if (stop) break;
    sel = items.indexOf(it); it.state = "run"; stage.progress(0, true); pair(); swap.disabled = true;
    const per = Math.max(1, Math.floor(list.clientHeight / ROW)); lpage = Math.floor(sel / per); draw();
    // Sin medida real, el avance se acerca a 0,9 y solo llega a 1 al terminar.
    const t0 = performance.now(), tick = () => { const p = it.real ? it.p : 0.9 * (1 - Math.exp(-(performance.now() - t0) / 5000)); stage.progress(p); pct.textContent = it.real ? String(Math.round(p * 100)) : ""; refresh(it); };
    const timer = setInterval(tick, 100);
    try {
      it.outs = await convert(it.file, it.file.name, it.from, it.to, opts, p => { it.real = true; it.p = Math.max(it.p, Math.min(1, p)); });
      it.state = "done"; stage.progress(1);
    } catch (e: any) {
      if (stop) reset(it); else { it.state = "err"; it.msg = String(e?.message ?? e); }
      stage.progress(0);
    }
    clearInterval(timer); refresh(it); pct.textContent = "";
    if (!stop) await new Promise(r => setTimeout(r, calm.matches ? 0 : it.state === "done" ? 650 : 150));
  }
  busy = false; stage.hot = false; pct.hidden = true; pair(); if (items.length) draw();
  const bad = items.filter(i => i.state === "err").length;
  if (!stop && !bad && items.every(i => i.state === "done")) { finale(); invert(true, B); }
  else if (bad) toast(bad === 1 ? "Un archivo no se pudo convertir" : `${bad} archivos no se pudieron convertir`);
}
function save(bytes: Uint8Array | Blob, name: string) {
  const url = URL.createObjectURL(bytes instanceof Blob ? bytes : new Blob([bytes as any])), a = document.createElement("a");
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function download(its: Item[]) {
  if (its.length === 1 && its[0]!.outs.length === 1) return save(its[0]!.outs[0]!.bytes, its[0]!.outs[0]!.name);
  const z: Record<string, Uint8Array> = {};
  for (const it of its) for (const o of it.outs) { let n = o.name, k = 2; while (z[n]) n = o.name.replace(/(\.[^.]*)?$/, ` (${k++})$1`); z[n] = o.bytes; }
  save(zipSync(z, { level: 0 }), its.length === 1 ? its[0]!.file.name.replace(/\.[^.]+$/, "") + ".zip" : "convertidos.zip");
}

// ---------- selector de formato ----------
const picker = $<HTMLDialogElement>("#picker"), ps = $<HTMLInputElement>("#ps"), grid = $("#grid"), tabs = $("#tabs");
let mode: "from" | "to" = "to", cat: Group | "" = "", page = 0, pool: string[] = [], dir = 1;
function openPicker(m: "from" | "to", el: Element, g: Group | "" = "") {
  if (busy) return;
  mode = m; cat = g; page = 0; dir = 1; ps.value = "";
  const src = items[sel]?.from || from;
  pool = m === "from" ? inputs() : targets(src);
  $("#ptitle").textContent = m === "from" ? "Convertir desde" : `${src.toUpperCase()} a`;
  const r = el.getBoundingClientRect();
  picker.style.setProperty("--ox", r.left + r.width / 2 + "px"); picker.style.setProperty("--oy", r.top + r.height / 2 + "px");
  picker.showModal();
  if (matchMedia("(pointer:fine)").matches) ps.focus(); else $("#px").focus();
  tiles();
}
function closePicker() { if (picker.open) picker.close(); }
function choose(id: string) {
  const it = items[sel];
  if (it) {
    if (mode === "from") { it.from = id; if (!route(id, it.to)) it.to = suggest(id); reset(it); }
    // el destino se aplica a todos los archivos del mismo tipo
    else for (const o of items) if (o === it || (o.from === it.from && o.state === "ready")) { o.to = id; reset(o); }
    invert(false); draw();
  } else { chosen = true; if (mode === "from") { from = id; if (!route(from, to)) to = suggest(from); } else to = id; }
  stage.progress(0); pair(); closePicker();
}
function tiles() {
  const present = GROUPS.filter(g => pool.some(id => FORMATS.get(id)!.group === g.id));
  if (cat && !present.some(g => g.id === cat)) cat = "";
  tabs.replaceChildren(...(present.length > 1 ? [{ id: "" as const, name: "Todos" }, ...present] : []).map(g => { const b = document.createElement("button"); b.textContent = g.name; b.setAttribute("aria-pressed", String(cat === g.id)); b.onclick = () => { cat = g.id; page = 0; dir = 1; tiles(); }; return b; }));
  const small = innerWidth <= 760, c = Math.max(2, Math.floor(grid.clientWidth / (small ? 104 : 158))), r = Math.max(2, Math.floor(grid.clientHeight / (small ? 56 : 74)));
  const found = search(cat ? pool.filter(id => FORMATS.get(id)!.group === cat) : pool, ps.value), last = Math.max(0, Math.ceil(found.length / (c * r)) - 1);
  page = Math.max(0, Math.min(page, last));
  grid.style.setProperty("--c", String(c)); grid.style.setProperty("--r", String(r)); grid.style.setProperty("--dir", String(dir));
  const cur = mode === "from" ? items[sel]?.from ?? from : items[sel]?.to ?? to;
  grid.replaceChildren(...found.slice(page * c * r, (page + 1) * c * r).map((id, i) => {
    const b = document.createElement("button"); b.className = "tile"; b.style.setProperty("--d", String((i % c) * 14 + Math.floor(i / c) * 26));
    const n = document.createElement("b"), s = document.createElement("span"); n.textContent = id; s.textContent = FORMATS.get(id)!.name;
    if (id === cur) b.setAttribute("aria-current", "true");
    b.append(n, s); b.onclick = () => choose(id); return b;
  }));
  if (!found.length) { const p = document.createElement("p"); p.className = "none"; p.textContent = `Ningún formato coincide con «${ps.value}».`; grid.append(p); }
  const pg = $("#ppager"); pg.style.visibility = last ? "visible" : "hidden"; pg.querySelector("span")!.textContent = `${page + 1}/${last + 1}`;
  const [p, n] = pg.querySelectorAll("button"); p!.disabled = page === 0; n!.disabled = page === last;
}
const turn = (d: number) => { const o = page; dir = d; page += d; tiles(); return o !== page; };
const [pp, pn] = $("#ppager").querySelectorAll("button"); pp!.onclick = () => turn(-1); pn!.onclick = () => turn(1);
let wheelAt = 0, touchX = 0;
picker.addEventListener("wheel", e => { if (performance.now() - wheelAt < 320 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 8) return; wheelAt = performance.now(); turn(e.deltaY + e.deltaX > 0 ? 1 : -1); }, { passive: true });
picker.addEventListener("touchstart", e => { touchX = e.touches[0]!.clientX; }, { passive: true });
picker.addEventListener("touchend", e => { const d = e.changedTouches[0]!.clientX - touchX; if (Math.abs(d) > 50) turn(d < 0 ? 1 : -1); }, { passive: true });
picker.addEventListener("keydown", e => { if (e.key === "PageDown") turn(1); else if (e.key === "PageUp") turn(-1); });
ps.oninput = () => { page = 0; dir = 1; tiles(); };
ps.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); if (ps.value.trim()) grid.querySelector<HTMLButtonElement>(".tile")?.click(); } };
$("#px").onclick = closePicker;

// ---------- eventos ----------
A.onclick = () => openPicker("from", A); B.onclick = () => openPicker("to", B);
swap.onclick = () => { chosen = true; [from, to] = [to, from]; stage.progress(0, true); pair(); };
$("#home").onclick = home; $("#home2").onclick = home; $("#resume").onclick = resume; $("#join").onclick = join;
window.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector("dialog[open]") || (e.target as Element).closest("input,select")) return;
  const has = !!items.length, k = e.key.toLowerCase();
  if (k === "escape") { if (!panel.hidden) $("#opts").click(); else if (has) home(); }
  else if (k === "enter") { if (e.target === body) (has ? go : $("#pick")).click(); }
  else if (k === "o") { if (!busy) pickFiles(); }
  else if (k === "s") swap.click();
  else if (k === "/") { e.preventDefault(); openPicker("to", B); }
});
const pickFiles = () => fileIn.click();
$("#pick").onclick = pickFiles; $("#more").onclick = pickFiles; $("#clear").onclick = clear;
fileIn.onchange = () => { add(fileIn.files ?? []); fileIn.value = ""; };
go.onclick = () => { if (busy) { stop = true; cancel(); } else if (items.some(i => i.state === "ready")) start(); else download(items.filter(i => i.state === "done")); };
$("#opts").onclick = () => { panel.hidden = !panel.hidden; $("#opts").setAttribute("aria-expanded", String(!panel.hidden)); };
panel.onsubmit = e => e.preventDefault();
const q = $<HTMLInputElement>("#q"), mx = $<HTMLSelectElement>("#mx");
q.value = store.get("q", "85"); mx.value = store.get("mx", "0"); if (!mx.value) mx.value = "0";
const redo = () => { $("#qv").textContent = q.value; store.set("q", q.value); store.set("mx", mx.value); if (items.some(i => i.state === "done")) { items.forEach(i => { if (i.state === "done") reset(i); }); stage.progress(0); invert(false); draw(); } };
$("#qv").textContent = q.value; q.oninput = redo; mx.onchange = redo;

/** Archivos convertibles de una carpeta y sus subcarpetas. */
async function walk(d: FileSystemDirectoryEntry): Promise<File[]> {
  const rd = d.createReader(), out: File[] = [];
  for (;;) {
    const some = await new Promise<FileSystemEntry[]>(r => rd.readEntries(r, () => r([])));
    if (!some.length) return out;
    for (const s of some) {
      if (s.isDirectory) out.push(...await walk(s as FileSystemDirectoryEntry));
      else if (detect(s.name)) { const f = await new Promise<File | null>(r => (s as FileSystemFileEntry).file(r, () => r(null))); if (f) out.push(f); }
    }
  }
}
let dragging = false;
const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
const over = (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); if (busy) return; dragging = true; body.classList.add("drag"); stage.drag(true, e.clientX, e.clientY); };
const leave = () => { if (!dragging) return; dragging = false; body.classList.remove("drag"); stage.drag(false); };
window.addEventListener("dragenter", over); window.addEventListener("dragover", over);
// relatedTarget nulo = el cursor salió de la ventana; si el navegador no avisa, el primer movimiento normal lo limpia
window.addEventListener("dragleave", e => { if (!e.relatedTarget) leave(); });
window.addEventListener("pointermove", leave); window.addEventListener("blur", leave);
window.addEventListener("drop", async e => {
  if (!hasFiles(e)) return;
  e.preventDefault(); leave();
  if (busy) return toast("Espera a que termine la conversión actual");
  if (picker.open) picker.close();
  // hay que leer la lista antes de esperar nada: el navegador la vacía al terminar el evento
  const got = [...e.dataTransfer!.items].filter(i => i.kind === "file").map(i => ({ dir: i.webkitGetAsEntry?.(), file: i.getAsFile() }));
  const files = (await Promise.all(got.map(async g => g.dir?.isDirectory ? walk(g.dir as FileSystemDirectoryEntry) : g.file ? [g.file] : []))).flat();
  if (busy) return toast("Espera a que termine la conversión actual");
  files.length ? add(files, e.clientX, e.clientY) : toast("La carpeta no tiene archivos que se puedan convertir");
});
window.addEventListener("paste", e => { const f = [...(e.clipboardData?.files ?? [])]; if (f.length && !busy) add(f); });
window.addEventListener("beforeunload", e => { if (busy) e.preventDefault(); });
let rz: Timer; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (items.length) draw(); if (picker.open) tiles(); }, 120); });

// ---------- arranque ----------
$("#cats").append(...GROUPS.map((g, i) => {
  const li = document.createElement("li"), b = document.createElement("button"), n = document.createElement("span"), k = document.createElement("span");
  li.style.setProperty("--i", String(i)); n.textContent = g.name; k.textContent = String(inputs().filter(id => FORMATS.get(id)!.group === g.id).length);
  b.setAttribute("aria-label", `${g.name}: ${k.textContent} formatos`); b.append(n, k); b.onclick = () => openPicker("from", b, g.id); li.append(b); return li;
}));
const cnt = $("#count"), t0 = performance.now(), fmt = (n: number) => n.toLocaleString("es", { useGrouping: "always" } as any);
(function up(now: number) { const k = calm.matches ? 1 : Math.min(1, Math.max(0, now - t0) / 1800); cnt.textContent = fmt(Math.round(COUNT * (1 - (1 - k) ** 4))); if (k < 1) requestAnimationFrame(up); })(t0);
await Promise.all(['750 100px Tektur', '900 20px Archivo'].map(f => document.fonts.load(f))).catch(() => {});
stage = new Stage($<HTMLCanvasElement>("#stage"), [A.querySelector(".area")!, B.querySelector(".area")!]);
pair(); idle();
// Apertura: la pantalla roja se pliega hasta convertirse en la línea del primer formato, y de esa línea suben las letras.
if (calm.matches || document.hidden) stage.rise();
else {
  const f = $("#flood"), c = A.querySelector(".cap")!.getBoundingClientRect(), y = c.bottom, side = `${c.left}px`, slit = `${y - 2}px`, under = `${innerHeight - y}px`;
  f.hidden = false; body.classList.add("intro");
  const an = f.animate([
    { clipPath: "inset(0)", easing: "cubic-bezier(.76,0,.18,1)" },
    { clipPath: `inset(${slit} 0 ${under} 0)`, offset: 0.72, easing: "cubic-bezier(.16,1,.3,1)" },
    { clipPath: `inset(${slit} ${side} ${under} ${side})` },
  ], { duration: 1050, fill: "forwards" });
  setTimeout(() => { an.cancel(); if (!wave) f.hidden = true; body.classList.remove("intro"); stage.rise(y); }, 1050);
}
