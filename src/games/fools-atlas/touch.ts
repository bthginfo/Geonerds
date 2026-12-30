import { apply, areaDistance, boxAt, boxDistance, boxOf, lineDistance, middle, type Box, type Point, type Ring } from "./plane";
import type { Code } from "./pages";
import { compassBox, flagBox, now, starRadius, textBox, type Scene } from "./scene";

export type ThingKind = "land" | "gap" | "capital" | "flag" | "sea" | "line" | "compass" | "title" | "island" | "lake" | "water";

/** Something on the page that can be tapped: a country with its name, a star with its city, a flag, a sea and so on. */
export interface Thing {
  id: string;
  kind: ThingKind;
  code: string;
  /** Number of the prank it is part of, -1 when it is as it should be. */
  prank: number;
  /** Where a tick or the outline for the keyboard goes. */
  at: Point;
  box: Box;
  /** Writing and signs. */
  marks: readonly Box[];
  /** Areas of land or water. */
  areas: readonly (readonly Ring[])[];
  line?: Ring;
}

/** Half of the 44 pixels a finger needs. */
const FINGER = 22;

const union = (boxes: readonly Box[]): Box => [Math.min(...boxes.map((box) => box[0])), Math.min(...boxes.map((box) => box[1])), Math.max(...boxes.map((box) => box[2])), Math.max(...boxes.map((box) => box[3]))];

/** All things on the page as it is drawn while the pranks in `solved` have been put right. */
export function thingsOf(scene: Scene, solved: ReadonlySet<number>): Thing[] {
  const { ground, font, pranks } = scene, { size: { width, height } } = ground, things: Thing[] = [], star = starRadius(font);
  const open = pranks.map((prank, i) => (solved.has(i) ? null : prank));
  const swapped = (code: Code) => open.findIndex((prank) => prank?.kind === "names" && (prank.a === code || prank.b === code));
  const window: Box = [0, 0, width, height], cut = (box: Box): Box => [Math.max(box[0], window[0]), Math.max(box[1], window[1]), Math.min(box[2], window[2]), Math.min(box[3], window[3])];
  const add = (thing: Omit<Thing, "box" | "at"> & { at?: Point }) => {
    const boxes = [...thing.marks, ...thing.areas.map((rings) => cut(boxOf(rings)))];
    const box = boxes.length ? union(boxes) : window;
    things.push({ ...thing, box, at: thing.at ?? (thing.marks[0] ? middle(thing.marks[0]) : middle(cut(boxOf(thing.areas[0].length ? [thing.areas[0].reduce((best, ring) => (ring.length > best.length ? ring : best))] : [])))) });
  };

  const namesAt = scene.names.map((mark) => ({ mark, at: now(mark.at, mark.by, solved), box: textBox(now(mark.lines, mark.by, solved), now(mark.at, mark.by, solved), font), shown: now(mark.shown, mark.by, solved) }));
  for (const land of ground.lands) {
    const actor = scene.actors.find((one) => !one.copy && one.land.code === land.code), wrong = actor && !solved.has(actor.by) ? actor : null;
    const by = wrong ? wrong.by : swapped(land.code);
    const rings = wrong ? land.rings.map((ring) => ring.map((point) => apply(wrong.turn.wrong, point))) : land.rings;
    // The name that is written on this country, whether or not it belongs there.
    const swap = by >= 0 && open[by]?.kind === "names" ? open[by] : null, written = swap?.kind === "names" ? (swap.a === land.code ? swap.b : swap.a) : land.code;
    const name = namesAt.find((one) => one.mark.code === written && one.shown && (one.mark.by < 0 || pranks[one.mark.by].kind !== "twin" || one.mark.shown.right));
    if (wrong && !wrong.shown.wrong) { add({ id: `gap:${land.code}`, kind: "gap", code: land.code, prank: by, marks: [], areas: [land.rings], at: land.centre }); continue; }
    const twin = open.findIndex((prank) => prank?.kind === "twin" && prank.code === land.code);
    add({ id: `land:${land.code}`, kind: "land", code: land.code, prank: by >= 0 ? by : twin, marks: name ? [name.box] : [], areas: wrong && ["flipped", "size"].includes(pranks[wrong.by].kind) ? [rings, land.rings] : [rings], at: name ? name.at : undefined });
    if (wrong && pranks[wrong.by].kind === "moved") add({ id: `gap:${land.code}`, kind: "gap", code: land.code, prank: by, marks: [], areas: [land.rings], at: land.centre });
  }
  for (const actor of scene.actors) if (actor.copy && !solved.has(actor.by)) {
    const name = namesAt.find((one) => one.mark.by === actor.by && !one.mark.shown.right);
    add({ id: `copy:${actor.land.code}`, kind: "land", code: actor.land.code, prank: actor.by, marks: name ? [name.box] : [], areas: [actor.land.rings.map((ring) => ring.map((point) => apply(actor.turn.wrong, point)))] });
  }
  for (const island of scene.islands) if (!solved.has(island.by)) add({ id: `island:${island.id}`, kind: "island", code: island.id, prank: island.by, marks: [textBox(island.name, island.nameAt, font)], areas: [[island.ring]], at: island.at });

  const wrongBy = (by: number, kind: string) => (by >= 0 && !solved.has(by) && pranks[by].kind === kind ? by : -1);
  for (const mark of scene.capitals) {
    if (!now(mark.shown, mark.by, solved)) continue;
    const at = now(mark.star, mark.by, solved);
    add({ id: `capital:${mark.code}`, kind: "capital", code: mark.code, prank: mark.by >= 0 && !solved.has(mark.by) ? mark.by : -1, marks: [textBox(now(mark.lines, mark.by, solved), now(mark.at, mark.by, solved), font), boxAt(at, star * 2, star * 2)], areas: [], at });
  }
  for (const mark of scene.flags) if (now(mark.shown, mark.by, solved)) add({ id: `flag:${mark.code}`, kind: "flag", code: mark.code, prank: mark.by >= 0 && !solved.has(mark.by) ? mark.by : -1, marks: [flagBox(mark, now(mark.at, mark.by, solved))], areas: [] });
  for (const mark of scene.seas) add({ id: `sea:${mark.id}`, kind: "sea", code: mark.id, prank: wrongBy(mark.by, "seas"), marks: [textBox(now(mark.lines, mark.by, solved), now(mark.at, mark.by, solved), font)], areas: [] });
  for (const mark of scene.lines) {
    const at = now(mark.at, mark.by, solved), angle = (now(mark.angle, mark.by, solved) * Math.PI) / 180, flat = textBox(now(mark.lines, mark.by, solved), [0, 0], font), long = flat[2] - flat[0], high = flat[3] - flat[1];
    add({ id: `line:${mark.id}`, kind: "line", code: mark.id, prank: wrongBy(mark.by, "line"), marks: [boxAt(at, long * Math.abs(Math.cos(angle)) + high * Math.abs(Math.sin(angle)), high * Math.abs(Math.cos(angle)) + long * Math.abs(Math.sin(angle)))], areas: [], line: now(mark.path, mark.by, solved), at });
  }
  add({ id: "compass", kind: "compass", code: "", prank: wrongBy(scene.compass.by, "compass"), marks: [compassBox(scene.compass)], areas: [], at: scene.compass.at });
  add({ id: "title", kind: "title", code: "", prank: wrongBy(scene.title.by, "title"), marks: [], areas: [], at: [font * 3, -font] });
  const adrift = new Set(scene.actors.filter((actor) => !actor.copy && !solved.has(actor.by)).map((actor) => actor.land.code));
  for (const lake of ground.lakes) if (lake.within.some((code) => !adrift.has(code))) add({ id: `lake:${lake.id}`, kind: "lake", code: lake.id, prank: -1, marks: [], areas: [[lake.ring]] });
  return things;
}

/**
 * What a finger at this point means. A mistake that is touched always counts; close by it
 * counts unless the finger is right on something else. After that the nearest thing wins.
 */
export function thingAt(things: readonly Thing[], point: Point): Thing | null {
  const list = things.filter((thing) => thing.kind !== "title").map((thing) => ({
    thing,
    mark: Math.min(Infinity, ...thing.marks.map((box) => boxDistance(point, box))),
    area: Math.min(Infinity, ...thing.areas.map((rings) => (boxDistance(point, thing.box) > 2 * FINGER ? Infinity : areaDistance(rings, point)))),
    line: thing.line ? Math.max(0, lineDistance(thing.line, point) - 5) : Infinity,
  }));
  type Entry = (typeof list)[number];
  const nearest = (entries: readonly Entry[], by: (entry: Entry) => number, reach: number): Thing | null => {
    const best = entries.reduce<Entry | null>((one, entry) => (by(entry) <= reach && (!one || by(entry) < by(one)) ? entry : one), null);
    return best?.thing ?? null;
  };
  /** A small country is easier to hit than its outline. */
  const slack = ({ thing }: Entry) => { const [x0, y0, x1, y1] = thing.areas.length ? boxOf(thing.areas[0]) : [0, 0, 99, 99]; return Math.max(3, FINGER - Math.max(x1 - x0, y1 - y0) / 2 + 2); };
  const wrong = list.filter(({ thing }) => thing.prank >= 0), right = list.filter(({ thing }) => thing.prank < 0);
  const lands = right.filter(({ thing }) => thing.kind === "land"), signs = right.filter(({ thing }) => thing.marks.length > 0 && thing.kind !== "land");
  return nearest(wrong, ({ mark, area, line }) => Math.min(mark, area, line), 1)
    ?? nearest(signs, ({ mark }) => mark, 0)
    ?? nearest(lands, ({ mark }) => mark, 0)
    ?? nearest(wrong, (entry) => Math.min(entry.mark, entry.line, entry.area - slack(entry) + FINGER), FINGER)
    ?? nearest(signs, ({ mark }) => mark, 6)
    ?? nearest(right.filter(({ thing }) => thing.kind === "lake"), ({ area }) => area, 0)
    ?? nearest(lands, ({ area }) => area, 0)
    ?? nearest(right, (entry) => Math.min(entry.mark, entry.line + 4, entry.area - slack(entry) + FINGER), FINGER);
}
