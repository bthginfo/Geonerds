import { boxAt, clash, grow, middle, within, type Box, type Point } from "./plane";
import { printsOf } from "./check";
import type { Scene } from "./scene";
import type { Thing } from "./touch";

/** Room a paper fish takes on the page, in relation to the size of the writing. */
export const FISH: readonly [number, number] = [3.7, 2.25];

/** Where the mistake was, seen from the finished page: the fish belongs near it. */
export function spotOf(scene: Scene, prank: number): Point {
  const what = scene.pranks[prank], land = (code: string) => scene.ground.lands.find((one) => one.code === code)?.centre;
  const middleOf = (a: Point | undefined, b: Point | undefined): Point => (a && b ? middle([a[0], a[1], b[0], b[1]]) : (a ?? b ?? middle([0, 0, scene.ground.size.width, scene.ground.size.height])));
  const mark = <T extends { by: number }>(marks: readonly T[]) => marks.filter((one) => one.by === prank);
  switch (what.kind) {
    case "names": { const [a, b] = mark(scene.names); return middleOf(a?.at.right, b?.at.right); }
    case "capital": { const [a, b] = mark(scene.capitals); return b ? middleOf(a?.star.right, b.star.right) : middleOf(a?.star.right, undefined); }
    case "flags": { const [a, b] = mark(scene.flags); return middleOf(a?.at.right, b?.at.right); }
    case "seas": { const [a, b] = mark(scene.seas); return middleOf(a?.at.right, b?.at.right); }
    case "line": return middleOf(mark(scene.lines)[0]?.at.right, undefined);
    case "compass": return scene.compass.at;
    case "title": return [scene.font * 3, scene.font * 1.4];
    case "island": return scene.islands.find((one) => one.id === what.id)?.at ?? middleOf(undefined, undefined);
    case "twin": { const copy = scene.actors.find((one) => one.by === prank && one.copy); return copy ? [copy.land.centre[0] + copy.turn.wrong.e, copy.land.centre[1] + copy.turn.wrong.f] : middleOf(undefined, undefined); }
    default: return middleOf(land(what.code), undefined);
  }
}

/** How much of what is printed a box would hide, in square pixels. */
const hides = (box: Box, prints: readonly Box[]) => prints.reduce((sum, print) => sum + (clash(box, print) ? (Math.min(box[2], print[2]) - Math.max(box[0], print[0])) * (Math.min(box[3], print[3]) - Math.max(box[1], print[1])) : 0), 0);

/** Width of a tick with its white edge. */
const TICK = 15;

/** A place for a tick next to something that is right: behind the word if there is room, otherwise on another corner. It stays there when a prank springs back. */
export function tickAt(scene: Scene, { kind, at, marks: [mark] }: Thing): Point {
  if (!mark || kind === "compass") return mark ? [mark[2], mark[1]] : at;
  const { width, height } = scene.ground.size, [x0, y0, x1, y1] = mark, out = TICK / 2 - 1, prints = [new Set<number>(), new Set(scene.pranks.keys())].flatMap((solved) => printsOf(scene, solved)).map(({ box }) => box);
  const corners: readonly Point[] = [[x1 + out, y0 + 1], [x1 + out, y1 - 1], [x0 - out, y0 + 1], [x0 - out, y1 - 1], [x1 - 4, y0 - out], [x0 + 4, y0 - out], [x1 - 4, y1 + out], [x0 + 4, y1 + out]];
  const cost = (corner: Point, i: number) => i * 3 + hides(boxAt(corner, TICK, TICK), prints) + (within(boxAt(corner, TICK, TICK), [0, 0, width, height]) ? 0 : 999);
  return corners.map((corner, i) => ({ corner, by: cost(corner, i) })).reduce((a, b) => (b.by < a.by ? b : a)).corner;
}

/** A place for a paper fish close to the spot where it hides as little writing as possible. */
export function stickAt(scene: Scene, solved: ReadonlySet<number>, prank: number, taken: readonly Point[]): Point {
  const { font, ground: { size: { width, height } } } = scene, [w, h] = [font * FISH[0], font * FISH[1]], spot = spotOf(scene, prank), window: Box = [1, 1, width - 1, height - 1];
  const prints = printsOf(scene, solved).map(({ box }) => box), stuck = taken.map((point) => boxAt(point, w, h));
  let best: Point = spot, least = Infinity;
  for (let ring = 0; ring <= 7; ring++) for (let i = 0; i < (ring ? 16 : 1); i++) {
    const turn = (i * Math.PI) / 8, at: Point = [spot[0] + Math.cos(turn) * ring * font * 0.8, spot[1] + Math.sin(turn) * ring * font * 0.8], box = boxAt(at, w, h);
    if (!within(box, window)) continue;
    const cost = ring * font * 5 + hides(grow(box, 1), [...prints, ...stuck]) * 3;
    if (cost < least) { least = cost; best = at; }
  }
  return least < Infinity ? best : [Math.min(width - w / 2 - 1, Math.max(w / 2 + 1, spot[0])), Math.min(height - h / 2 - 1, Math.max(h / 2 + 1, spot[1]))];
}
