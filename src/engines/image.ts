import { initializeImageMagick, MagickImageCollection, MagickReadSettings, MagickGeometry, MagickColors, MagickFormat, Percentage } from "@imagemagick/magick-wasm";
import { ANIMATED, MULTI } from "../formats";
import { b64, load } from "./util";
import type { Job, Out } from "./worker";

let ready: Promise<void> | undefined;
// Extensión -> nombre de formato en ImageMagick cuando no coinciden.
const MAP: Record<string, string> = { jfif: "JPEG", tif: "TIFF", fits: "FITS", ase: "ASEPRITE", sixel: "SIXEL", mpo: "JPEG", heif: "HEIC", ff: "FARBFELD", "3fr": "3FR", cal: "CAL", eps: "EPS", ps: "PS" };
// Firmas inequívocas: el contenido manda si la extensión miente (p. ej. un .jpg que es WebP).
function sniff(b: Uint8Array): string {
  const s = String.fromCharCode(...b.subarray(0, 16));
  if (s.startsWith("\x89PNG")) return "PNG";
  if (s.startsWith("\xff\xd8\xff")) return "JPEG";
  if (s.startsWith("GIF8")) return "GIF";
  if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") return "WEBP";
  if (/^ftyp(heic|heix|mif1|msf1)/.test(s.slice(4))) return "HEIC";
  if (/^ftypavi[fs]/.test(s.slice(4))) return "AVIF";
  return "";
}
const NOALPHA = new Set("jpg jpeg jpe jfif pjpeg jps bmp pdf ps eps epsf epsi ppm pgm pbm pnm wbmp otb pcx cal cals hdr".split(" "));
const ICON = new Set(["ico", "cur"]);

export async function run(j: Job): Promise<Out[]> {
  await (ready ??= load("magick.wasm").then(b => initializeImageMagick(new Uint8Array(b))));
  const real = sniff(j.bytes);
  const from = ["jpg", "jpeg", "png", "gif", "webp", "avif", "heic", "heif", "jfif", "jpe"].includes(j.from) && real ? real : MAP[j.from] ?? j.from.toUpperCase();
  const to = j.engine === "image" ? j.to : "png";
  const set = MagickImageCollection.create();
  try {
    try { set.read(j.bytes, new MagickReadSettings({ format: from as MagickFormat })); }
    catch (e) { console.warn(e); throw new Error(`Está dañada o no es ${j.from.toUpperCase()}`); }
    if (!set.length) throw new Error("La imagen no contiene datos");
    const anim = set.length > 1 && ["GIF", "WEBP", "MNG"].includes(from);
    if (anim) set.coalesce();
    // PSD: la capa 0 es la composición final. Iconos: nos quedamos con el tamaño mayor.
    let keep = [...set];
    if (["PSD", "PSB", "XCF"].includes(from)) keep = [set[0]!];
    if (["ICO", "CUR"].includes(from)) keep = [keep.reduce((a, b) => (b.width > a.width ? b : a))];
    const whole = MULTI.has(to) && !ICON.has(to) && (!anim || ANIMATED.has(to) || to === "pdf" || to.startsWith("tif"));
    if (anim && !whole) keep = [keep[0]!];
    for (const im of keep) {
      im.autoOrient();
      // ICO llega a 256 px y RGF (LEGO) a 254
      const lim = ICON.has(to) ? 256 : to === "rgf" ? 254 : j.opts.max;
      if (lim && Math.max(im.width, im.height) > lim) im.resize(new MagickGeometry(lim, lim));
      if (to === "wbmp" || to === "otb") im.threshold(new Percentage(50));
      if (to === "palm" || to === "picon" || to === "uil") im.quantize();
      if (NOALPHA.has(to) && im.hasAlpha) { im.backgroundColor = MagickColors.White; im.alpha(11 as any); }
      if (j.opts.quality) im.quality = j.opts.quality;
    }
    const fmt = (MAP[to] ?? to.toUpperCase()) as MagickFormat;
    const outs: Uint8Array[] = [];
    if (whole && keep.length > 1) set.write(fmt, d => { outs.push(d.slice()); });
    else for (const im of keep) im.write(fmt, d => { outs.push(d.slice()); });
    if (j.engine === "image-doc") {
      const { fromHtml } = await import("./doc");
      return fromHtml(outs.map(o => `<p><img src="data:image/png;base64,${b64(o)}"/></p>`).join("\n"), j);
    }
    return outs.map((bytes, i) => ({ name: `${j.base}${outs.length > 1 ? "-" + (i + 1) : ""}.${to}`, bytes }));
  } finally { set.dispose(); }
}
