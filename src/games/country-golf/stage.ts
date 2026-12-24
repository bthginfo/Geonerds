import { GolfPainter, type Aim, type Insets, type PainterOptions } from "./painter";
import { compass, type Compass, type HoleEvent, type HolePlay } from "./play";
import type { Point } from "./physics";
import type { FlagArt } from "./sprites";

/** Pulling back less than this many pixels takes the stroke back. */
const DEAD = 14;
const OVERVIEW_SECONDS = 1.25;
/** Room for the name of the country under the first view, in pixels. */
const TITLE = 78;

export type StageEvent = HoleEvent | "begin" | "strike" | "aim" | "view";

/** Runs the picture: turns fingers and keys into strokes, moves the camera and draws every frame. */
export class GolfStage {
  readonly painter: GolfPainter;
  play: HolePlay | null = null;
  /** Seconds the whole country is still shown for. */
  private intro = 0;
  /** The player asked for the whole country. */
  wide = false;
  /** Shows a finger that pulls the ball back until the first stroke. */
  teach = false;
  /** Stroke set up with the keys: angle in radians, power from 0 to 1. */
  aim: { angle: number; power: number } | null = null;
  private drag: { id: number; from: Point; to: Point } | null = null;
  private held = new Map<string, number>();
  private fine = false;
  private told = "";
  private frameId = 0;
  private running = false;
  /** The player waits for the next course: getting it ready comes first now. */
  urgent = false;
  private before = 0;
  private lesson = 0;
  /** Longest frames of late, for the tests. */
  slowest = 0;

  constructor(private canvas: HTMLCanvasElement, private options: PainterOptions & { on: (event: StageEvent) => void }) {
    this.painter = new GolfPainter(canvas, options);
  }

  start() {
    this.running = true;
    const loop = (now: number) => {
      this.frameId = requestAnimationFrame(loop);
      const dt = this.before ? Math.min(0.05, (now - this.before) / 1000) : 0;
      this.before = now;
      const began = performance.now();
      this.frame(dt);
      this.slowest = Math.max(this.slowest * 0.995, performance.now() - began);
    };
    this.frameId = requestAnimationFrame(loop);
  }

  stop() { cancelAnimationFrame(this.frameId); this.before = 0; this.running = false; this.painter.clear(); }

  /** Resolves as soon as nothing moves that would stutter. */
  async quiet(): Promise<void> {
    while (this.running && !this.urgent && (this.intro > 0 || this.painter.lively || this.drag || this.play?.phase === "roll" || this.play?.phase === "splash")) await new Promise((resolve) => setTimeout(resolve, 60));
  }

  measure(insets: Insets) { return this.painter.measure(insets); }

  /** Puts a hole on the screen, first with the whole country unless motion is reduced. */
  show(play: HolePlay, art: FlagArt | null) {
    this.play = play;
    this.drag = null; this.aim = null; this.wide = false; this.lesson = 0;
    this.painter.show(play.course, play.hole, art);
    this.painter.look(this.painter.overview(play.course, this.options.still ? 0 : TITLE));
    this.intro = this.options.still ? 0 : OVERVIEW_SECONDS;
    if (!this.intro) this.begin();
  }

  get touring() { return this.intro > 0; }

  private begin() {
    this.intro = 0;
    this.frameBall(0.95);
    this.options.on("begin");
  }

  /** The size on screen has changed. */
  reframe() {
    if (this.play && this.intro) this.painter.look(this.painter.overview(this.play.course, TITLE)); else if (this.play?.phase !== "done") this.frameBall(0.3);
  }

  /** Brings ball and flag, or a good part of the country, into view. */
  frameBall(seconds: number) {
    const { play, painter } = this;
    if (play) painter.look(this.wide ? painter.overview(play.course) : painter.closeUp(play.course, play.ball, play.flag ? play.cup : null), seconds);
  }

  /** The whole hole once it is over. */
  frameHole(seconds: number) {
    const { play, painter } = this;
    if (play) painter.look(painter.around(play.course, [play.tee, play.cup, play.ball]), seconds);
  }

  toggleWide() { this.wide = !this.wide; this.frameBall(0.5); this.options.on("view"); }

  // ── Fingers and mouse ───────────────────────────────────────────────

  down(id: number, x: number, y: number) {
    if (this.drag || !this.play) return;
    if (this.intro) this.begin();
    if (this.play.phase === "done") return;
    this.aim = null;
    this.drag = { id, from: { x, y }, to: { x, y } };
    this.options.on("aim");
  }

  move(id: number, x: number, y: number) { if (this.drag?.id === id) this.drag.to = { x, y }; }

  up(id: number) {
    if (this.drag?.id !== id) return;
    const pull = this.pull();
    this.drop(id);
    if (pull && this.play?.phase === "aim") this.strike(pull.dx, pull.dy, pull.power);
  }

  drop(id: number) { if (this.drag?.id === id) { this.drag = null; this.options.on("aim"); } }

  get pulling() { return this.drag !== null; }

  /** Whether the whole country looks any different from the view at the ball. */
  get zoomable() { const { play, painter } = this; return Boolean(play) && painter.closeUp(play!.course, play!.ball, play!.flag ? play!.cup : null).zoom > painter.overview(play!.course).zoom * 1.12; }

  /** The stroke the finger asks for. */
  private pull(): { dx: number; dy: number; power: number } | null {
    if (!this.drag) return null;
    const { from, to } = this.drag, dx = from.x - to.x, dy = from.y - to.y, length = Math.hypot(dx, dy), full = Math.max(120, Math.min(210, Math.min(this.painter.width, this.painter.height) * 0.38));
    return length <= DEAD ? null : { dx: dx / length, dy: dy / length, power: Math.max(0.04, Math.min(1, (length - DEAD) / (full - DEAD))) };
  }

  strike(dx: number, dy: number, power: number): boolean {
    if (!this.play?.strike(dx, dy, power)) return false;
    this.aim = null;
    this.teach = false;
    this.painter.strike(this.play.lie, dx, dy, power);
    this.options.on("strike");
    return true;
  }

  // ── Keys ────────────────────────────────────────────────────────────

  /** True if the key belongs to the game. */
  key(key: string, down: boolean, shift: boolean): boolean {
    this.fine = shift;
    const turn = key === "ArrowLeft" || key === "ArrowRight" || key === "ArrowUp" || key === "ArrowDown";
    if (!down) { this.held.delete(key); return turn; }
    const { play } = this;
    if (!play || play.phase === "done") return false;
    if (this.intro) this.begin();
    if (key === "Escape") { const had = Boolean(this.aim || this.drag); this.aim = null; this.drag = null; this.options.on("aim"); return had; }
    if (play.phase !== "aim") return turn || key === " " || key === "Enter";
    if (!turn && key !== " " && key !== "Enter") return false;
    if (!this.aim) {
      const { x, y } = this.goal();
      this.aim = { angle: Math.atan2(y - play.ball.y, x - play.ball.x), power: 0.5 };
      this.tellAim();
      if (!turn) return true;
    } else if (!turn) {
      const { angle, power } = this.aim;
      this.strike(Math.cos(angle), Math.sin(angle), power);
      return true;
    }
    if (!this.held.has(key)) { this.held.set(key, 0); this.turn(key, shift ? 0.005 : 0.018, shift ? 0.005 : 0.02); }
    return true;
  }

  releaseKeys() { this.held.clear(); }

  private turn(key: string, angle: number, power: number) {
    if (!this.aim) return;
    if (key === "ArrowLeft") this.aim.angle -= angle;
    else if (key === "ArrowRight") this.aim.angle += angle;
    else this.aim.power = Math.max(0.04, Math.min(1, this.aim.power + (key === "ArrowUp" ? power : -power)));
    this.tellAim();
  }

  private tellAim() {
    const words = this.aim ? `${Math.round(this.aim.power * 100)}${compass(Math.cos(this.aim.angle), Math.sin(this.aim.angle))}` : "";
    if (words !== this.told) { this.told = words; this.options.on("aim"); }
  }

  get aimWords(): { power: number; to: Compass } | null { return this.aim && { power: Math.round(this.aim.power * 100), to: compass(Math.cos(this.aim.angle), Math.sin(this.aim.angle)) }; }

  /** Where a first aim points: to the flag, or just inland. */
  private goal(): Point {
    const { play } = this;
    if (play!.flag) return play!.cup;
    const [left, top, right, bottom] = play!.course.view;
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  }

  // ── Every frame ─────────────────────────────────────────────────────

  frame(dt: number) {
    const { play, painter } = this;
    if (!play) { painter.draw({ ball: null, aim: null, flag: false, towns: "none", over: false, finger: null }, dt); return; }
    if (this.intro) { this.intro = Math.max(0, this.intro - dt); if (!this.intro) this.begin(); }
    for (const [key, since] of this.held) { this.held.set(key, since + dt); if (since > 0.22) this.turn(key, (this.fine ? 0.22 : Math.min(1.9, 0.5 + since)) * dt, (this.fine ? 0.12 : 0.5) * dt); }

    if (play.phase === "roll" || play.phase === "splash") {
      const from = { x: play.ball.x, y: play.ball.y };
      for (const event of play.step(dt)) {
        if (event === "water") painter.splash(play.ball);
        if (event === "back") painter.place(play.ball);
        if (event === "cup") painter.holed(from, play.strokes === 1 ? 2 : play.strokes <= play.par ? 1 : 0);
        if (event === "rest" || event === "back") this.frameBall(0.6);
        this.options.on(event);
      }
      if (play.phase === "roll") { painter.follow(play.ball, dt); painter.rolling(play.ball); }
    }
    const pull = play.phase === "aim" ? this.pull() ?? (this.aim && { dx: Math.cos(this.aim.angle), dy: Math.sin(this.aim.angle), power: this.aim.power }) : null;
    let aim: Aim | null = pull && { ...pull, path: play.preview(pull.dx, pull.dy, pull.power) }, finger: { from: Point; to: Point; press: number } | null = null;
    if (this.teach && !this.drag && !this.aim && play.phase === "aim" && !this.intro && !painter.travelling) {
      const show = this.demonstrate(play, dt);
      aim = show.aim; finger = show.finger;
    }
    const over = play.phase === "done";
    painter.draw({
      ball: play.phase === "splash" || play.holed ? null : play.ball, aim, finger, flag: play.flag, over,
      towns: over || play.level === "easy" ? "names" : play.level === "medium" ? "dots" : "none",
    }, dt);
  }

  /** The finger of the first hole: presses, pulls back, holds, lets go. */
  private demonstrate(play: HolePlay, dt: number) {
    const t = this.options.still ? 1.6 : (this.lesson = (this.lesson + dt) % 3), goal = this.goal(), length = Math.hypot(goal.x - play.ball.x, goal.y - play.ball.y) || 1;
    const dx = (goal.x - play.ball.x) / length, dy = (goal.y - play.ball.y) / length, pulled = t < 0.4 ? 0 : t < 1.4 ? 1 - (1 - (t - 0.4)) ** 3 : 1, alpha = Math.min(1, t / 0.3, Math.max(0, (2.6 - t) / 0.3));
    // It may start anywhere, so it is shown where thumbs are: low in the middle.
    const room = this.painter.free(34), far = 96 * pulled, power = 0.55 * pulled;
    const from = { x: (room.left + room.right) / 2 + dx * 48, y: Math.min(room.bottom - Math.max(0, -dy * 48), room.top + (room.bottom - room.top) * 0.78) };
    return { finger: alpha > 0 ? { from, to: { x: from.x - dx * far, y: from.y - dy * far }, press: alpha } : null, aim: power > 0.05 && alpha > 0 ? { dx, dy, power, path: play.preview(dx, dy, power), alpha: alpha * 0.85 } : null };
  }
}

const flags = new Map<string, Promise<HTMLImageElement | null>>();
/** A flag that cannot be loaded is no reason to stop: a plain one waves instead. */
export function loadFlag(code: string): Promise<HTMLImageElement | null> {
  let flag = flags.get(code);
  if (!flag) {
    flag = new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => { flags.delete(code); resolve(null); };
      image.src = `/flags-true/${code.toLowerCase()}.svg`;
    });
    flags.set(code, flag);
  }
  return flag;
}
