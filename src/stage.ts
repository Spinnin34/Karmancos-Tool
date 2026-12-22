// El escenario: los dos formatos escritos con píxeles que viajan del origen al destino.
interface Slots { x: Float32Array; y: Float32Array; n: number; cell: number }
const EMPTY: Slots = { x: new Float32Array(), y: new Float32Array(), n: 0, cell: 6 };
const MAX = 3000, FAR = { x: -1e4, y: -1e4 };
const ease = (k: number) => (k < 0.5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2);
const WIDTHS = ["normal", "semi-condensed", "condensed"];
const arr = () => new Float32Array(MAX);

export class Stage {
  /** Con el motor en marcha la franja que recorre las letras va más deprisa. */
  hot = false;
  private g: CanvasRenderingContext2D;
  private a = EMPTY; private b = EMPTY; private n = 0;
  // en la entrada cada píxel vuela de (ax, ay) a (tx, ty); (vx, vy) es su velocidad fuera de la entrada
  private x = arr(); private y = arr(); private ax = arr(); private ay = arr(); private tx = arr(); private ty = arr();
  private vx = arr(); private vy = arr(); private t0 = arr(); private len = arr();
  private side = new Uint8Array(MAX); private seed = Float32Array.from({ length: MAX }, () => Math.random());
  private w = 0; private h = 0; private clock = 0; private last = 0; private drawn = false; private hidden = true; private ghost = 0;
  private words = ["", ""]; private p = 0; private goal = 0; private phase = 3;
  private mouse = FAR; private held = false;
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
  drag(on: boolean, x = 0, y = 0) { this.held = on; this.mouse = on ? { x, y } : FAR; }
  /** La franja diagonal pasa ahora mismo, como remate de una acción. */
  sweep() { this.phase = 0; }
  /** Empuja los píxeles hacia fuera desde un punto; luego vuelven solos. */
  burst(x: number, y: number, force = 26) {
    if (this.still.matches) return;
    for (let i = 0; i < this.n; i++) { const dx = this.x[i]! - x, dy = this.y[i]! - y, d = Math.hypot(dx, dy) + 30, f = force * (0.4 + this.seed[i]!) * Math.min(1, 420 / d); this.vx[i]! += (dx / d) * f; this.vy[i]! += (dy / d) * f; }
  }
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
  private pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  private font(size: number, width: string) { const g = this.pen as any; g.font = `750 ${size}px Tektur, "Arial Black", sans-serif`; g.fontStretch = width; g.letterSpacing = `${size * 0.01}px`; }
  /** Alto de mayúscula que cabe en el hueco con la letra más estrecha. */
  private fit(word: string, r: DOMRect) {
    this.font(200, "condensed");
    const cap = this.pen.measureText("H").actualBoundingBoxAscent;
    return Math.min(r.height * 0.74, r.width * 0.46, 250, (cap * r.width * 0.97) / this.pen.measureText(word).width);
  }
  private sample(word: string, r: DOMRect, high: number): Slots {
    // el alto es un número entero de píxeles, para que los bordes de arriba y abajo queden limpios
    const rows = Math.max(14, Math.min(25, Math.round(high / 7))), g = this.pen;
    let cell = Math.max(3, Math.floor(high / rows)), pts: { x: number; y: number; o: number }[] = [];
    for (;; cell++) {
      const ch = Math.max(cell * 8, Math.floor(high / cell) * cell);
      this.font(200, "normal"); const size = (200 * ch) / g.measureText("H").actualBoundingBoxAscent;
      const w = WIDTHS.find(w => { this.font(size, w); return g.measureText(word).width <= r.width * 0.97; }) ?? "condensed";
      this.font(size, w);
      const c = g.canvas; c.width = Math.ceil(g.measureText(word).width) + cell * 2; c.height = ch + cell * 3;
      this.font(size, w); g.fillStyle = "#000"; g.fillText(word, 0, ch);
      const px = g.getImageData(0, 0, c.width, c.height).data, left = Math.round(r.left), top = Math.round(r.top + (r.height - ch) / 2);
      const full = (x0: number, y0: number) => { let hit = 0; for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) { const x = (x0 + ((u + 0.5) * cell) / 4) | 0, y = (y0 + ((v + 0.5) * cell) / 4) | 0; if (x < c.width && y < c.height && px[(y * c.width + x) * 4 + 3]! > 120) hit++; } return hit >= 8; };
      pts = [];
      // orden de izquierda a derecha con algo de azar: así el avance se lee como un barrido
      for (let y = 0; y < c.height; y += cell) for (let x = 0; x < c.width; x += cell) if (full(x, y)) pts.push({ x: left + x + cell / 2, y: top + y + cell / 2, o: x + this.seed[pts.length % MAX]! * cell * 9 });
      if (pts.length <= MAX) break;
    }
    pts.sort((p, q) => p.o - q.o);
    return { x: Float32Array.from(pts, p => p.x), y: Float32Array.from(pts, p => p.y), n: pts.length, cell };
  }
  private layout() {
    if (!this.areas || !this.words[0]) return;
    const [A, B] = this.words.map(w => w || "?") as [string, string], ra = this.areas[0].getBoundingClientRect(), rb = this.areas[1].getBoundingClientRect();
    if (ra.width < 40 || ra.height < 20) return;
    // Las dos palabras comparten altura: manda la que menos puede crecer, con un margen para nombres muy largos.
    const ha = this.fit(A, ra), hb = this.fit(B, rb), low = Math.min(ha, hb), same = Math.max(ha, hb) > low * 1.7 ? low * 1.3 : low;
    this.a = this.sample(A, ra, Math.min(ha, same)); this.b = this.sample(B, rb, Math.min(hb, same));
    const old = this.n, n = Math.max(this.a.n, this.b.n);
    for (let i = old; i < n; i++) if (old) { const j = Math.floor((i * old) / n); this.x[i] = this.x[j]!; this.y[i] = this.y[j]!; this.vx[i] = this.vy[i] = 0; this.len[i] = 0; this.side[i] = this.side[j]!; }
    this.n = n; this.drawn = false; this.stale = true;
    for (let i = 0; i < n; i++) {
      const to = i < this.p * n ? 1 : 0, s = to ? this.b : this.a, j = this.slot(i, s);
      this.tx[i] = s.x[j]!; this.ty[i] = s.y[j]!;
      if (this.hidden) { this.x[i] = s.x[j]!; this.y[i] = s.y[j]!; this.side[i] = to; }
    }
  }

  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const still = this.still.matches;
    if (still && this.drawn) return;
    const ms = Math.min(1000, now - this.last || 16), dt = Math.min(2.2, ms / 16.67); this.last = now; this.clock += ms;
    this.p = still ? this.goal : this.p + (this.goal - this.p) * Math.min(1, 0.09 * dt);
    if (Math.abs(this.goal - this.p) < 0.002) this.p = this.goal;
    const { g, a, b, n, x, y, vx, vy, seed, side, clock } = this;
    g.clearRect(0, 0, this.w, this.h);
    if (this.hidden || !a.n || !b.n) return;
    const color = getComputedStyle(document.body).color;
    if (color !== this.tint) { this.tint = color; this.stale = true; }
    // huella: un punto fino en cada hueco. No se mueve, así que se dibuja una vez y se reutiliza.
    if (this.stale) {
      this.stale = false;
      const l = this.layer, q = l.getContext("2d")!; l.width = this.c.width; l.height = this.c.height;
      q.scale(l.width / this.w, l.height / this.h); q.fillStyle = color;
      for (const s of [a, b]) { const d = Math.max(2, Math.round(s.cell * 0.3)), o = d / 2; for (let i = 0; i < s.n; i++) q.fillRect(Math.round(s.x[i]! - o), Math.round(s.y[i]! - o), d, d); }
    }
    this.ghost = still ? 1 : Math.min(1, this.ghost + ms / 900);
    g.globalAlpha = this.ghost; g.drawImage(this.layer, 0, 0, this.w, this.h); g.globalAlpha = 1;
    g.fillStyle = color;
    this.phase = (this.phase + (ms / 1000) * (this.hot ? 2.6 : 1)) % 6;
    const band = (this.phase / 1.9) * (this.w + this.h * 0.5 + 320) - 160, cut = this.p * n, damp = Math.pow(0.84, dt), { x: mx, y: my } = this.mouse;
    for (let i = 0; i < n; i++) {
      const to = i < cut ? 1 : 0, s = to ? b : a, j = this.slot(i, s), tx = s.x[j]!, ty = s.y[j]!, full = s.cell - 1;
      let z = full, speed = 0;
      if (this.len[i] && !still) {
        // entrada: trayecto limpio desde la línea hasta su sitio
        const k = Math.max(0, Math.min(1, (clock - this.t0[i]!) / this.len[i]!)), e = ease(k);
        x[i] = this.ax[i]! + (tx - this.ax[i]!) * e; y[i] = this.ay[i]! + (ty - this.ay[i]!) * e; z *= 1 - 0.45 * Math.sin(Math.PI * k); side[i] = to;
        if (k === 1 || this.held) { this.len[i] = 0; vx[i] = vy[i] = 0; }
      } else if (still) { x[i] = tx; y[i] = ty; vx[i] = vy[i] = 0; side[i] = to; }
      else {
        // al cambiar de palabra cada píxel sale despedido un poco distinto
        if (side[i] !== to) { side[i] = to; const k = 0.5 + seed[i]!; vx[i]! += (seed[(i * 7) % MAX]! - 0.5) * 16 * k; vy[i]! += (seed[(i * 13) % MAX]! - 0.5) * 34 * k; }
        const k = 0.012 + seed[i]! * 0.016, dx = x[i]! - mx, dy = y[i]! - my, d = Math.hypot(dx, dy) + 0.01;
        if (this.held) {
          // al arrastrar un archivo, todo orbita alrededor del cursor
          const ring = 90 + seed[i]! * 190, f = (ring - d) * 0.006;
          vx[i]! += ((dx / d) * f - (dy / d) * 0.75) * dt; vy[i]! += ((dy / d) * f + (dx / d) * 0.75) * dt;
        } else {
          vx[i]! += (tx - x[i]!) * k * dt; vy[i]! += (ty - y[i]!) * k * dt;
          if (d < 95) { const f = (1 - d / 95) * 2.4 * dt; vx[i]! += (dx / d) * f; vy[i]! += (dy / d) * f; }
        }
        vx[i]! *= damp; vy[i]! *= damp; x[i]! += vx[i]! * dt; y[i]! += vy[i]! * dt;
        speed = Math.abs(vx[i]!) + Math.abs(vy[i]!); z *= 1 - Math.min(0.5, speed * 0.035);
      }
      if (!still) { const near = Math.abs(tx + ty * 0.5 - band); if (near < 90) z *= 1 - 0.45 * (1 - near / 90); }
      if (speed < 0.4 && Math.abs(tx - x[i]!) + Math.abs(ty - y[i]!) < 0.6) { z = Math.max(1, Math.round(z)); g.fillRect(Math.round(tx - z / 2), Math.round(ty - z / 2), z, z); }
      else {
        g.fillRect(x[i]! - z / 2, y[i]! - z / 2, z, z);
        // estela de los más rápidos
        if (speed > 7) for (let k = 1; k < 3; k++) { const q = z * (1 - k * 0.3); g.fillRect(x[i]! - vx[i]! * k * 1.1 - q / 2, y[i]! - vy[i]! * k * 1.1 - q / 2, q, q); }
      }
    }
    this.drawn = true;
  };
}
