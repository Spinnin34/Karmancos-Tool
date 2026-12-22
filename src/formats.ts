// Registro de formatos y de rutas. El contador de la web sale de aquí: solo cuenta pares con motor.
export type Group = "imagen" | "documento" | "hoja" | "datos" | "video" | "audio" | "fuente" | "comprimido" | "3d" | "subtitulo";
export type Engine = "image" | "image-doc" | "pdf-image" | "pdf-doc" | "pdf-pptx" | "pdf-sheet" | "svg" | "doc" | "doc-image" | "sheet" | "data" | "media" | "font" | "archive" | "model" | "subs";
export interface Format { id: string; group: Group; name: string }

export const GROUPS: { id: Group; name: string; one: string }[] = [
  { id: "imagen", name: "Imagen", one: "Imagen" },
  { id: "documento", name: "Documento", one: "Documento" },
  { id: "hoja", name: "Hoja de cálculo", one: "Hoja de cálculo" },
  { id: "video", name: "Vídeo", one: "Vídeo" },
  { id: "audio", name: "Audio", one: "Audio" },
  { id: "datos", name: "Datos", one: "Datos" },
  { id: "comprimido", name: "Comprimido", one: "Comprimido" },
  { id: "3d", name: "3D", one: "Modelo 3D" },
  { id: "fuente", name: "Fuente", one: "Fuente" },
  { id: "subtitulo", name: "Subtítulo", one: "Subtítulo" },
];

const w = (s: string) => s.trim().split(/\s+/);

// ---------- imágenes ----------
const IMG_OUT = w(`png jpg webp avif gif pdf svg ico tiff bmp jxl psd tga eps heicx jpeg jfif jpe tif apng jp2 j2k j2c jpc jpm exr hdr dds dpx cin
  psb ptif pcx dcx pict pct ps epsf epsi pbm pgm ppm pnm pam pfm phm pgx cur icb vda vst xbm xpm xv viff sgi sun ras rgf palm qoi wbmp wpg
  vicar vips mtv otb hrz fl32 ff fits fts aai art avs cal cals ipl picon miff mng jng jps sixel uil pjpeg`).filter(x => x !== "heicx");
const RAW = w("cr2 cr3 crw nef nrw arw srf sr2 dng raf orf rw2 rwl pef dcr k25 kdc mrw mef mos erf 3fr fff iiq srw x3f mdc");
const IMG_IN = w(`png jpg webp avif gif svg svgz heic heif ico tiff bmp jxl psd tga jpeg jfif jpe tif apng jp2 j2k j2c jpc jpm exr hdr dds dpx cin
  psb ptif pcx dcx pict pct pbm pgm ppm pnm pam pfm phm pgx cur icb vda vst xbm xpm xv viff sgi sun ras palm qoi wbmp wpg vicar vips
  mtv otb hrz fl32 ff fits fts aai art avs cal cals miff mng jng jps mat pjpeg xcf dcm pcd pes sfw jnx rla rle sct tim mpo aseprite ase`).concat(RAW);
export const ANIMATED = new Set(["gif", "webp", "apng", "mng"]);
export const MULTI = new Set(["gif", "webp", "tiff", "tif", "pdf", "psd", "psb", "mng", "miff", "ico", "ps"]);
const IMG_DOC = w("docx pptx odt html epub rtf");

// ---------- documentos: extensión -> formato de pandoc ----------
export const DOC_IN: Record<string, string> = {
  docx: "docx", doc: "doc", docm: "docx", dotx: "docx", dotm: "docx", odt: "odt", fodt: "fodt", rtf: "rtf", txt: "txt", log: "txt", html: "html", htm: "html", xhtml: "html",
  md: "markdown", markdown: "markdown", epub: "epub", fb2: "fb2", pptx: "pptx", tex: "latex", latex: "latex", rst: "rst", org: "org",
  typ: "typst", ipynb: "ipynb", adoc: "asciidoc", dbk: "docbook", jats: "jats", wiki: "mediawiki", textile: "textile", opml: "opml",
  man: "man", creole: "creole", dj: "djot", t2t: "t2t", muse: "muse", jira: "jira", pod: "pod",
};
export const DOC_OUT: Record<string, string> = {
  docx: "docx", pdf: "pdf", odt: "odt", rtf: "rtf", txt: "plain", html: "html", md: "gfm", epub: "epub", pptx: "pptx", fb2: "fb2",
  tex: "latex", fodt: "fodt", htm: "html", xhtml: "html", markdown: "markdown", rst: "rst", org: "org", typ: "typst", ipynb: "ipynb", adoc: "asciidoc",
  dbk: "docbook", jats: "jats", wiki: "mediawiki", textile: "textile", opml: "opml", man: "man", dj: "djot", t2t: "t2t", muse: "muse",
  jira: "jira", icml: "icml", texi: "texinfo", tei: "tei", ms: "ms", bbcode: "bbcode",
};
const DOC_IMG = w("png jpg webp avif tiff bmp gif jxl jpeg tif jp2 psd tga svg");

// ---------- hojas y datos ----------
export const SHEET_IN = w("xlsx xls csv ods tsv xlsm xlsb fods numbers dbf dif slk prn xltx xltm xlt et wk1 wk3 wks");
export const SHEET_OUT = w("xlsx xls csv ods tsv xlsm xlsb fods dbf dif slk prn eth xltx");
export const DATA = w("json yaml yml toml xml ndjson jsonl ini plist properties env");
const DATA_OUT = w("json yaml yml toml xml ndjson jsonl ini plist properties env sql");
const SHEET_DOC = w("pdf docx html md odt rtf txt epub tex");

// ---------- vídeo y audio ----------
const VID_OUT = w("mp4 mkv webm mov avi wmv flv m4v mpg mpeg ts m2ts mts 3gp 3g2 ogv vob asf f4v mxf nut m2v ivf y4m mjpeg h264 rm wtv divx ismv swf dv");
const VID_IN = w(`mp4 mkv webm mov avi wmv flv m4v mpg mpeg ts m2ts mts 3gp 3g2 ogv vob asf f4v mxf nut m2v m1v ivf y4m mjpeg mjpg h264 264 h265 hevc
  rm rmvb wtv divx xvid ismv swf dv mpv qt mod tod trp amv roq nsv ogm bik smk obu`);
const AUD_OUT = w("mp3 wav m4a ogg flac aac opus wma aiff aif m4b m4r ac3 eac3 mp2 oga mka weba caf au snd wv tta dts w64 voc adx sox g722 ast rso spdif thd mlp sbc aptx".replace("spdif ", ""));
const AUD_IN = w(`mp3 wav m4a ogg flac aac opus wma aiff aif aifc m4b m4r ac3 eac3 mp2 mp1 oga mka weba caf au snd wv tta dts w64 voc adx sox g722 ast
  rso thd mlp sbc aptx amr awb ape mpc tak shn spx ra gsm dsf dff qcp qoa bonk`);
const VID_IMG = w("gif webp apng png jpg");
const AUD_VID = w("mp4 mkv webm mov avi");

// ---------- resto ----------
export const ARC_OUT = w("zip 7z tar tgz tbz2 txz wim");
const ARC_IN = w("zip 7z rar tar tgz gz tbz2 bz2 txz xz zst tzst lzma z wim iso cab arj lzh lha cpio rpm deb dmg xar pkg squashfs vhd vhdx vmdk vdi qcow2 jar apk ipa cbz cbr cb7 xpi appx msi chm");
const FONT_IN = w("ttf otf woff woff2 eot"), FONT_OUT = w("ttf woff woff2 eot svg");
const M3_IN = w("stl obj gltf glb ply 3mf fbx dae 3ds amf wrl usdz vtk pcd xyz lwo vox kmz"), M3_OUT = w("stl obj glb gltf ply usdz");
export const SUB = w("srt vtt ass ssa sbv lrc ttml sub"), SUB_OUT = [...SUB, "txt", "csv", "json"];

const NAMES: Record<string, string> = {
  pdf: "Documento PDF", docx: "Word", doc: "Word 97-2003", docm: "Word con macros", dotx: "Plantilla de Word", odt: "OpenDocument", rtf: "Texto enriquecido", txt: "Texto plano", html: "Página web", md: "Markdown", epub: "Libro electrónico", pptx: "PowerPoint", fb2: "FictionBook", tex: "LaTeX", typ: "Typst", ipynb: "Jupyter", rst: "reStructuredText", org: "Org mode", adoc: "AsciiDoc", dbk: "DocBook", wiki: "MediaWiki", icml: "InDesign", opml: "Esquema OPML", man: "Página man",
  xlsx: "Excel", xls: "Excel 97-2003", xlsm: "Excel con macros", xlsb: "Excel binario", csv: "Separado por comas", tsv: "Separado por tabuladores", ods: "OpenDocument", numbers: "Apple Numbers", dbf: "dBase", slk: "SYLK", sql: "Sentencias SQL",
  png: "Sin pérdida", jpg: "Foto", jpeg: "Foto", webp: "Web moderna", avif: "Web de alta compresión", gif: "Animación", svg: "Vectorial", heic: "Foto de iPhone", heif: "Alta eficiencia", ico: "Icono de Windows", tiff: "Imprenta", bmp: "Mapa de bits", jxl: "JPEG XL", psd: "Photoshop", psb: "Photoshop grande", tga: "Targa", eps: "PostScript encapsulado", ps: "PostScript", apng: "PNG animado", jp2: "JPEG 2000", exr: "OpenEXR", hdr: "Radiance HDR", dds: "Textura DirectX", xcf: "GIMP", dcm: "Imagen médica", ai: "Illustrator", fits: "Astronomía", qoi: "Quite OK Image", cur: "Cursor", pes: "Bordado", aseprite: "Aseprite",
  cr2: "Canon RAW", cr3: "Canon RAW", crw: "Canon RAW", nef: "Nikon RAW", nrw: "Nikon RAW", arw: "Sony RAW", srf: "Sony RAW", sr2: "Sony RAW", dng: "Adobe RAW", raf: "Fujifilm RAW", orf: "Olympus RAW", rw2: "Panasonic RAW", rwl: "Leica RAW", pef: "Pentax RAW", dcr: "Kodak RAW", k25: "Kodak RAW", kdc: "Kodak RAW", mrw: "Minolta RAW", mef: "Mamiya RAW", mos: "Leaf RAW", erf: "Epson RAW", "3fr": "Hasselblad RAW", fff: "Hasselblad RAW", iiq: "Phase One RAW", srw: "Samsung RAW", x3f: "Sigma RAW",
  mp4: "Vídeo universal", mkv: "Matroska", webm: "Vídeo web", mov: "QuickTime", avi: "AVI", wmv: "Windows Media", flv: "Flash", ts: "MPEG-TS", "3gp": "Móvil", mxf: "Broadcast", vob: "DVD",
  mp3: "Audio universal", wav: "Sin comprimir", m4a: "Audio AAC", ogg: "Vorbis", flac: "Sin pérdida", aac: "AAC", opus: "Opus", wma: "Windows Media", aiff: "Audio de Apple", m4b: "Audiolibro", m4r: "Tono de iPhone", ac3: "Dolby Digital", amr: "Nota de voz", ape: "Monkey's Audio",
  json: "JSON", yaml: "YAML", toml: "TOML", xml: "XML", ndjson: "JSON por líneas", plist: "Propiedades de Apple", ini: "Configuración",
  zip: "ZIP", "7z": "7-Zip", rar: "RAR", tar: "TAR", tgz: "tar.gz", tbz2: "tar.bz2", txz: "tar.xz", iso: "Imagen de disco", dmg: "Disco de Mac", deb: "Paquete Debian", rpm: "Paquete Red Hat", apk: "App de Android", jar: "Java", cbz: "Cómic", cbr: "Cómic",
  ttf: "TrueType", otf: "OpenType", woff: "Fuente web", woff2: "Fuente web moderna", eot: "Fuente de IE",
  stl: "Impresión 3D", obj: "Wavefront", glb: "glTF binario", gltf: "glTF", ply: "Nube de puntos", "3mf": "Impresión 3D", fbx: "Autodesk FBX", dae: "Collada", usdz: "AR de Apple", wrl: "VRML", "3ds": "3D Studio",
  srt: "SubRip", vtt: "WebVTT", ass: "Advanced SSA", ssa: "SubStation", sbv: "YouTube", lrc: "Letra de canción", ttml: "TTML", sub: "MicroDVD",
};

export const FORMATS = new Map<string, Format>();
const reg = (ids: string[], group: Group) => ids.forEach(id => {
  if (!FORMATS.has(id)) FORMATS.set(id, { id, group, name: NAMES[id] ?? GROUPS.find(g => g.id === group)!.one });
});
reg(["pdf", ...Object.keys(DOC_OUT), ...Object.keys(DOC_IN)], "documento");
reg([...IMG_IN, ...IMG_OUT, "ai"], "imagen");
reg([...SHEET_IN, ...SHEET_OUT], "hoja");
reg([...DATA, ...DATA_OUT], "datos");
reg([...VID_IN, ...VID_OUT], "video");
reg([...AUD_IN, ...AUD_OUT], "audio");
reg([...ARC_IN, ...ARC_OUT], "comprimido");
reg([...M3_IN, ...M3_OUT], "3d");
reg([...FONT_IN, ...FONT_OUT], "fuente");
reg([...SUB, ...SUB_OUT], "subtitulo");

// ---------- rutas; el orden de salida es también el orden de sugerencia ----------
const RULES: [string[], string[], Engine][] = [
  [["pdf", "ai"], ["docx"], "pdf-doc"],
  [["pdf", "ai"], ["pptx"], "pdf-pptx"],
  [["pdf", "ai"], IMG_OUT.filter(x => x !== "apng" && x !== "pdf"), "pdf-image"],
  [["pdf"], ["xlsx", "csv", "ods", "xls", "tsv"], "pdf-sheet"],
  [["pdf"], Object.keys(DOC_OUT), "pdf-doc"],
  [["svg", "svgz"], [...IMG_OUT.filter(x => x !== "apng"), ...IMG_DOC], "svg"],
  [["gif", "webp", "apng"], ["apng", ...VID_OUT.filter(x => x !== "dv" && x !== "rm")], "media"],
  [["apng"], ["gif", "webp"], "media"],
  [IMG_IN, IMG_OUT.filter(x => x !== "apng"), "image"],
  [IMG_IN, IMG_DOC, "image-doc"],
  [Object.keys(DOC_IN), Object.keys(DOC_OUT), "doc"],
  [Object.keys(DOC_IN), DOC_IMG, "doc-image"],
  [SHEET_IN, [...SHEET_OUT, ...DATA_OUT, ...SHEET_DOC], "sheet"],
  [DATA, [...DATA_OUT, "csv", "xlsx", "tsv", "ods", "xls", "html", "md"], "data"],
  [VID_IN, [...VID_OUT, ...VID_IMG, ...AUD_OUT], "media"],
  [AUD_IN, [...AUD_OUT, ...AUD_VID], "media"],
  [ARC_IN, ARC_OUT, "archive"],
  [FONT_IN, FONT_OUT, "font"],
  [M3_IN, M3_OUT, "model"],
  [SUB, SUB_OUT, "subs"],
];
const TABLE = new Map<string, Map<string, Engine>>();
for (const [ins, outs, engine] of RULES) for (const a of ins) {
  const row = TABLE.get(a) ?? TABLE.set(a, new Map()).get(a)!;
  for (const b of outs) if (a !== b && !row.has(b)) row.set(b, engine);
}

export const route = (a: string, b: string) => TABLE.get(a)?.get(b);
const POPULAR = w("pdf docx jpg png xlsx pptx mp4 mp3 txt html epub csv webp gif md odt rtf heic svg wav mov m4a mkv webm avi zip rar 7z json xls doc tiff psd avif ico flac ogg xml yaml ttf woff2 stl obj glb srt");
const RANK = new Map(POPULAR.map((id, i) => [id, i]));
const byUse = (ids: string[]) => ids.sort((a, b) => (RANK.get(a) ?? 99) - (RANK.get(b) ?? 99));
export const targets = (a: string) => byUse([...(TABLE.get(a)?.keys() ?? [])]);
export const inputs = () => byUse([...TABLE.keys()]);
export const COUNT = [...TABLE.values()].reduce((n, r) => n + r.size, 0);
const PREFER: Record<string, string> = { imagen: "jpg", documento: "pdf", hoja: "pdf", video: "mp4", audio: "mp3", comprimido: "zip", datos: "json", "3d": "stl", fuente: "woff2", subtitulo: "srt" };
export function suggest(a: string): string {
  const p = PREFER[FORMATS.get(a)?.group ?? ""];
  // si ya está en el formato preferido, lo más pedido para ese caso
  const own: Record<string, string> = { jpg: "png", jpeg: "png", pdf: "docx", mp4: "mp3", mp3: "wav", zip: "7z", stl: "obj", json: "csv", woff2: "ttf", srt: "vtt" };
  if (own[a]) return own[a];
  return p && route(a, p) ? p : targets(a)[0] ?? "";
}
const ALIAS: Record<string, string> = { "tar.gz": "tgz", "tar.bz2": "tbz2", "tar.xz": "txz", "tar.zst": "tzst", mpga: "mp3", mid: "", aifc: "aifc", dib: "bmp", vrml: "wrl", asciidoc: "adoc", text: "txt", tbz: "tbz2" };
export function detect(name: string): string {
  const n = name.toLowerCase();
  const two = n.match(/\.(tar\.\w+)$/)?.[1];
  if (two && ALIAS[two]) return ALIAS[two]!;
  const e = n.split(".").pop() ?? "";
  const id = ALIAS[e] ?? e;
  return TABLE.has(id) ? id : "";
}
/** Búsqueda tolerante: extensión, nombre, grupo y apodos habituales. */
const EXTRA: Record<string, string> = { docx: "world word", doc: "world word", xlsx: "exel excel", pptx: "power point presentacion", jpg: "foto imagen", mp3: "musica cancion", heic: "iphone apple" };
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f.]/g, "");
export function search(ids: string[], q: string): string[] {
  const t = norm(q.trim());
  if (!t) return ids;
  const score = (id: string) => {
    const f = FORMATS.get(id)!;
    if (id === t) return 0;
    if (id.startsWith(t)) return 1;
    if (norm(f.name + " " + (EXTRA[id] ?? "")).split(" ").some(x => x.startsWith(t))) return 2;
    if (id.includes(t) || norm(f.group).startsWith(t)) return 3;
    return 9;
  };
  return ids.map(id => [score(id), id] as const).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
