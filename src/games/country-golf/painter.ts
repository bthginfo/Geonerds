import { BALL_R, CUP_R, SAND, WATER, groundAt, type CityRow, type Course, type HoleRow, type Point } from "./physics";
import { SEA, paintTerrain, type Look, type Terrain } from "./terrain";
import { Spin, circle, drawBall, drawCup, drawDots, drawFlag, drawLabel, drawPull, type FlagArt } from "./sprites";

export interface View { x: number; y: number; zoom: number }
export interface Insets { top: number; right: number; bottom: number; left: number }
/** The stroke being prepared. `path` is what the player may see of it, in course units. */
export interface Aim { dx: number; dy: number; power: number; path: number[]; alpha?: number }

export interface Scene {
  ball: Point | null;
  aim: Aim | null;
  flag: boolean;
  towns: "names" | "dots" | "none";
  /** The hole is played: all strokes are shown again. */
  over: boolean;
  /** A hand that shows how it is done; `press` is how clearly it is seen. */
  finger: { from: Point; to: Point; press: number } | null;
}

export interface PainterOptions {
  still: boolean;
  /** Font families for the names on the map. */
  font: string;
  countryName: (cca3: string) => string;
  cityName: (city: CityRow) => string;
}

interface Bit { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; colour: string; turn: number; kind: "dust" | "drop" | "paper" }
interface Ring { x: number; y: number; age: number; delay: number }
type Box = [left: number, top: number, right: number, bottom: number];

const smooth = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2);
const clamp = (v: number, low: number, high: number) => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, v)));

/** Largest canvas for a course, in pixels. */
const MAX_PIXELS = 8.5e6;

export class GolfPainter {
  camera: View = { x: 0, y: 0, zoom: 1 };
  width = 0;
  height = 0;
  private dpr = 1;
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private context: CanvasRenderingContext2D;
  private painted = new Map<string, Terrain>();
  /** The course being painted, so that whoever needs it next can go on from there. */
  private begun: { id: string; scale: number; work: ReturnType<typeof paintTerrain> } | null = null;
  private course: Course | null = null;
  private hole: HoleRow | null = null;
  private art: FlagArt | null = null;
  private move: { from: View; to: View; time: number; span: number } | null = null;
  private bits: Bit[] = [];
  private rings: Ring[] = [];
  private waves: { x: number; y: number; phase: number }[] = [];
  private spin = new Spin();
  private last: Point | null = null;
  private trail: number[] = [];
  /** The way of every stroke of this hole. */
  private tracks: number[][] = [];
  private shown = 1;
  /** The terrain as it was drawn last, for frames in which the camera stands still. */
  private still: { canvas: HTMLCanvasElement; view: string; ready: boolean } | null = null;
  private sink: { x: number; y: number; age: number; into: "cup" | "water" } | null = null;
  private raise = 0;
  private time = 0;
  private widths = new Map<string, number>();
  /** Boxes on screen that the names and dots of the last frame took up. */
  private labels: Box[] = [];

  constructor(private canvas: HTMLCanvasElement, private options: PainterOptions) {
    this.context = canvas.getContext("2d", { alpha: false })!;
  }

  // ── Size and camera ─────────────────────────────────────────────────

  /** Takes over the size on screen. True if courses have to be painted anew. */
  measure(insets: Insets): boolean {
    const box = this.canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), old = this.centre;
    this.insets = insets;
    // Something at the edge became larger or smaller: the picture itself stays where it is.
    if (box.width === this.width && box.height === this.height) {
      const shift = (view: View) => { view.x += (this.centre.x - old.x) / view.zoom; view.y += (this.centre.y - old.y) / view.zoom; };
      shift(this.camera);
      if (this.move) shift(this.move.from);
    }
    if (box.width === this.width && box.height === this.height && dpr === this.dpr) return false;
    this.width = box.width; this.height = box.height; this.dpr = dpr;
    this.canvas.width = Math.round(box.width * dpr);
    this.canvas.height = Math.round(box.height * dpr);
    return true;
  }

  /** The point on screen that the camera looks at. */
  private get centre(): Point {
    const { top, right, bottom, left } = this.insets;
    return { x: left + (this.width - left - right) / 2, y: top + (this.height - top - bottom) / 2 };
  }

  get maxZoom() { return clamp(Math.min(this.width, this.height) / 165, 1.7, 2.9); }

  /** `pad` in pixels. */
  private fit(left: number, top: number, right: number, bottom: number, pad: number): View {
    const wide = Math.max(60, this.width - this.insets.left - this.insets.right - pad * 2), high = Math.max(60, this.height - this.insets.top - this.insets.bottom - pad * 2);
    return { x: (left + right) / 2, y: (top + bottom) / 2, zoom: Math.min(wide / Math.max(1, right - left), high / Math.max(1, bottom - top), this.maxZoom) };
  }

  /** The whole country. `below` keeps some pixels free under it. */
  overview(course: Course, below = 0): View {
    const { insets } = this;
    this.insets = { ...insets, bottom: insets.bottom + below };
    const view = this.fit(...course.view, 12);
    this.insets = insets;
    return { ...view, y: view.y + (below / 2 - 4) / view.zoom };
  }

  /** All of these places, not smaller than the whole country. */
  around(course: Course, places: readonly Point[]): View {
    const xs = places.map((p) => p.x), ys = places.map((p) => p.y), pad = clamp(Math.min(this.width, this.height) * 0.16, 56, 110);
    // The flag needs room above the cup.
    return this.within(course, this.fit(Math.min(...xs), Math.min(...ys) - 10, Math.max(...xs), Math.max(...ys), pad));
  }

  /** Ball and cup if the flag stands; otherwise as much of the country as the ball stays easy to see in. */
  closeUp(course: Course, ball: Point, cup: Point | null): View {
    if (cup) return this.around(course, [ball, cup]);
    const whole = this.overview(course), zoom = Math.max(whole.zoom, Math.min(1.25, this.maxZoom));
    return zoom > whole.zoom * 1.02 ? this.within(course, { x: ball.x, y: ball.y, zoom }) : whole;
  }

  /** Keeps the picture inside what the overview shows. */
  private within(course: Course, view: View): View {
    const whole = this.overview(course), c = this.centre, zoom = Math.max(view.zoom, whole.zoom), { width: w, height: h } = this;
    return {
      zoom,
      x: clamp(view.x, whole.x - c.x / whole.zoom + c.x / zoom, whole.x + (w - c.x) / whole.zoom - (w - c.x) / zoom),
      y: clamp(view.y, whole.y - c.y / whole.zoom + c.y / zoom, whole.y + (h - c.y) / whole.zoom - (h - c.y) / zoom),
    };
  }

  look(view: View, seconds = 0) {
    if (seconds <= 0 || this.options.still) { this.camera = { ...view }; this.move = null; } else this.move = { from: { ...this.camera }, to: view, time: 0, span: seconds };
  }

  get travelling() { return this.move !== null; }

  /** True while something moves that would stutter visibly. */
  get lively() { return this.move !== null || this.bits.length > 0 || this.rings.length > 0; }

  /** Follows the ball softly once it nears the edge. */
  follow(ball: Point, dt: number) {
    if (this.move || !this.course) return;
    const { camera } = this, wide = (this.width - this.insets.left - this.insets.right) * 0.26, high = (this.height - this.insets.top - this.insets.bottom) * 0.24;
    const dx = (ball.x - camera.x) * camera.zoom, dy = (ball.y - camera.y) * camera.zoom;
    const x = camera.x + (Math.sign(dx) * Math.max(0, Math.abs(dx) - wide)) / camera.zoom, y = camera.y + (Math.sign(dy) * Math.max(0, Math.abs(dy) - high)) / camera.zoom;
    const next = this.within(this.course, { x, y, zoom: camera.zoom }), pace = 1 - Math.exp(-dt * 5);
    camera.x += (next.x - camera.x) * pace;
    camera.y += (next.y - camera.y) * pace;
  }

  /** The part of the screen that nothing covers. */
  free(margin: number) {
    const { top, right, bottom, left } = this.insets;
    return { left: left + margin, top: top + margin, right: this.width - right - margin, bottom: this.height - bottom - margin };
  }

  // ── Courses ─────────────────────────────────────────────────────────

  /** How finely a course is painted: enough for the closest view on this screen. */
  private scaleFor(course: Course) { return Math.min(4.2, this.maxZoom * this.dpr, Math.sqrt(MAX_PIXELS / (course.w * course.h))); }

  /**
   * Paints a course ahead of time, in short bursts and only while it is `quiet`.
   * In a `rush` somebody waits for it, then the bursts are longer.
   */
  async paint(course: Course, look: Look, rush: boolean, alive: () => boolean, quiet?: () => Promise<void>): Promise<void> {
    const scale = this.scaleFor(course), done = () => Math.abs((this.painted.get(course.id)?.scale ?? 0) - scale) < 0.05;
    if (done()) return;
    if (this.begun?.id !== course.id || this.begun.scale !== scale) this.begun = { id: course.id, scale, work: paintTerrain(course, scale, look) };
    const { work } = this.begun;
    while (alive()) {
      await quiet?.();
      if (!alive() || done()) return;
      const end = performance.now() + (rush ? 45 : 8);
      let step = work.next(), heavy = step.value === true ? 1 : 0;
      while (!step.done && heavy < (rush ? 5 : 1) && performance.now() < end) { step = work.next(); if (step.value === true) heavy++; }
      if (step.done) {
        this.painted.set(course.id, step.value);
        this.begun = null;
        if (this.course === course) this.ripple(course);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, rush ? 0 : 12));
    }
  }

  /** Only the pictures still needed are kept. */
  keep(ids: readonly string[]) {
    for (const [id, { canvas, half, far }] of this.painted) if (!ids.includes(id)) { for (const old of [canvas, half, far?.canvas]) if (old) old.width = old.height = 0; this.painted.delete(id); }
  }

  /** Gives all the memory back at once; some browsers are slow to do it themselves. */
  clear() {
    this.keep([]);
    if (this.still) this.still.canvas.width = this.still.canvas.height = 0;
    this.still = this.begun = null;
  }

  show(course: Course, hole: HoleRow, art: FlagArt | null) {
    this.course = course; this.hole = hole; this.art = art;
    this.bits = []; this.rings = []; this.trail = []; this.tracks = [];
    this.shown = this.options.still ? 1 : 0;
    this.last = null; this.sink = null; this.raise = 0;
    this.move = null;
    this.labels = [];
    this.ripple(course);
  }

  /** Places for little waves on the open sea. */
  private ripple(course: Course) {
    const terrain = this.painted.get(course.id);
    this.waves = [];
    if (!terrain) return;
    const sea = new Path2D();
    for (const ring of [...course.land, ...course.near]) { for (let i = 0; i < ring.length; i += 2) sea.lineTo(ring[i], ring[i + 1]); sea.closePath(); }
    let state = 4711;
    const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
    const { context } = this;
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.lineWidth = 30;
    for (let i = 0; i < 260 && this.waves.length < 34; i++) {
      const x = terrain.x + random() * terrain.w, y = terrain.y + random() * terrain.h;
      if (x < 40 || y < 40 || x > course.w - 40 || y > course.h - 40) continue;
      if (this.waves.every((w) => Math.hypot(w.x - x, w.y - y) > 34) && !context.isPointInPath(sea, x, y, "evenodd") && !context.isPointInStroke(sea, x, y)) this.waves.push({ x, y, phase: random() * 7 });
    }
    context.restore();
  }

  // ── Things that happen ──────────────────────────────────────────────

  strike(at: Point, dx: number, dy: number, power: number) {
    this.tracks.push([at.x, at.y]);
    this.trail = [];
    if (this.options.still) return;
    for (let i = 0; i < 5 + power * 9; i++) this.bits.push({ x: at.x - dx * 4, y: at.y - dy * 4, vx: (-dx + (Math.random() - 0.5) * 1.3) * (14 + 40 * power), vy: (-dy + (Math.random() - 0.5) * 1.3) * (14 + 40 * power), age: 0, life: 0.35 + Math.random() * 0.4, size: 1.2 + Math.random() * 2.2, colour: "rgba(247,240,214,", turn: 0, kind: "dust" });
  }

  /** Sand flies up where the ball rolls through it. */
  rolling(at: Point) {
    if (this.options.still || !this.course || groundAt(this.course, at.x, at.y) !== SAND || Math.random() < 0.35) return;
    this.bits.push({ x: at.x, y: at.y, vx: (Math.random() - 0.5) * 26, vy: (Math.random() - 0.5) * 26 - 6, age: 0, life: 0.45, size: 1.1 + Math.random() * 1.4, colour: "rgba(255,240,200,", turn: 0, kind: "dust" });
  }

  splash(at: Point) {
    this.sink = { ...at, age: 0, into: "water" };
    for (const delay of [0, 0.14, 0.3]) this.rings.push({ ...at, age: 0, delay });
    if (this.options.still) return;
    // As large on the screen from afar as from close by.
    const k = 1.7 / Math.max(0.6, this.camera.zoom);
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = (16 + Math.random() * 46) * k; this.bits.push({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - (30 + Math.random() * 34) * k, age: 0, life: 0.5 + Math.random() * 0.35, size: 1.1 + Math.random() * 1.8, colour: "rgba(240,253,251,", turn: 0, kind: "drop" }); }
  }

  /** `cheer`: nothing, some paper in the flag's colours, or a lot of it. */
  holed(at: Point, cheer: 0 | 1 | 2) {
    this.sink = { ...at, age: 0, into: "cup" };
    if (this.hole && this.course) { const cup = this.course.cities[this.hole.to]; this.tracks[this.tracks.length - 1]?.push(at.x, at.y, cup[2], cup[3]); }
    if (this.options.still || !cheer) return;
    const colours = this.art?.colours ?? ["#ffffff"];
    for (let i = 0; i < (cheer === 2 ? 150 : 46); i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * (cheer === 2 ? 3.4 : 2.2), v = 60 + Math.random() * (cheer === 2 ? 150 : 95); this.bits.push({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: -Math.random() * (cheer === 2 ? 0.7 : 0.12), life: 1.1 + Math.random() * 0.9, size: 1.5 + Math.random() * 1.6, colour: colours[i % colours.length], turn: Math.random() * 6, kind: "paper" }); }
  }

  /** The ball lies somewhere else at once. */
  place(at: Point) { this.last = { ...at }; this.trail = []; this.sink = null; }

  // ── The picture ─────────────────────────────────────────────────────

  draw(scene: Scene, dt: number) {
    const { context: c, course, hole, width: W, height: H, dpr } = this;
    this.time += dt;
    if (this.move) {
      const m = this.move;
      m.time += dt;
      const t = smooth(Math.min(1, m.time / m.span)), zoom = m.from.zoom * (m.to.zoom / m.from.zoom) ** t;
      // Along the way the target stays where a zooming eye would expect it.
      const share = Math.abs(m.to.zoom - m.from.zoom) < 1e-3 ? t : (1 / zoom - 1 / m.from.zoom) / (1 / m.to.zoom - 1 / m.from.zoom);
      this.camera = { zoom, x: m.from.x + (m.to.x - m.from.x) * share, y: m.from.y + (m.to.y - m.from.y) * share };
      if (m.time >= m.span) { this.camera = { ...m.to }; this.move = null; }
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = SEA;
    c.fillRect(0, 0, W, H);
    if (!course || !hole) return;
    const { zoom } = this.camera, centre = this.centre, ox = centre.x - this.camera.x * zoom, oy = centre.y - this.camera.y * zoom, terrain = this.painted.get(course.id);
    const at = (p: Point) => ({ x: ox + p.x * zoom, y: oy + p.y * zoom });
    if (terrain) {
      const [left, top, right, bottom] = terrain.solid, inside = -ox / zoom >= left && -oy / zoom >= top && (W - ox) / zoom <= right && (H - oy) / zoom <= bottom;
      const x0 = Math.max(terrain.x, -ox / zoom), y0 = Math.max(terrain.y, -oy / zoom), x1 = Math.min(terrain.x + terrain.w, (W - ox) / zoom), y1 = Math.min(terrain.y + terrain.h, (H - oy) / zoom);
      if (x1 > x0 && y1 > y0) {
        const far = zoom * dpr < terrain.scale * 0.62, source = far ? terrain.half : terrain.canvas, k = far ? terrain.scale / 2 : terrain.scale;
        const paste = (to: CanvasRenderingContext2D, quality: ImageSmoothingQuality) => {
          to.imageSmoothingEnabled = true;
          if (!inside && terrain.far) this.surround(to, terrain.far, ox, oy, zoom);
          to.imageSmoothingQuality = quality;
          to.drawImage(source, (x0 - terrain.x) * k, (y0 - terrain.y) * k, (x1 - x0) * k, (y1 - y0) * k, ox + x0 * zoom, oy + y0 * zoom, (x1 - x0) * zoom, (y1 - y0) * zoom);
        };
        // Scaling megapixels every frame costs battery: a view that stays is scaled once, and better.
        const view = `${course.id} ${terrain.scale} ${W} ${H} ${dpr} ${this.insets.top} ${ox} ${oy} ${zoom} ${scene.flag} ${scene.towns}`;
        if (this.still?.view === view) {
          const { canvas } = this.still;
          if (!this.still.ready) {
            canvas.width = this.canvas.width; canvas.height = this.canvas.height;
            const back = canvas.getContext("2d", { alpha: false })!;
            back.setTransform(dpr, 0, 0, dpr, 0, 0);
            back.fillStyle = SEA;
            back.fillRect(0, 0, W, H);
            paste(back, "high");
            this.nameNeighbours(back, at);
            this.still.ready = true;
          }
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.drawImage(canvas, 0, 0);
          c.setTransform(dpr, 0, 0, dpr, 0, 0);
        } else {
          this.still = { canvas: this.still?.canvas ?? document.createElement("canvas"), view, ready: false };
          paste(c, "low");
          this.nameNeighbours(c, at);
        }
      }
    }
    // What must stay readable does not shrink with the map.
    const s = clamp(zoom / 1.5, 0.86, 1.5), tee = course.cities[hole.from], cup = course.cities[hole.to], r = Math.max(6.2, BALL_R * zoom);

    c.lineCap = "round";
    c.strokeStyle = "rgba(226,248,248,.5)";
    c.lineWidth = 1.3;
    for (const wave of this.waves) {
      const p = at(wave), beat = Math.sin(this.time * 0.9 + wave.phase), drift = Math.sin(this.time * 0.35 + wave.phase) * 3;
      if (beat < -0.2 || p.x < -20 || p.y < -20 || p.x > W + 20 || p.y > H + 20) continue;
      c.globalAlpha = (beat + 0.2) * 0.62;
      c.beginPath();
      c.moveTo(p.x - 7 + drift, p.y);
      c.quadraticCurveTo(p.x - 3.5 + drift, p.y - 3, p.x + drift, p.y);
      c.quadraticCurveTo(p.x + 3.5 + drift, p.y + 3, p.x + 7 + drift, p.y);
      c.stroke();
    }
    c.globalAlpha = 1;

    const teeAt = at({ x: tee[2], y: tee[3] }), cupAt = at({ x: cup[2], y: cup[3] }), ballAt = scene.ball && at(scene.ball);
    if (scene.flag) this.raise = this.options.still ? 1 : Math.min(1, this.raise + dt / 0.55);

    circle(c, teeAt.x, teeAt.y, 9.5 * s);
    c.fillStyle = "rgba(255,255,255,.16)";
    c.fill();
    c.lineWidth = 1.5 * s;
    c.strokeStyle = "rgba(255,255,255,.72)";
    c.setLineDash([3.4 * s, 3.1 * s]);
    c.stroke();
    c.setLineDash([]);
    // Where the last stroke went; in the end all of them.
    this.tracks.forEach((track, k) => {
      if (track.length < 6 || (!scene.over && k < this.tracks.length - 1)) return;
      c.beginPath();
      for (let i = 0; i < track.length; i += 2) c.lineTo(ox + track[i] * zoom, oy + track[i + 1] * zoom);
      c.lineJoin = "round";
      if (scene.over) { c.lineWidth = 4.4 * s; c.strokeStyle = "rgba(9,40,44,.3)"; c.stroke(); }
      c.lineWidth = (scene.over ? 2.4 : 1.6) * s;
      c.strokeStyle = scene.over ? "#ffffff" : "rgba(255,255,255,.45)";
      c.stroke();
    });
    if (scene.over) for (const track of this.tracks.slice(1)) {
      circle(c, ox + track[0] * zoom, oy + track[1] * zoom, 3.4 * s);
      c.fillStyle = "#ffffff";
      c.fill();
      c.lineWidth = 1.2 * s;
      c.strokeStyle = "rgba(9,40,44,.6)";
      c.stroke();
    }
    if (scene.flag) drawCup(c, cupAt.x, cupAt.y, CUP_R * zoom, Math.min(1, this.raise * 1.6));
    this.townDots(scene, at, s);

    if (scene.ball && ballAt) {
      if (this.last) {
        const dx = scene.ball.x - this.last.x, dy = scene.ball.y - this.last.y, moved = Math.hypot(dx, dy);
        if (moved > 0.02) {
          this.spin.roll(dx / BALL_R, dy / BALL_R);
          this.trail.push(scene.ball.x, scene.ball.y);
          const track = this.tracks[this.tracks.length - 1], k = track?.length;
          if (track && Math.hypot(scene.ball.x - track[k - 2], scene.ball.y - track[k - 1]) > 2.5) track.push(scene.ball.x, scene.ball.y);
        } else if (this.trail.length) this.trail.splice(0, 2);
      }
      if (this.trail.length > 36) this.trail.splice(0, this.trail.length - 36);
      this.last = { ...scene.ball };
      for (let i = 2; i < this.trail.length; i += 2) {
        const t = i / this.trail.length;
        c.beginPath();
        c.moveTo(ox + this.trail[i - 2] * zoom, oy + this.trail[i - 1] * zoom);
        c.lineTo(ox + this.trail[i] * zoom, oy + this.trail[i + 1] * zoom);
        c.lineWidth = r * 1.35 * t;
        c.strokeStyle = `rgba(255,255,255,${(0.5 * t).toFixed(3)})`;
        c.stroke();
      }
    }

    this.rings = this.rings.filter((ring) => (ring.age += dt) < ring.delay + 1);
    for (const ring of this.rings) {
      const t = ring.age - ring.delay, p = at(ring);
      if (t < 0) continue;
      c.beginPath();
      // Fast at first, then slower and slower.
      const spread = 1 - (1 - t) ** 2.4;
      c.ellipse(p.x, p.y, (4 + spread * 34) * s, (2.6 + spread * 23) * s, 0, 0, Math.PI * 2);
      c.lineWidth = 3.2 * (1 - t) * s;
      c.strokeStyle = `rgba(240,253,251,${(0.95 * (1 - t)).toFixed(3)})`;
      c.stroke();
    }
    if (this.sink) {
      const sink = this.sink, p = at(sink), t = (sink.age += dt) / (sink.into === "cup" ? 0.32 : 0.4);
      if (t < 1) {
        if (sink.into === "cup") { const k = Math.min(1, t * 1.6), q = { x: p.x + (cupAt.x - p.x) * k, y: p.y + (cupAt.y - p.y) * k }; drawBall(c, q.x, q.y, r * (1 - 0.45 * t), this.spin, 1 - Math.max(0, t - 0.55) / 0.45); } else drawBall(c, p.x, p.y, r * (1 - 0.6 * t), this.spin, 1 - t);
      }
    }

    const near = ballAt && scene.flag ? Math.hypot(ballAt.x - cupAt.x, ballAt.y - cupAt.y) : 999;
    const flag = () => { if (scene.flag) drawFlag(c, cupAt.x, cupAt.y, s, this.art, this.options.still ? 0.4 : this.time, this.raise, near < 34 * s ? 0.62 : 1); };
    const ball = () => { if (ballAt) drawBall(c, ballAt.x, ballAt.y, r, this.spin); };
    if (ballAt && ballAt.y > cupAt.y) { flag(); ball(); } else { ball(); flag(); }
    this.drawBits(at, dt, s);
    this.townNames(scene, at, s, zoom, ballAt);
    // Above the names, so that nothing hides where the stroke goes.
    if (scene.aim && ballAt) {
      drawDots(c, scene.aim.path.map((v, i) => (i & 1 ? oy : ox) + v * zoom), 8.6 * s, s, scene.aim.alpha);
      drawPull(c, ballAt.x, ballAt.y, scene.aim.dx, scene.aim.dy, scene.aim.power, r, s, scene.aim.alpha);
    }

    if (this.shown < 1) {
      this.shown = Math.min(1, this.shown + dt / 0.4);
      c.globalAlpha = 1 - smooth(this.shown);
      c.fillStyle = SEA;
      c.fillRect(0, 0, W, H);
      c.globalAlpha = 1;
    }
    if (scene.finger) {
      const { from, to, press } = scene.finger;
      c.globalAlpha = press;
      c.strokeStyle = "rgba(255,255,255,.4)";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(from.x, from.y);
      c.lineTo(to.x, to.y);
      c.stroke();
      circle(c, from.x, from.y, 7);
      c.fillStyle = "rgba(255,255,255,.32)";
      c.fill();
      circle(c, to.x, to.y, 15);
      c.fillStyle = "rgba(255,255,255,.24)";
      c.fill();
      c.strokeStyle = "rgba(255,255,255,.75)";
      c.stroke();
      c.globalAlpha = 1;
    }
  }

  /** The land around the map. Screens that show even more get its edges drawn out to their borders. */
  private surround(to: CanvasRenderingContext2D, { canvas, x, y, w, h }: NonNullable<Terrain["far"]>, ox: number, oy: number, zoom: number) {
    const { width: a, height: b } = canvas, left = ox + x * zoom, top = oy + y * zoom, right = left + w * zoom, bottom = top + h * zoom;
    // Whole pixels, or thin lines would show between the parts.
    const xs = [Math.min(0, left), left, right, Math.max(this.width, right)].map(Math.round), ys = [Math.min(0, top), top, bottom, Math.max(this.height, bottom)].map(Math.round);
    const across = [[0, 1], [0, a], [a - 1, 1]], down = [[0, 1], [0, b], [b - 1, 1]];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (xs[i + 1] > xs[i] && ys[j + 1] > ys[j]) to.drawImage(canvas, across[i][0], down[j][0], across[i][1], down[j][1], xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j]);
  }

  private drawBits(at: (p: Point) => Point, dt: number, s: number) {
    const { context: c, camera: { zoom } } = this;
    this.bits = this.bits.filter((bit) => (bit.age += dt) < bit.life);
    for (const bit of this.bits) {
      if (bit.age < 0) continue;
      const drag = bit.kind === "drop" ? 1 : Math.exp(-dt * (bit.kind === "paper" ? 1.9 : 3.4));
      bit.vx *= drag; bit.vy *= drag;
      if (bit.kind !== "dust") bit.vy += (bit.kind === "drop" ? 150 : 46) * dt;
      bit.x += bit.vx * dt; bit.y += bit.vy * dt;
      const p = at(bit), t = bit.age / bit.life;
      if (bit.kind === "paper") {
        c.save();
        c.globalAlpha = Math.min(1, (1 - t) * 3);
        c.translate(p.x, p.y);
        c.rotate(bit.turn + this.time * 5);
        c.scale(1, Math.cos(this.time * 9 + bit.turn));
        c.fillStyle = bit.colour;
        c.fillRect(-bit.size * 1.3 * s, -bit.size * 0.8 * s, bit.size * 2.6 * s, bit.size * 1.6 * s);
        c.restore();
      } else {
        circle(c, p.x, p.y, bit.size * (bit.kind === "dust" ? 1 + t * 1.6 : 1) * Math.max(0.8, zoom / 1.6));
        c.fillStyle = `${bit.colour}${((bit.kind === "dust" ? 0.55 : 0.95) * (1 - t)).toFixed(3)})`;
        c.fill();
      }
    }
  }

  // ── Names ───────────────────────────────────────────────────────────

  private nameNeighbours(c: CanvasRenderingContext2D, at: (p: Point) => Point) {
    const { course } = this, taken = [...this.labels];
    c.save();
    c.font = `600 12px ${this.options.font}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "rgba(46,74,70,.66)";
    for (const [cca3, x, y] of course!.names) {
      const text = this.options.countryName(cca3), p = at({ x, y }), half = this.textWidth(text, c.font) / 2;
      if (p.x < 0 || p.x > this.width || p.y < this.insets.top + 8 || p.y > this.height - 14) continue;
      // A little to the side is fine; cut off or across the course is not.
      const spot = [0, 14, -14, 28, -28, 42, -42].map((d) => p.x + d).find((sx) => sx - half > 6 && sx + half < this.width - 6 && taken.every((t) => sx + half < t[0] || sx - half > t[2] || p.y + 7 < t[1] || p.y - 7 > t[3])
        && [-9, 0, 6].every((dy) => [-1, -0.5, 0, 0.5, 1].every((k) => groundAt(course!, x + (sx + k * (half + 5) - p.x) / this.camera.zoom, y + dy / this.camera.zoom) === WATER)));
      if (spot === undefined) continue;
      c.fillText(text, spot, p.y);
      taken.push([spot - half - 4, p.y - 8, spot + half + 4, p.y + 8]);
    }
    c.restore();
  }

  /** Other cities right next to the cup would only be in the way. */
  private onGreen(i: number, scene: Scene) {
    const { cities } = this.course!, cup = cities[this.hole!.to];
    return scene.flag && Math.hypot(cities[i][2] - cup[2], cities[i][3] - cup[3]) < CUP_R * 2.6;
  }

  private townDots(scene: Scene, at: (p: Point) => Point, s: number) {
    if (scene.towns === "none") return;
    const { context: c, course, hole } = this;
    course!.cities.forEach((city, i) => {
      if (i === hole!.from || (i === hole!.to && scene.flag) || this.onGreen(i, scene)) return;
      const p = at({ x: city[2], y: city[3] });
      circle(c, p.x, p.y, (city[5] ? 3.6 : 3) * s);
      c.fillStyle = "#ffffff";
      c.fill();
      c.lineWidth = 1.5 * s;
      c.strokeStyle = "rgba(18,56,54,.85)";
      c.stroke();
    });
  }

  private textWidth(text: string, font: string): number {
    const key = `${font}|${text}`;
    let width = this.widths.get(key);
    if (width === undefined) { this.context.font = font; width = this.context.measureText(text).width; this.widths.set(key, width); }
    return width;
  }

  /** The names that fit without covering each other, the two of this hole first. */
  private townNames(scene: Scene, at: (p: Point) => Point, s: number, zoom: number, ball: Point | null) {
    const { context: c, course, hole } = this, taken: Box[] = [];
    const small = `600 ${zoom > 1.9 ? 13 : 11.5}px ${this.options.font}`, large = `700 ${zoom > 1.9 ? 15.5 : 14}px ${this.options.font}`;
    const free = (box: Box) => taken.every((t) => box[2] < t[0] || box[0] > t[2] || box[3] < t[1] || box[1] > t[3]);
    course!.cities.forEach((city) => { const p = at({ x: city[2], y: city[3] }); if (scene.towns !== "none") taken.push([p.x - 3, p.y - 3, p.x + 3, p.y + 3]); });
    if (ball) taken.push([ball.x - 9, ball.y - 9, ball.x + 9, ball.y + 9]);
    const cup = at({ x: course!.cities[hole!.to][2], y: course!.cities[hole!.to][3] });
    if (scene.flag) taken.push([cup.x - 3, cup.y - 38 * s, cup.x + 26 * s, cup.y - 13 * s]);
    const order = [hole!.to, hole!.from, ...course!.cities.keys()].filter((i, k, all) => all.indexOf(i) === k);
    for (const i of order) {
      const strong = i === hole!.to || i === hole!.from;
      if (i === hole!.to ? !scene.flag : !strong && scene.towns !== "names") continue;
      if (i === hole!.from && scene.aim) continue;
      if (!strong && this.onGreen(i, scene)) continue;
      const city = course!.cities[i], p = at({ x: city[2], y: city[3] });
      if (p.x < 2 || p.x > this.width - 2 || p.y < this.insets.top - 4 || p.y > this.height - this.insets.bottom + 40) continue;
      const text = this.options.cityName(city), font = strong ? large : small, w = this.textWidth(text, font) / 2 + 3, gap = i === hole!.to ? CUP_R * zoom + 13 : i === hole!.from ? 10 * s + 11 : 12;
      const spots: [number, number][] = [[p.x, p.y + gap], [p.x - w - gap * 0.7, p.y], [p.x + w + gap * 0.7, p.y], [p.x, p.y - gap]];
      const spot = spots.find(([x, y]) => x - w > 4 && x + w < this.width - 4 && y > this.insets.top + 6 && free([x - w, y - 8, x + w, y + 8])) ?? (strong ? spots[0] : null);
      if (!spot) continue;
      const x = clamp(spot[0], w + 5, this.width - w - 5);
      taken.push([x - w, spot[1] - 8, x + w, spot[1] + 8]);
      drawLabel(c, text, x, spot[1], font, strong);
    }
    this.labels = taken;
  }
}
