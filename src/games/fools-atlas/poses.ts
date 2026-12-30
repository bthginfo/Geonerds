import type { CompassMark, Scene, TextMark } from "./scene";
import { drawLine, type Point, type Turn } from "./plane";

/**
 * How every part of a page stands while a prank springs back: `t` runs from 0 (as the
 * prankster left it) to 1 (as it should be). The same function draws the still page, so
 * an animation can neither start nor end anywhere else than the picture itself.
 */
export interface Pose { transform?: string; opacity?: number; d?: string }
export type Poses = Map<string, Pose>;

const TAU = Math.PI * 2;
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
/** Runs past the goal and swings back, ending exactly at 1. */
const swing = (t: number) => { const x = clamp(t); return x === 1 ? 1 : 1 - Math.exp(-5.2 * x) * Math.cos(x * TAU * 1.6) * (1 - x * x * x); };
const part = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const r = (value: number) => +value.toFixed(2);

const place = ([x, y]: Point, { turn = 0, sx = 1, sy = sx }: { turn?: number; sx?: number; sy?: number } = {}) =>
  `translate(${r(x)} ${r(y)})${turn ? ` rotate(${r(turn)})` : ""}${sx !== 1 || sy !== 1 ? ` scale(${+sx.toFixed(3)} ${+sy.toFixed(3)})` : ""}`;

/** On the way from a to b along a bow; `height` is its rise in relation to the distance. */
function bow(a: Point, b: Point, t: number, height: number): Point {
  const dx = b[0] - a[0], dy = b[1] - a[1], lift = Math.sin(Math.PI * t) * height;
  return [mix(a[0], b[0], t) + dy * lift, mix(a[1], b[1], t) - dx * lift];
}

/** Turns, stretches and moves about a pivot. */
const about = ([px, py]: Point, { dx = 0, dy = 0, turn = 0, sx = 1, sy = sx }: { dx?: number; dy?: number; turn?: number; sx?: number; sy?: number }) =>
  `translate(${r(px + dx)} ${r(py + dy)}) rotate(${r(turn)}) scale(${+sx.toFixed(4)} ${+sy.toFixed(4)}) translate(${r(-px)} ${r(-py)})`;

const matrix = ({ a, b, c, d, e, f }: Turn) => `matrix(${[a, b, c, d, e, f].map((n) => +n.toFixed(4)).join(" ")})`;

/** Where the letters of the compass stand: angle from north, clockwise. */
export function letterSpot({ at, radius }: Pick<CompassMark, "at" | "radius">, angle: number): Point {
  const reach = radius * 0.8, rad = (angle * Math.PI) / 180;
  return [at[0] + Math.sin(rad) * reach, at[1] - Math.cos(rad) * reach];
}

/** Milliseconds the return takes. */
export const DURATION: Record<string, number> = { names: 900, flipped: 1000, size: 1000, missing: 1000, twin: 850, moved: 1100, island: 1500, capital: 900, flags: 900, seas: 1000, line: 1000, compass: 1100, title: 800 };

/** Poses of all parts; `at(i)` says how far prank i is on its way back. */
export function posesOf(scene: Scene, at: (prank: number) => number): Poses {
  const poses: Poses = new Map(), time = (by: number) => (by < 0 ? 1 : clamp(at(by)));
  const kind = (by: number) => scene.pranks[by]?.kind;

  for (const actor of scene.actors) {
    const t = time(actor.by), id = `land:${actor.land.code}:${actor.copy ? "copy" : "own"}`, wrong = actor.turn.wrong;
    const prank = scene.pranks[actor.by];
    if (t === 0) { poses.set(id, { transform: matrix(wrong), opacity: actor.shown.wrong ? 1 : 0 }); continue; }
    if (t === 1) { poses.set(id, { transform: "", opacity: actor.shown.right ? 1 : 0 }); continue; }
    if (prank.kind === "flipped") {
      // What a half turn or a mirror leaves where it is.
      const pivot: Point = [wrong.e / 2, prank.how === "mirrored" ? actor.land.centre[1] : wrong.f / 2];
      if (prank.how === "mirrored") { const e = swing(t), sx = mix(-1, 1, e); poses.set(id, { transform: about(pivot, { sx, sy: 1 + 0.1 * Math.sin(Math.PI * smooth(t)) }) }); }
      else poses.set(id, { transform: about(pivot, { turn: 180 * (1 - swing(t)) }) });
    } else if (prank.kind === "size") {
      const from = wrong.a, e = swing(t), shake = Math.sin(t * TAU * 7) * 0.05 * (1 - t);
      poses.set(id, { transform: about(actor.land.centre, { sx: mix(from, 1, e) * (1 + shake), sy: mix(from, 1, e) * (1 - shake) }) });
    } else if (prank.kind === "missing") {
      const e = swing(part(t, 0.12, 1));
      poses.set(id, { transform: about(actor.land.centre, { sx: e, sy: e }), opacity: t < 0.12 ? 0 : 1 });
    } else {
      // Away and back again: two hops for a stray country, one long glide for a copy.
      const e = smooth(t), hop = prank.kind === "moved" ? Math.abs(Math.sin(e * TAU)) * 16 * (1 - e * 0.5) : Math.sin(e * Math.PI) * 20;
      const squash = prank.kind === "moved" ? 1 + 0.12 * Math.sin(part(t, 0.86, 1) * Math.PI) : mix(1, 0.86, e);
      poses.set(id, { transform: about(actor.land.centre, { dx: wrong.e * (1 - e), dy: wrong.f * (1 - e) - hop, turn: Math.sin(e * TAU * 2) * 5 * (1 - e), sx: squash, sy: prank.kind === "moved" ? 2 - squash : squash }), opacity: actor.copy ? 1 - part(t, 0.86, 1) : 1 });
    }
  }

  const text = (mark: TextMark, id: string) => {
    const t = time(mark.by), from = mark.at.wrong, to = mark.at.right, k = kind(mark.by);
    const swapped = mark.lines.wrong.join() !== mark.lines.right.join();
    if (swapped) {
      const out = 1 - smooth(part(t, 0.3, 0.55)), into = smooth(part(t, 0.45, 0.75));
      poses.set(`${id}:was`, { opacity: out });
      poses.set(`${id}:is`, { opacity: into });
    }
    const shown = t === 0 ? mark.shown.wrong : t === 1 ? mark.shown.right : true, opacity = shown ? (mark.shown.wrong ? (mark.shown.right ? 1 : 1 - part(t, 0.8, 1)) : part(t, 0.55, 0.8)) : 0;
    if (t === 0 || t === 1) { poses.set(id, { transform: place(t ? to : from, { turn: t ? mark.angle.right : mark.angle.wrong }), opacity }); return; }
    const e = smooth(t), still = from[0] === to[0] && from[1] === to[1];
    if (k === "seas") poses.set(id, { transform: place([bow(from, to, e, 0.18)[0], bow(from, to, e, 0.18)[1] + Math.sin(t * TAU * 3) * 5 * (1 - t)], { turn: Math.cos(t * TAU * 3) * 9 * Math.sin(Math.PI * t) }), opacity });
    else if (k === "names" || k === "capital") poses.set(id, { transform: place(still ? to : bow(from, to, e, 0.32), { turn: Math.sin(t * TAU) * 10 * (1 - t), sx: 1 + 0.22 * Math.sin(Math.PI * e) }), opacity });
    else if (k === "moved" || k === "twin") poses.set(id, { transform: place([mix(from[0], to[0], e), mix(from[1], to[1], e) - (k === "moved" ? Math.abs(Math.sin(e * TAU)) * 16 * (1 - e * 0.5) : Math.sin(e * Math.PI) * 20)]), opacity });
    else poses.set(id, { transform: place([mix(from[0], to[0], swing(t)), mix(from[1], to[1], swing(t))], { turn: mix(mark.angle.wrong, mark.angle.right, e) }), opacity });
  };
  scene.names.forEach((mark, i) => text(mark, `name:${mark.code}:${i}`));
  scene.seas.forEach((mark) => text(mark, `sea:${mark.id}`));

  for (const mark of scene.capitals) {
    const t = time(mark.by), e = smooth(t), { wrong, right } = mark.star, hop = kind(mark.by) === "capital" ? 0.32 : 0;
    text(mark, `capital:${mark.code}`);
    poses.set(`star:${mark.code}`, { transform: place(t === 0 ? wrong : t === 1 ? right : bow(wrong, right, e, hop), { turn: t > 0 && t < 1 ? 360 * e : 0, sx: 1 + 0.5 * Math.sin(Math.PI * e) * (hop ? 1 : 0) }), opacity: (t === 0 ? mark.shown.wrong : true) ? (mark.shown.wrong ? 1 : part(t, 0.55, 0.8)) : 0 });
  }

  for (const mark of scene.flags) {
    const t = time(mark.by), e = smooth(t), { wrong, right } = mark.at, swap = kind(mark.by) === "flags";
    poses.set(`flag:${mark.code}`, { transform: place(t === 0 ? wrong : t === 1 ? right : bow(wrong, right, e, swap ? 0.32 : 0), swap && t > 0 && t < 1 ? { sx: Math.cos(e * TAU) * (1 + 0.4 * Math.sin(Math.PI * e)), sy: 1 + 0.4 * Math.sin(Math.PI * e), turn: Math.sin(t * TAU * 2) * 8 * (1 - t) } : {}), opacity: (t === 0 ? mark.shown.wrong : true) ? (mark.shown.wrong ? 1 : part(t, 0.55, 0.8)) : 0 });
  }

  for (const mark of scene.lines) {
    const t = time(mark.by), e = t === 0 || t === 1 ? t : swing(t);
    text(mark, `line:${mark.id}`);
    const path = mark.path.right.map(([x, y], i): Point => {
      const [wx, wy] = mark.path.wrong[i], twang = t > 0 && t < 1 ? Math.sin((i / 80) * TAU * 6) * Math.sin(t * TAU * 6) * 5 * (1 - t) : 0;
      return [mix(wx, x, e), mix(wy, y, e) + twang];
    });
    poses.set(`path:${mark.id}`, { d: drawLine(path) });
  }

  {
    const mark = scene.compass, t = time(mark.by), prank = scene.pranks[mark.by], crossed = prank?.kind === "compass" && prank.how === "eastwest";
    const spin = t > 0 && t < 1 ? 360 * (1 - swing(t)) : 0, angle = crossed ? (t < 1 ? spin : 0) : mix(mark.angle.wrong, 0, t === 0 || t === 1 ? t : swing(t)) + spin;
    poses.set("rose", { transform: place(mark.at, { turn: angle }) });
    mark.letters.right.forEach((_, i) => {
      // Crossed letters change places along the rim of the rose.
      const own = i * 90, off = crossed && i % 2 ? 180 * (1 - (t === 0 || t === 1 ? t : swing(t))) : 0;
      poses.set(`letter:${i}`, { transform: place(letterSpot(mark, own + off + angle)) });
    });
  }

  {
    const t = time(scene.title.by), flip = t > 0 && t < 1 ? Math.abs(Math.cos(Math.PI * smooth(t))) : 1;
    poses.set("title", { transform: `scaleY(${+flip.toFixed(3)})` });
    poses.set("title:was", { opacity: t < 0.5 ? 1 : 0 });
    poses.set("title:is", { opacity: t < 0.5 ? 0 : 1 });
  }

  for (const mark of scene.islands) {
    const t = time(mark.by), { width } = scene.ground.size;
    // The island turns over, is a paper fish and swims off the page.
    const over = part(t, 0, 0.3), swim = part(t, 0.34, 1), left = mark.at[0] < width / 2, away = (left ? -1 : 1) * (left ? mark.at[0] + 70 : width - mark.at[0] + 70) * swim * swim;
    const at: Point = [mark.at[0] + away, mark.at[1] - Math.sin(swim * TAU * 1.5) * 9];
    poses.set(`island:${mark.id}`, { transform: about(mark.at, { sx: t === 0 ? 1 : Math.max(0, Math.cos(over * Math.PI)) }), opacity: over < 0.5 ? 1 : 0 });
    poses.set(`swimmer:${mark.id}`, { transform: place(at, { sx: (left ? -1 : 1) * Math.max(0.001, -Math.cos(over * Math.PI)) * (scene.font / 12) * 0.5, sy: (scene.font / 12) * 0.5, turn: Math.sin(swim * TAU * 4) * 7 }), opacity: over < 0.5 || t === 1 ? 0 : 1 });
    poses.set(`islandname:${mark.id}`, { transform: place(mark.nameAt, { sy: 1 - part(t, 0.1, 0.35), sx: 1 }), opacity: t >= 0.35 ? 0 : 1 });
  }
  return poses;
}
