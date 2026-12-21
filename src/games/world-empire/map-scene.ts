import { geoAzimuthalEqualArea, geoGraticule10, geoNaturalEarth1, geoPath, type GeoProjection } from "d3-geo";
import { getCountryByCcn3 } from "@/data/countries";
import type { CountryFeature } from "@/lib/geo";
import { PLAYER } from "./engine";
import { anchorOf, empireMap, type MapId } from "./maps";
import type { Palette } from "./palette";

/* Projected geometry of one map plus the drawing of its still layer. Units: 1000 across the framed area. */

type Box = [number, number, number, number];
export interface Shape {
  /** Playable country on this map, else null (drawn as plain land). */
  code: string | null;
  full: Path2D;
  /** Thinned outline for views in which the difference is under a pixel. */
  lite: Path2D;
  box: Box;
}
export interface Scene {
  id: MapId;
  shapes: Shape[];
  graticule: Path2D;
  anchors: Record<string, [number, number]>;
  /** Extent of the largest landmass per country. */
  boxes: Record<string, Box>;
  frame: Box;
  bounds: Box;
}
export interface View { k: number; x: number; y: number }

const FRAMES: Record<MapId, { projection: () => GeoProjection; lng: [number, number]; lat: [number, number] }> = {
  europe: { projection: () => geoAzimuthalEqualArea().rotate([-16, -53]).clipAngle(75), lng: [-22, 44], lat: [34.5, 70] },
  africa: { projection: () => geoAzimuthalEqualArea().rotate([-19, -1]).clipAngle(80), lng: [-24, 58], lat: [-35, 37] },
  americas: { projection: () => geoAzimuthalEqualArea().rotate([85, -10]).clipAngle(88), lng: [-128, -36], lat: [-55, 70] },
  asia: { projection: () => geoAzimuthalEqualArea().rotate([-88, -28]).clipAngle(85), lng: [30, 145], lat: [-9, 54] },
  pacific: { projection: () => geoAzimuthalEqualArea().rotate([-148, 12]).clipAngle(85), lng: [97, 188], lat: [-46, 20] },
  world: { projection: () => geoNaturalEarth1().rotate([-11, 0]), lng: [-168, 189], lat: [-55, 78] },
};
/** Where a marker would leave the framed area. */
const ANCHOR_OVERRIDE: Partial<Record<MapId, Record<string, [number, number]>>> = { europe: { RUS: [40, 56.5] } };
const LITE_STEP = 0.8;

function tracePaths(rings: [number, number][][]): { full: Path2D; lite: Path2D } {
  const full = new Path2D();
  const lite = new Path2D();
  const extent = (ring: [number, number][]) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of ring) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return Math.max(x1 - x0, y1 - y0);
  };
  const largest = Math.max(...rings.map(extent));
  for (const ring of rings) {
    ring.forEach(([x, y], i) => (i ? full.lineTo(x, y) : full.moveTo(x, y)));
    full.closePath();
    const size = extent(ring);
    if (size < 1 && size < largest) continue;
    let last: [number, number] | null = null;
    for (const point of ring) {
      if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) < LITE_STEP) continue;
      if (last) lite.lineTo(point[0], point[1]); else lite.moveTo(point[0], point[1]);
      last = point;
    }
    lite.closePath();
  }
  return { full, lite };
}

function boxOf(points: Iterable<[number, number]>): Box {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
  return box;
}
export function joinBoxes(boxes: Box[]): Box {
  return boxOf(boxes.flatMap((b) => [[b[0], b[1]], [b[2], b[3]]] as [number, number][]));
}

const scenes = new Map<MapId, Scene>();
export function buildScene(id: MapId, features: CountryFeature[]): Scene {
  const ready = scenes.get(id);
  if (ready) return ready;
  const { projection: make, lng, lat } = FRAMES[id];
  const projection = make().scale(200).translate([0, 0]);
  const edge: [number, number][] = [];
  for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) edge.push(projection([lng[0] + ((lng[1] - lng[0]) * i) / 20, lat[0] + ((lat[1] - lat[0]) * j) / 20])!);
  const raw = boxOf(edge);
  const factor = 1000 / (raw[2] - raw[0]);
  projection.scale(200 * factor).translate([-raw[0] * factor, -raw[1] * factor]).precision(0.4);
  const frame: Box = [0, 0, 1000, (raw[3] - raw[1]) * factor];

  let rings: [number, number][][] = [];
  const recorder = {
    beginPath() {}, arc() {}, closePath() {},
    moveTo(x: number, y: number) { rings.push([[x, y]]); },
    lineTo(x: number, y: number) { rings[rings.length - 1].push([x, y]); },
  };
  const trace = geoPath(projection, recorder as unknown as CanvasRenderingContext2D);
  const { countries } = empireMap(id);
  const playable = new Set(countries);
  const shapes: Shape[] = [];
  const boxes: Record<string, Box> = {};
  const sizes: Record<string, number> = {};
  for (const feature of features) {
    if (String(feature.id) === "010") continue;
    rings = [];
    trace(feature as unknown as GeoJSON.Feature);
    rings = rings.filter((ring) => ring.length > 2);
    if (!rings.length) continue;
    const code = feature.id ? getCountryByCcn3(feature.id)?.cca3 ?? null : null;
    const own = code && playable.has(code) ? code : null;
    shapes.push({ code: own, ...tracePaths(rings), box: boxOf(rings.flat()) });
    if (own) for (const ring of rings) {
      const box = boxOf(ring);
      const size = (box[2] - box[0]) * (box[3] - box[1]);
      if (size > (sizes[own] ?? 0)) { sizes[own] = size; boxes[own] = box; }
    }
  }
  const anchors: Record<string, [number, number]> = {};
  for (const code of countries) {
    anchors[code] = projection(ANCHOR_OVERRIDE[id]?.[code] ?? anchorOf(code))!;
    const [x, y] = anchors[code];
    boxes[code] ??= [x, y, x, y];
  }
  rings = [];
  trace(geoGraticule10());
  const graticule = new Path2D();
  for (const ring of rings) ring.forEach(([x, y], i) => (i ? graticule.lineTo(x, y) : graticule.moveTo(x, y)));
  const pad = 120;
  const all = joinBoxes([frame, ...Object.values(boxes)]);
  const scene: Scene = { id, shapes, graticule, anchors, boxes, frame, bounds: [all[0] - pad, all[1] - pad, all[2] + pad, all[3] + pad] };
  scenes.set(id, scene);
  return scene;
}

// ── Still layer ───────────────────────────────────────────────────────

/** `reach` is the distance from the entry point to the farthest corner, `progress` runs from 0 to 1. */
export interface Wave { code: string; by: number; from: [number, number]; reach: number; progress: number }
export interface PaintOptions {
  view: View;
  width: number;
  height: number;
  owner: Record<string, number>;
  palette: Palette;
  /** Attackable countries get a brighter surface. */
  targets: ReadonlySet<string>;
  selected: string | null;
}

/** Below this size on screen a country is also drawn as a dot. */
export const DOT_SIZE = 9;
export function screenSize(scene: Scene, code: string, k: number): number {
  const [x0, y0, x1, y1] = scene.boxes[code];
  return Math.min(x1 - x0, y1 - y0) * k;
}
export function liftOf(k: number): number {
  return Math.min(9, 3 + k * 2);
}

export function paintMap(ctx: CanvasRenderingContext2D, scene: Scene, ratio: number, options: PaintOptions) {
  const { view, width, height, owner, palette, targets, selected } = options;
  const { k } = view;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const sea = ctx.createRadialGradient(width / 2, height * 0.42, 0, width / 2, height * 0.42, Math.max(width, height) * 0.75);
  sea.addColorStop(0, palette.sea[0]);
  sea.addColorStop(1, palette.sea[1]);
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, width, height);

  /** Map units, raised by `dy` screen pixels. */
  const place = (dy = 0) => ctx.setTransform(ratio * k, 0, 0, ratio * k, ratio * view.x, ratio * (view.y + dy));
  const lineWidth = (px: number) => { ctx.lineWidth = px / k; };
  const [vx0, vy0, vx1, vy1] = [-view.x / k, -view.y / k, (width - view.x) / k, (height - view.y) / k];
  const margin = 14 / k;
  const visible = scene.shapes.filter(({ box }) => box[2] > vx0 - margin && box[0] < vx1 + margin && box[3] > vy0 - margin && box[1] < vy1 + margin);
  const path = (shape: Shape) => (k < 1.05 ? shape.lite : shape.full);
  ctx.lineJoin = "round";

  place();
  ctx.strokeStyle = palette.graticule;
  lineWidth(1);
  ctx.stroke(scene.graticule);

  // Shallow water, then the side of the land slab, then its surface.
  ctx.strokeStyle = palette.shore;
  lineWidth(9);
  for (const shape of visible) ctx.stroke(path(shape));
  const slab = Math.min(10, 3 + k * 2.2);
  ctx.fillStyle = palette.landSide;
  for (const dy of [slab, slab / 2]) { place(dy); for (const shape of visible) ctx.fill(path(shape)); }
  place();
  for (const shape of visible) {
    ctx.fillStyle = !shape.code ? palette.outside : targets.has(shape.code) ? palette.target : palette.land;
    ctx.fill(path(shape));
  }
  ctx.strokeStyle = palette.border;
  lineWidth(0.9);
  for (const shape of visible) ctx.stroke(path(shape));

  // Empires stand above the board: glow, side, surface, inner borders. The player comes last, on top.
  const lift = liftOf(k);
  const layer = (by: number, members: Shape[], raise: number) => {
    if (!members.length) return;
    const tone = palette.empires[by];
    place(-raise);
    ctx.strokeStyle = tone.glow;
    for (const px of by === PLAYER ? [20, 12, 6] : [7]) { lineWidth(px); for (const shape of members) ctx.stroke(path(shape)); }
    ctx.fillStyle = tone.side;
    for (let dy = 0; dy < raise; dy += 2.5) { place(-dy); for (const shape of members) ctx.fill(path(shape)); }
    place(-raise);
    ctx.strokeStyle = tone.edge;
    lineWidth(by === PLAYER ? 3.4 : 2.4);
    for (const shape of members) ctx.stroke(path(shape));
    ctx.fillStyle = tone.fill;
    for (const shape of members) ctx.fill(path(shape));
    if (tone.pattern) {
      tone.pattern.setTransform(new DOMMatrix([1 / k, 0, 0, 1 / k, 0, 0]));
      ctx.fillStyle = tone.pattern;
      for (const shape of members) ctx.fill(path(shape));
    }
    ctx.strokeStyle = tone.inner;
    lineWidth(0.8);
    for (const shape of members) ctx.stroke(path(shape));
  };
  const empires = new Map<number, Shape[]>();
  for (const shape of visible) {
    const by = shape.code ? owner[shape.code] : -1;
    if (by >= PLAYER) empires.set(by, [...(empires.get(by) ?? []), shape]);
  }
  for (const [by, members] of [...empires].sort(([a], [b]) => b - a)) layer(by, members, by === PLAYER ? lift : lift * 0.55);

  if (selected) {
    for (const shape of visible) {
      if (shape.code !== selected) continue;
      place(owner[selected] === PLAYER ? -lift : owner[selected] > 0 ? -lift * 0.55 : 0);
      ctx.strokeStyle = palette.select;
      ctx.globalAlpha = 0.35;
      lineWidth(9);
      ctx.stroke(path(shape));
      ctx.globalAlpha = 1;
      lineWidth(2.6);
      ctx.stroke(path(shape));
    }
  }

  // Dots keep microstates and atolls visible.
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  for (const code of Object.keys(scene.anchors)) {
    const by = owner[code];
    const own = by >= PLAYER || targets.has(code) || code === selected;
    // Zoomed far out, free countries that still show as land need no dot.
    if (screenSize(scene, code, k) >= (k > 0.9 ? DOT_SIZE : own ? 5 : 2.5)) continue;
    const x = scene.anchors[code][0] * k + view.x;
    const y = scene.anchors[code][1] * k + view.y;
    if (x < -10 || y < -10 || x > width + 10 || y > height + 10) continue;
    const radius = Math.min(4.5, 2 + k * 2.6);
    ctx.beginPath();
    ctx.arc(x, y, code === selected ? 6.5 : radius, 0, Math.PI * 2);
    ctx.fillStyle = by >= PLAYER ? palette.empires[by].fill : targets.has(code) ? palette.target : palette.land;
    ctx.fill();
    ctx.lineWidth = code === selected ? 2.5 : Math.min(1.5, radius / 3);
    ctx.strokeStyle = code === selected ? palette.select : by >= PLAYER ? palette.empires[by].edge : palette.dot;
    ctx.stroke();
  }
}

/** A conquest spreads from the point of entry. Drawn above the still layer until it is complete. */
export function paintWave(ctx: CanvasRenderingContext2D, scene: Scene, ratio: number, view: View, palette: Palette, wave: Wave) {
  const { k } = view;
  const tone = palette.empires[wave.by];
  const lift = liftOf(k) * (wave.by === PLAYER ? 1 : 0.55);
  ctx.save();
  if (screenSize(scene, wave.code, k) < DOT_SIZE) {
    const [x, y] = scene.anchors[wave.code];
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.beginPath();
    ctx.arc(x * k + view.x, y * k + view.y, 5 + wave.progress * 10, 0, Math.PI * 2);
    ctx.globalAlpha = 1 - wave.progress * 0.6;
    ctx.strokeStyle = tone.edge;
    ctx.lineWidth = 3;
    ctx.stroke();
  } else {
    ctx.setTransform(ratio * k, 0, 0, ratio * k, ratio * view.x, ratio * (view.y - lift));
    const clip = new Path2D();
    for (const shape of scene.shapes) if (shape.code === wave.code) clip.addPath(shape.full);
    ctx.clip(clip);
    ctx.beginPath();
    ctx.arc(wave.from[0], wave.from[1], wave.reach * (1 - (1 - wave.progress) ** 2), 0, Math.PI * 2);
    ctx.fillStyle = tone.fill;
    ctx.fill();
    ctx.strokeStyle = palette.crest;
    for (const [alpha, px] of [[0.4, 20], [1, 5]]) { ctx.globalAlpha = alpha; ctx.lineWidth = px / k; ctx.stroke(); }
  }
  ctx.restore();
}
