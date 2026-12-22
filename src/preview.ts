// Vista previa a pantalla completa: resultado solo, o antes y después con un corte que se arrastra.
import { convert, type Out } from "./convert";
import { FORMATS, route } from "./formats";
import { dec } from "./engines/util";

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const IMG = new Set("png jpg jpeg jpe jfif gif apng webp avif bmp ico svg".split(" "));
const VID = new Set("mp4 webm m4v".split(" ")), AUD = new Set("mp3 wav ogg oga opus flac m4a aac".split(" "));
const TXT = new Set("txt md csv tsv json html htm xml yaml yml toml ini env tex rst srt vtt ass ssa sbv lrc ttml sub log sql obj ply stl".split(" "));
const ext = (n: string) => n.split(".").pop()!.toLowerCase();
const image = (id: string) => IMG.has(id) || id === "pdf" || (FORMATS.get(id)?.group === "imagen" && !!route(id, "png"));
export const viewable = (name: string) => { const e = ext(name); return image(e) || VID.has(e) || AUD.has(e) || TXT.has(e); };

const view = $<HTMLDialogElement>("#view"), box = $("#vbox"), cut = $<HTMLInputElement>("#cut");
let turn = 0, urls: string[] = [];
const free = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };
const link = (b: Blob) => { const u = URL.createObjectURL(b); urls.push(u); return u; };

/** Convierte cualquier imagen o la primera página de un PDF en algo que el navegador pinta. */
async function picture(data: Blob, id: string): Promise<Blob> {
  if (IMG.has(id)) return id === "svg" ? new Blob([data], { type: "image/svg+xml" }) : data;
  if (id === "pdf") {
    const pdf = await import("./engines/pdf"), doc = await pdf.open(new Uint8Array(await data.arrayBuffer()));
    return new Blob([(await pdf.pages(doc, 1600, () => {}, 1))[0]! as any]);
  }
  const out = await convert(data, "vista." + id, id, "png", { quality: 90, max: 1600 }, () => {});
  return new Blob([out[0]!.bytes as any]);
}
async function img(b: Blob, alt: string) { const i = new Image(); i.src = link(b); i.alt = alt; await i.decode(); return i; }

export function show(from: string, file: File, outs: Out[], el: Element, i = 0) {
  const r = el.getBoundingClientRect();
  view.style.setProperty("--ox", r.left + r.width / 2 + "px"); view.style.setProperty("--oy", r.top + r.height / 2 + "px");
  const go = async () => {
    const mine = ++turn, out = outs[i]!, id = ext(out.name), blob = new Blob([out.bytes as any]);
    const pg = $("#vpager"), [p, n] = pg.querySelectorAll("button");
    free(); $("#vtitle").textContent = out.name; cut.hidden = true; box.className = ""; box.textContent = "Preparando la vista previa";
    pg.hidden = outs.length < 2; pg.querySelector("span")!.textContent = `${i + 1}/${outs.length}`;
    p!.disabled = i === 0; n!.disabled = i === outs.length - 1; p!.onclick = () => { i--; go(); }; n!.onclick = () => { i++; go(); };
    try {
      let nodes: HTMLElement[];
      if (image(id)) {
        const after = await img(await picture(blob, id), "Resultado");
        // el original solo se compara si también es una imagen y el resultado es uno
        const before = outs.length === 1 && image(from) ? await picture(file, from).then(b => img(b, "Original")).catch(() => null) : null;
        nodes = before ? [before, after] : [after];
      } else if (VID.has(id) || AUD.has(id)) {
        const m = document.createElement(VID.has(id) ? "video" : "audio"); m.controls = true; m.src = link(blob); nodes = [m];
      } else { const t = document.createElement("pre"); t.textContent = dec(out.bytes.slice(0, 6000)); nodes = [t]; }
      if (mine !== turn) return;
      box.replaceChildren(...nodes);
      if (nodes.length === 2) { box.className = "duo"; cut.hidden = false; cut.value = "50"; box.style.setProperty("--cut", "50%"); }
    } catch (e: any) { if (mine === turn) box.textContent = "No se pudo mostrar: " + (e?.message ?? e); }
  };
  view.showModal(); void go();
}
cut.oninput = () => box.style.setProperty("--cut", cut.value + "%");
$("#vx").onclick = () => view.close();
view.addEventListener("close", () => { turn++; box.replaceChildren(); free(); });
