import { FFmpeg } from "@ffmpeg/ffmpeg";
import { FORMATS } from "../formats";
import type { Opts, Out } from "./worker";

let ff: FFmpeg | undefined, loading: Promise<unknown> | undefined;
export const abort = () => { ff?.terminate(); ff = undefined; loading = undefined; };

const X264 = ["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p"], AAC = ["-c:a", "aac"], MP3 = ["-c:a", "libmp3lame"];
const EVEN = "scale=trunc(iw/2)*2:trunc(ih/2)*2";
const M2 = ["-c:v", "mpeg2video", "-q:v", "4", "-pix_fmt", "yuv420p"], M4 = ["-c:v", "mpeg4", "-q:v", "4", "-pix_fmt", "yuv420p"];
const FPS25 = ["-r", "25"], NA = ["-an"], R48 = ["-ar", "48000"], ST = ["-ac", "2"];
const VIDEO: Record<string, string[]> = {
  mp4: [...X264, ...AAC, "-movflags", "+faststart"], m4v: [...X264, ...AAC, "-f", "mp4"], mov: [...X264, ...AAC], f4v: [...X264, ...AAC, "-f", "f4v"], mkv: [...X264, ...AAC], ismv: [...X264, ...AAC, "-f", "ismv"],
  flv: [...X264, ...AAC, "-ar", "44100"], ts: [...X264, ...AAC, "-f", "mpegts"], m2ts: [...X264, ...AAC, "-f", "mpegts"], mts: [...X264, ...AAC, "-f", "mpegts"], "3gp": [...X264, ...AAC], "3g2": [...X264, ...AAC], nut: [...X264, ...MP3],
  webm: ["-c:v", "libvpx", "-deadline", "realtime", "-cpu-used", "6", "-pix_fmt", "yuv420p", "-c:a", "libopus", ...R48], ivf: ["-c:v", "libvpx", "-deadline", "realtime", "-cpu-used", "6", "-b:v", "2M", "-pix_fmt", "yuv420p", ...NA],
  avi: [...M4, "-vtag", "XVID", ...MP3], divx: [...M4, "-vtag", "DX50", ...MP3, "-f", "avi"], wmv: ["-c:v", "wmv2", "-b:v", "4M", "-pix_fmt", "yuv420p", "-c:a", "wmav2", "-f", "asf"], asf: ["-c:v", "wmv2", "-b:v", "4M", "-pix_fmt", "yuv420p", "-c:a", "wmav2"],
  mpg: [...M2, ...FPS25, "-c:a", "mp2", ...R48, "-f", "mpeg"], mpeg: [...M2, ...FPS25, "-c:a", "mp2", ...R48, "-f", "mpeg"], vob: [...M2, ...FPS25, "-c:a", "ac3", ...R48, "-f", "vob"], m2v: [...M2, ...FPS25, ...NA, "-f", "mpeg2video"],
  mxf: [...M2, ...FPS25, "-c:a", "pcm_s16le", ...R48], wtv: [...M2, ...FPS25, "-c:a", "mp2", ...R48], ogv: ["-c:v", "libtheora", "-q:v", "7", "-pix_fmt", "yuv420p", "-c:a", "libvorbis"],
  mjpeg: ["-c:v", "mjpeg", "-q:v", "4", "-pix_fmt", "yuvj420p", ...NA, "-f", "mjpeg"], h264: [...X264, ...NA, "-f", "h264"], y4m: ["-pix_fmt", "yuv420p", ...NA, "-f", "yuv4mpegpipe"],
  rm: ["-c:v", "rv10", "-b:v", "1M", "-pix_fmt", "yuv420p", "-c:a", "ac3", "-ar", "44100"], swf: ["-c:v", "flv", "-q:v", "4", "-pix_fmt", "yuv420p", ...MP3, "-ar", "44100"], dv: ["-target", "pal-dv"],
};
const SIZE: Record<string, string> = { rm: "scale=352:288", dv: "scale=720:576" };
const AUDIO: Record<string, string[]> = {
  mp3: MP3, wav: ["-c:a", "pcm_s16le"], m4a: [...AAC, "-f", "ipod"], m4b: [...AAC, "-f", "ipod"], m4r: [...AAC, "-t", "30", "-f", "ipod"], ogg: ["-c:a", "libvorbis"], oga: ["-c:a", "libvorbis", "-f", "ogg"], flac: ["-c:a", "flac"], aac: [...AAC, "-f", "adts"],
  opus: ["-c:a", "libopus", ...R48], weba: ["-c:a", "libopus", ...R48, "-f", "webm"], wma: ["-c:a", "wmav2", "-ar", "44100", "-f", "asf"], aiff: ["-c:a", "pcm_s16be", "-f", "aiff"], aif: ["-c:a", "pcm_s16be", "-f", "aiff"], ac3: ["-c:a", "ac3", ...R48], eac3: ["-c:a", "eac3", ...R48],
  mp2: ["-c:a", "mp2", ...R48, ...ST], mka: ["-c:a", "flac", "-f", "matroska"], caf: ["-c:a", "pcm_s16le"], au: ["-c:a", "pcm_s16be"], snd: ["-c:a", "pcm_s16be", "-f", "au"], wv: ["-c:a", "wavpack"], tta: ["-c:a", "tta"], dts: ["-c:a", "dca", "-strict", "-2", ...R48, ...ST],
  w64: ["-c:a", "pcm_s16le"], voc: ["-c:a", "pcm_s16le"], adx: ["-c:a", "adpcm_adx", ...ST], sox: ["-c:a", "pcm_s32le"], g722: ["-c:a", "g722", "-ar", "16000", "-ac", "1"], ast: ["-c:a", "pcm_s16be_planar"], rso: ["-c:a", "pcm_u8", "-ac", "1", "-ar", "22050"],
  thd: ["-c:a", "truehd", "-strict", "-2", ...R48, ...ST, "-f", "truehd"], mlp: ["-c:a", "mlp", "-strict", "-2", ...R48, ...ST], sbc: ["-c:a", "sbc", ...R48, ...ST], aptx: ["-c:a", "aptx", ...R48, ...ST],
};
const RATE = new Set("mp3 m4a m4b m4r aac opus weba wma ac3 eac3 mp2".split(" "));

export async function media(file: Blob, base: string, from: string, to: string, o: Opts, tick: (p: number) => void): Promise<Out[]> {
  if (!ff) { ff = new FFmpeg(); loading = ff.load({ classWorkerURL: "/vendor/ffmpeg-worker.js", coreURL: "/vendor/ffmpeg-core.js", wasmURL: "/vendor/ffmpeg-core.wasm" }); }
  await loading;
  const f = ff, log: string[] = [];
  const onLog = (e: { message: string }) => { log.push(e.message); if (log.length > 400) log.splice(0, 200); };
  const onTick = (e: { progress: number }) => { if (e.progress >= 0 && e.progress <= 1) tick(e.progress); };
  f.on("log", onLog); f.on("progress", onTick);
  const src = `entrada.${from}`, out = `salida.${to}`;
  // WORKERFS lee el archivo por trozos: no se copia entero a memoria.
  await f.createDir("/in").catch(() => {});
  await f.mount("WORKERFS" as any, { blobs: [{ name: src, data: file }] }, "/in");
  try {
    const kind = FORMATS.get(to)!.group, isAudio = FORMATS.get(from)!.group === "audio";
    const q = o.quality / 100, lim = o.max, inp = ["-y", "-i", `/in/${src}`];
    const fit = lim ? `scale=w='min(${lim},iw)':h='min(${lim},ih)':force_original_aspect_ratio=decrease` : "";
    const vf = (...f: string[]) => ["-vf", f.filter(Boolean).join(",")];
    let args: string[];
    if (kind === "audio") {
      args = [...inp, "-vn", "-map", "0:a:0", ...AUDIO[to]!];
      if (RATE.has(to)) args.push("-b:a", `${Math.max(to.endsWith("ac3") ? 128 : 64, Math.round((64 + 256 * q) / 32) * 32)}k`);
      // Vorbis rechaza tasas altas con audio de baja frecuencia: mejor calidad variable
      if (to === "ogg" || to === "oga") args.push("-q:a", String(Math.round(1 + 8 * q)));
    } else if (kind === "imagen") {
      const small = lim ? fit : "scale='min(640,iw)':-2:flags=lanczos";
      if (to === "gif") args = [...inp, "-an", "-filter_complex", `[0:v]fps=15,${small},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, "-loop", "0"];
      else if (to === "webp") args = [...inp, "-an", ...vf("fps=15", small), "-c:v", "libwebp_anim", "-loop", "0", "-q:v", String(o.quality)];
      else if (to === "apng") args = [...inp, "-an", ...vf("fps=15", small), "-c:v", "apng", "-plays", "0", "-f", "apng"];
      else args = [...inp, "-an", ...vf("thumbnail=60", fit), "-frames:v", "1", "-update", "1", ...(to === "jpg" ? ["-q:v", String(Math.round(2 + (1 - q) * 20)), "-pix_fmt", "yuvj420p"] : [])];
    } else if (isAudio) {
      args = [...inp, "-filter_complex", "[0:a]showwaves=s=1280x720:mode=cline:colors=0xff0a14:rate=25,format=yuv420p[v]", "-map", "[v]", "-map", "0:a:0", ...VIDEO[to]!];
    } else {
      args = [...inp, "-map", "0:v:0", "-map", "0:a:0?", ...vf(fit, SIZE[to] ?? EVEN), ...VIDEO[to]!];
      if (VIDEO[to]!.includes("libx264")) args.push("-crf", String(Math.round(36 - 18 * q)));
      if (to === "webm") args.push("-crf", String(Math.round(45 - 35 * q)), "-b:v", "4M");
      if (VIDEO[to]!.includes("libmp3lame")) args.push("-ac", "2");
    }
    const code = await f.exec([...args, out]);
    if (code !== 0) {
      const l = log.join("\n");
      if (/matches no streams/.test(l)) throw new Error(kind === "audio" ? "Este vídeo no tiene pista de audio" : "El archivo no tiene pista de vídeo");
      if (/Invalid data found|moov atom not found|could not find codec/i.test(l)) throw new Error("El archivo está dañado o usa un códec no compatible");
      throw new Error("FFmpeg no pudo convertirlo: " + (log.filter(x => /error|invalid|not/i.test(x)).slice(-1)[0] ?? "código " + code).slice(0, 140));
    }
    const bytes = (await f.readFile(out)) as Uint8Array;
    if (!bytes.length) throw new Error("El resultado salió vacío");
    return [{ name: `${base}.${to}`, bytes }];
  } finally {
    f.off("log", onLog); f.off("progress", onTick);
    if (ff === f) { await f.unmount("/in").catch(() => {}); await f.deleteFile(out).catch(() => {}); }
  }
}
