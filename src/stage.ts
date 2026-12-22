// El escenario: los dos formatos escritos con píxeles que viajan del origen al destino.
import { cells, width } from "./glyphs";

interface Slots { x: Float32Array; y: Float32Array; n: number; cell: number }
const EMPTY: Slots = { x: new Float32Array(), y: new Float32Array(), n: 0, cell: 6 };
const MAX = 3000, FAR = { x: -1e4, y: -1e4 };
const ease = (k: number) => (k < 0.5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2);
const arr = () => new Float32Array(MAX);

export class Stage {
  /** Con el motor en marcha la franja que recorre las letras va más deprisa. */
  hot = false;
  private g: CanvasRenderingContext2D;
  private a = EMPTY; private b = EMPTY; private n = 0;
  // cada píxel vuela de (ax, ay) a (tx, ty); (ox, oy) es el empujón del cursor
  private x = arr(); private y = arr(); private ax = arr(); private ay = arr(); private tx = arr(); private ty = arr();
  private ox = arr(); private oy = arr(); private t0 = arr(); private len = arr();
  private side = new Uint8Array(MAX); private seed = Float32Array.from({ length: MAX }, () => Math.random());
  private w = 0; private h = 0; private clock = 0; private last = 0; private drawn = false; private hidden = true; private ghost = 0;
  private words = ["", ""]; private p = 0; private goal = 0; private phase = 3; private pull = 0;
  private mouse = FAR; private held = false; private box = { x: 0, y: 0 };
  private layer = document.createElement("canvas"); private stale = true; private tint = "";
  private still = matchMedia("(prefers-reduced-motion: reduce)");

  constructor(private c: HTMLCanvasElement, private areas: [HTMLElement, HTMLElement]) {
    this.g = c.getContext("2d")!;
    window.addEventListener("pointermove", e => { if (e.pointerType === "mouse") this.mouse = { x: e.clientX, y: e.clientY }; });
    document.documentElement.addEventListener("pointerleave", () => { this.mouse = FAR; });
    this.still.addEventListener("change", () => { this.drawn = false; });
    this.resize();
    new ResizeObserver(() => this.resize()).observe(c);
    for (const a of areas) new ResizeObserver(() => this.layout()).observe(a);
    requestAnimationFrame(this.frame);
  }
  private resize() {
    const d = Math.min(devicePixelRatio || 1, 2);
    this.w = innerWidth; this.h = innerHeight;
    this.c.width = this.w * d; this.c.height = this.h * d;
    this.g.setTransform(d, 0, 0, d, 0, 0);
    this.layout();
  }
  set(a: string, b: string) { if (a === this.words[0] && b === this.words[1]) return; this.words = [a, b]; this.layout(); }
  progress(p: number, now = false) { this.goal = p; if (now) this.p = p; this.drawn = false; }
  repaint() { this.drawn = false; }
  drag(on: boolean, x = 0, y = 0) { if (on && !this.held && this.pull < 0.01) this.box = { x, y }; this.held = on; this.mouse = on ? { x, y } : FAR; }
  /** La franja diagonal pasa ahora mismo, como remate de una acción. */
  sweep() { this.phase = 0; }
  /** Entrada: las letras se levantan desde una línea horizontal, columna a columna. */
  rise(line?: number) {
    this.hidden = false; this.drawn = false;
    if (line === undefined) { this.ghost = 1; return; }
    for (let i = 0; i < this.n; i++) {
      this.x[i] = this.tx[i]!; this.y[i] = line;
      this.fly(i, this.tx[i]!, this.ty[i]!, 80 + (this.tx[i]! / this.w) * 520 + ((line - this.ty[i]!) / this.h) * 420, 620);
    }
  }

  private fly(i: number, tx: number, ty: number, wait: number, len: number) {
    this.ax[i] = this.x[i]!; this.ay[i] = this.y[i]!; this.tx[i] = tx; this.ty[i] = ty; this.t0[i] = this.clock + wait; this.len[i] = len;
  }
  /** Reparte los n píxeles entre los huecos de una palabra sin dejar ninguno vacío. */
  private slot(i: number, s: Slots) { return Math.min(s.n - 1, Math.floor((i * s.n) / this.n)); }
  private layout() {
    if (!this.areas || !this.words[0]) return;
    const [A, B] = this.words.map(w => w || "?") as [string, string], ra = this.areas[0].getBoundingClientRect(), rb = this.areas[1].getBoundingClientRect();
    if (ra.width < 40 || ra.height < 20) return;
    // Las dos palabras comparten altura y tamaño de píxel; cada una ensancha sus bloques hasta donde quepa.
    const tall = Math.min(ra.height * 0.8, 230), k = Math.max(2, Math.min(5, Math.floor(tall / 30))), gap = Math.max(1, Math.round(k * 0.4)), thin = Math.max(2, k - 1);
    const room = Math.min(ra.width, rb.width), need = Math.max(width(A, thin, gap), width(B, thin, gap));
    const cell = Math.max(2, Math.floor(Math.min(tall / (5 * k), room / need)));
    const make = (word: string, r: DOMRect): Slots => {
      let kx = thin; while (kx < k + 1 && width(word, kx + 1, gap) * cell <= r.width) kx++;
      const top = Math.round(r.top + (r.height - 5 * k * cell) / 2), left = Math.round(r.left);
      // orden de izquierda a derecha con algo de azar: así el avance se lee como un barrido
      const pts = cells(word, kx, k, gap).map(([x, y], i) => ({ x: left + (x + 0.5) * cell, y: top + (y + 0.5) * cell, o: x + this.seed[(i * 7) % MAX]! * k * 1.6 })).sort((p, q) => p.o - q.o).slice(0, MAX);
      return { x: Float32Array.from(pts, p => p.x), y: Float32Array.from(pts, p => p.y), n: pts.length, cell };
    };
    this.a = make(A, ra); this.b = make(B, rb);
    const old = this.n, n = Math.max(this.a.n, this.b.n);
    for (let i = old; i < n; i++) if (old) { const j = Math.floor((i * old) / n); this.x[i] = this.x[j]!; this.y[i] = this.y[j]!; this.side[i] = this.side[j]!; }
    this.n = n; this.drawn = false; this.stale = true;
    const cut = this.p * n;
    for (let i = 0; i < n; i++) {
      const to = i < cut ? 1 : 0, s = to ? this.b : this.a, j = this.slot(i, s); this.side[i] = to;
      if (this.hidden) { this.x[i] = s.x[j]!; this.y[i] = s.y[j]!; }
      this.fly(i, s.x[j]!, s.y[j]!, this.hidden ? 0 : (i / n) * 260, this.hidden ? 1 : 620 + this.seed[i]! * 160);
    }
  }

  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const still = this.still.matches;
    if (still && this.drawn) return;
    const ms = Math.min(1000, now - this.last || 16), dt = ms / 16.67; this.last = now; this.clock += ms;
    this.p = still ? this.goal : this.p + (this.goal - this.p) * Math.min(1, 0.09 * dt);
    if (Math.abs(this.goal - this.p) < 0.002) this.p = this.goal;
    const { g, a, b, n, x, y, ox, oy, seed, side, clock } = this;
    g.clearRect(0, 0, this.w, this.h);
    if (this.hidden || !a.n || !b.n) return;
    const color = getComputedStyle(document.body).color;
    if (color !== this.tint) { this.tint = color; this.stale = true; }
    // huella: un punto fino en cada hueco. No se mueve, así que se dibuja una vez y se reutiliza.
    if (this.stale) {
      this.stale = false;
      const l = this.layer, q = l.getContext("2d")!; l.width = this.c.width; l.height = this.c.height;
      q.scale(l.width / this.w, l.height / this.h); q.fillStyle = color;
      for (const s of [a, b]) { const d = Math.max(1, Math.round(s.cell * 0.26)), o = d / 2; for (let i = 0; i < s.n; i++) q.fillRect(Math.round(s.x[i]! - o), Math.round(s.y[i]! - o), d, d); }
    }
    this.ghost = still ? 1 : Math.min(1, this.ghost + ms / 900);
    g.globalAlpha = this.ghost; g.drawImage(this.layer, 0, 0, this.w, this.h); g.globalAlpha = 1;
    g.fillStyle = color;
    this.phase = (this.phase + (ms / 1000) * (this.hot ? 2.6 : 1)) % 6;
    const band = (this.phase / 1.9) * (this.w + this.h * 0.5 + 320) - 160, cut = this.p * n, damp = Math.pow(0.8, dt), { x: mx, y: my } = this.mouse;
    // al arrastrar un archivo los píxeles forman un marco cuadrado que sigue al cursor
    this.pull += ((this.held ? 1 : 0) - this.pull) * Math.min(1, 0.1 * dt);
    if (this.pull < 0.002) this.pull = 0;
    if (this.held) { const f = Math.min(1, 0.2 * dt); this.box.x += (mx - this.box.x) * f; this.box.y += (my - this.box.y) * f; }
    for (let i = 0; i < n; i++) {
      const to = i < cut ? 1 : 0, s = to ? b : a;
      if (side[i] !== to) { side[i] = to; const j = this.slot(i, s); this.fly(i, s.x[j]!, s.y[j]!, seed[i]! * 180, 720 + seed[(i * 7) % MAX]! * 260); }
      const tx = this.tx[i]!, ty = this.ty[i]!, k = still ? 1 : Math.max(0, Math.min(1, (clock - this.t0[i]!) / this.len[i]!));
      let z = s.cell - 1, px = tx, py = ty;
      if (k < 1) {
        const e = ease(k), dx = tx - this.ax[i]!, dy = ty - this.ay[i]!, mid = Math.sin(Math.PI * k);
        // los viajes largos se abren en abanico y los píxeles se afinan a mitad de camino
        px = this.ax[i]! + dx * e; py = this.ay[i]! + dy * e + mid * (seed[i]! - 0.5) * Math.min(150, Math.abs(dx) * 0.28); z *= 1 - 0.45 * mid;
      }
      x[i] = px; y[i] = py;
      if (!still) {
        const near = Math.abs(tx + ty * 0.5 - band); if (near < 80) z *= 1 - 0.4 * (1 - near / 80);
        const ux = px - mx, uy = py - my, d = Math.hypot(ux, uy) + 0.01;
        if (!this.held && d < 80) { const f = (1 - d / 80) * 2.6 * dt; ox[i]! += (ux / d) * f; oy[i]! += (uy / d) * f; }
        ox[i]! *= damp; oy[i]! *= damp; if (Math.abs(ox[i]!) + Math.abs(oy[i]!) < 0.05) ox[i] = oy[i] = 0;
        px += ox[i]!; py += oy[i]!;
        if (this.pull) {
          const q = Math.max(0, Math.min(1, this.pull * 1.5 - seed[i]! * 0.5)), rows = 4, step = s.cell + 1, half = 96 + (i % rows) * step, u = ((i / n) * 4 + clock / 9000) % 4, e = (u % 1) * 2 - 1, m = u | 0;
          const fx = m === 0 ? e : m === 1 ? 1 : m === 2 ? -e : -1, fy = m === 0 ? -1 : m === 1 ? e : m === 2 ? 1 : -e;
          px += (this.box.x + Math.round((fx * half) / step) * step - px) * q; py += (this.box.y + Math.round((fy * half) / step) * step - py) * q;
        }
      }
      z = Math.max(1, Math.round(z));
      g.fillRect(Math.round(px - z / 2), Math.round(py - z / 2), z, z);
    }
    this.drawn = true;
  };
}
