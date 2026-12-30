import { createSeededRandom } from "@/lib/random";
import { FLOWER_KINDS, LEAF_TONES, paintFlower, paintLeaf, paintUmbel, type FlowerKind } from "./flowers";
import { hoopMiddle, hoopPoint, type Hoop } from "./hoop";

/** The wreath: birch leaves all around and one flower for every hour of the day. */

export const HOURS = 24;
const TAU = Math.PI * 2;
const STAGES = 9;
/** Hour angle of a flower in radians: they stand in the middle of their hours, noon between the first and the last. */
export const flowerHour = (index: number) => -Math.PI + ((index + 0.5) / HOURS) * TAU;

const ORDER: readonly FlowerKind[] = ["daisy", "bellflower", "buttercup", "clover", "daisy", "cornflower", "buttercup", "cranesbill", "daisy", "clover", "bellflower", "buttercup", "daisy", "cornflower", "clover", "daisy", "cranesbill", "buttercup", "bellflower", "daisy", "cornflower", "buttercup", "clover", "cranesbill"];
/** Radius of each kind in radii of the wreath. */
const SIZE: Record<FlowerKind, number> = { daisy: 0.158, cornflower: 0.15, buttercup: 0.132, clover: 0.128, cranesbill: 0.146, bellflower: 0.14 };

interface Leaf { hour: number; away: number; turn: number; long: number; tone: number; front: boolean }
interface Sprig { hour: number; away: number; turn: number; size: number }

/** Fixed: the wreath is the same in every run, like a thing you know. */
const { leaves, sprigs, turns } = (() => {
  const random = createSeededRandom("midsummer-wreath"), between = (a: number, b: number) => a + random() * (b - a);
  const leaves: Leaf[] = [];
  const ring = (count: number, away: number, turn: number, long: number, front: boolean) => {
    for (let index = 0; index < count; index++) leaves.push({
      hour: ((index + between(-0.3, 0.3)) / count) * TAU, away: away + between(-0.018, 0.018), turn: turn + between(-0.28, 0.28),
      long: long * between(0.86, 1.14), tone: Math.floor(random() * LEAF_TONES.length), front,
    });
  };
  ring(34, 0.045, -0.95, 0.25, false);
  ring(30, -0.045, 0.95, 0.23, false);
  ring(30, 0.02, -0.42, 0.25, true);
  ring(28, -0.02, 0.42, 0.24, true);
  const sprigs = Array.from({ length: 14 }, (_, index): Sprig => ({ hour: ((index + between(-0.25, 0.25)) / 14) * TAU, away: index % 2 ? 0.08 : -0.07, turn: index % 2 ? between(-1.3, -0.95) : between(0.95, 1.3), size: between(0.115, 0.14) }));
  return { leaves, sprigs, turns: Array.from({ length: HOURS }, () => between(-0.5, 0.5)) };
})();

/** A part of the wreath, painted once at the size it is needed: its cell on the common sheet, and half its width in radii. */
interface Picture { x: number; y: number; size: number; half: number }
export interface WreathPictures { radius: number; sheet: HTMLCanvasElement; leaf: { day: Picture; night: Picture }[]; flower: Record<FlowerKind, { open: Picture[]; night: Picture }>; sprig: { day: Picture; night: Picture } }
type Paint = (ctx: CanvasRenderingContext2D) => void;

/** Room for the soft shadow around a part, in radii of the wreath. */
const SHADOW = 0.03;

/** Paints all parts on one sheet: a graphics chip draws many parts of one picture much faster than many pictures. */
export function makeWreathPictures(radius: number, scale: number): WreathPictures {
  const px = radius * scale, jobs: { picture: Picture; half: number; paint: Paint; night: boolean }[] = [];
  const add = (half: number, paint: Paint, night = false) => {
    const picture = { x: 0, y: 0, size: Math.max(2, Math.ceil((half + SHADOW) * px * 2)), half: half + SHADOW };
    jobs.push({ picture, half, paint, night });
    return picture;
  };
  const both = (half: number, paint: Paint) => ({ day: add(half, paint), night: add(half, paint, true) });
  const centred = (paint: Paint): Paint => (ctx) => { ctx.translate(-0.9, 0); ctx.scale(1.75, 1.75); paint(ctx); };
  const leaf = LEAF_TONES.map((tone) => both(0.15, centred((ctx) => paintLeaf(ctx, tone))));
  const flower = Object.fromEntries(FLOWER_KINDS.map((kind) => {
    const half = SIZE[kind] * 1.08, paint = (open: number): Paint => (ctx) => { ctx.scale(1 / 1.08, 1 / 1.08); paintFlower(ctx, kind, open); };
    return [kind, { open: Array.from({ length: STAGES }, (_, stage) => add(half, paint(stage / (STAGES - 1)))), night: add(half, paint(0), true) }];
  })) as WreathPictures["flower"];
  const sprig = both(0.13, (ctx) => { ctx.scale(0.95, 0.95); paintUmbel(ctx); });

  const cell = Math.max(...jobs.map(({ picture }) => picture.size)) + 2, columns = Math.ceil(Math.sqrt(jobs.length));
  const sheet = document.createElement("canvas"), part = document.createElement("canvas");
  sheet.width = columns * cell;
  sheet.height = Math.ceil(jobs.length / columns) * cell;
  const out = sheet.getContext("2d"), ctx = part.getContext("2d");
  if (out && ctx) jobs.forEach(({ picture, half, paint, night }, index) => {
    const { size } = picture;
    picture.x = (index % columns) * cell + 1;
    picture.y = Math.floor(index / columns) * cell + 1;
    // A new size also empties it.
    part.width = part.height = size;
    ctx.setTransform(half * px, 0, 0, half * px, size / 2, size / 2);
    paint(ctx);
    if (night) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-atop";
      ctx.fillStyle = "rgba(66,80,168,0.52)";
      ctx.fillRect(0, 0, size, size);
    }
    out.save();
    out.beginPath();
    out.rect(picture.x, picture.y, size, size);
    out.clip();
    // The parts lie at every angle, so their shadow must not point anywhere.
    out.shadowColor = night ? "rgba(16,24,72,0.45)" : "rgba(16,52,44,0.42)";
    out.shadowBlur = SHADOW * px * 1.1;
    out.drawImage(part, picture.x, picture.y);
    out.restore();
  });
  part.width = 0;
  return { radius, sheet, leaf, flower, sprig };
}

/** The ring of willow twigs that holds everything; it only shows where the leaves leave a gap. */
function drawTwigs(ctx: CanvasRenderingContext2D, hoop: Hoop, R: number, lit: (hour: number) => number) {
  const PARTS = 24;
  ctx.lineCap = "round";
  for (const [away, width, day, night] of [[0.022, 0.05, "#5c7a3a", "#2f4a62"], [-0.024, 0.05, "#7a6a3c", "#38486a"], [0, 0.03, "#8fa455", "#48607c"]] as const) for (let part = 0; part < PARTS; part++) {
    const from = (part / PARTS) * TAU;
    ctx.beginPath();
    for (let step = 0; step <= 4; step++) {
      const hour = from + (step / 4) * (TAU / PARTS), { x, y } = hoopPoint(hoop, hour), out = 1 + away * Math.cos(hour * 9);
      ctx.lineTo(x * out * R, (y - hoopMiddle(hoop)) * out * R + hoopMiddle(hoop) * R);
    }
    ctx.lineWidth = width * R;
    ctx.strokeStyle = lit(from + TAU / PARTS / 2) > 0.5 ? day : night;
    ctx.stroke();
  }
}

/** Everything the wreath covers, counted from the horizon below its middle, in radii. */
export const wreathBox = (hoop: Hoop) => ({ left: -1.3, top: hoopMiddle(hoop) - hoop.slope - 0.3, width: 2.6, height: hoop.slope * 2 + 0.6 });

export interface WreathLight {
  /** Light on the leaves at an hour angle, 0 to 1. */
  lit: (hour: number) => number;
  /** How far each of the 24 flowers is open, 0 to 1. */
  open: ArrayLike<number>;
}

/** Draws the wreath with its horizon at y = 0 and its middle at x = 0, in pixels of the wreath's radius. */
export function drawWreath(ctx: CanvasRenderingContext2D, pictures: WreathPictures, hoop: Hoop, light: WreathLight) {
  const R = pictures.radius, tipped = Math.sqrt(Math.max(0, 1 - hoop.slope * hoop.slope));
  /** Runs a drawing at a place on the wreath, turned along it. The midnight side is nearer when the hoop is tipped over. */
  const at = (hour: number, away: number, turn: number, draw: () => void) => {
    const point = hoopPoint(hoop, hour), nearness = 1 - tipped * 0.13 * Math.cos(hour) - tipped * 0.06;
    const dx = hoop.way * Math.cos(hour), dy = hoop.slope * Math.sin(hour), long = Math.hypot(dx, dy) || 1;
    ctx.save();
    ctx.translate((point.x + (dy / long) * away) * R, (point.y - (dx / long) * away) * R);
    ctx.rotate(Math.atan2(dy, dx) + turn);
    ctx.scale(nearness, nearness);
    draw();
    ctx.restore();
  };
  const show = ({ x, y, size, half }: Picture, factor = 1) => { const px = half * R * factor; ctx.drawImage(pictures.sheet, x, y, size, size, -px, -px, px * 2, px * 2); };
  const lightUp = (day: Picture, night: Picture, lit: number, size: number) => {
    if (lit < 1) show(night, size);
    if (lit <= 0) return;
    ctx.globalAlpha = lit;
    show(day, size);
    ctx.globalAlpha = 1;
  };
  const drawLeaves = (front: boolean) => {
    for (const leaf of leaves) if (leaf.front === front) at(leaf.hour, leaf.away, leaf.turn, () => {
      ctx.translate(leaf.long * R * 0.4, 0);
      lightUp(pictures.leaf[leaf.tone].day, pictures.leaf[leaf.tone].night, light.lit(leaf.hour), leaf.long / 0.25);
    });
  };
  drawTwigs(ctx, hoop, R, light.lit);
  drawLeaves(false);
  for (const sprig of sprigs) at(sprig.hour, sprig.away, sprig.turn, () => { ctx.translate(sprig.size * R * 0.7, 0); lightUp(pictures.sprig.day, pictures.sprig.night, light.lit(sprig.hour), sprig.size / 0.13); });
  drawLeaves(true);
  // From noon down to midnight: the near side lies on top.
  for (let step = 0; step < HOURS; step++) {
    const index = step % 2 ? HOURS / 2 - 1 - (step - 1) / 2 : HOURS / 2 + step / 2;
    const kind = ORDER[index], { open, night } = pictures.flower[kind], bloom = Math.min(1, Math.max(0, light.open[index]));
    at(flowerHour(index), index % 2 ? 0.012 : -0.012, turns[index], () => {
      if (bloom <= 0.02) show(night);
      else show(open[Math.max(1, Math.round(bloom * (STAGES - 1)))], 0.9 + 0.1 * bloom);
    });
  }
}
