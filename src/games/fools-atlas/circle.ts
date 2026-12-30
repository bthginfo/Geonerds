import { printsOf } from "./check";
import { paperOf } from "./ground";
import { apply, boxAt, boxOf, clash, grow, middle, type Box } from "./plane";
import type { Prank } from "./pranks";
import { compassBox, type Scene } from "./scene";
import { spotOf } from "./stick";

type Print = ReturnType<typeof printsOf>[number];
const hull = (boxes: readonly Box[]): Box => boxes.reduce((p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])]);
const named = (prints: readonly Print[], parts: readonly string[], id: string) => prints.filter((print) => parts.some((part) => print.id === `${part}:${id}`)).map(({ box }) => box);

/**
 * The writing a prank has changed, place by place: what belongs there and what stands there instead.
 * A swap has two places. Labels of lines stay where they are and only say something else.
 */
function writingOf(what: Prank): { parts: readonly string[]; places: readonly (readonly [right: string, wrong?: string])[] } | null {
  const pair = (parts: readonly string[], a: string, b: string) => ({ parts, places: [[a, b], [b, a]] as const });
  switch (what.kind) {
    case "names": return pair(["name"], what.a, what.b);
    case "flags": return pair(["flag", "name"], what.a, what.b);
    case "seas": return pair(["sea"], what.a, what.b);
    case "capital": return what.how === "swapped" ? pair(["star", "capital"], what.a, what.b) : { parts: ["star", "capital"], places: [[what.code]] };
    case "line": return { parts: ["line"], places: what.how === "swapped" ? [[what.id, what.id], [what.as, what.as]] : what.how === "renamed" ? [[what.id, what.id]] : [[what.id]] };
    default: return null;
  }
}

/** What the pencil goes around when a prank was missed. It may run over the frame, but stays on the paper. */
export function circlesOf(scene: Scene, prank: number): readonly Box[] {
  const { font, pranks, ground: { size, lands } } = scene, what = pranks[prank], paper = grow([0, 0, size.width, size.height], paperOf(size).rim - 2);
  const onPaper = (box: Box): Box => [Math.max(box[0], paper[0]), Math.max(box[1], paper[1]), Math.min(box[2], paper[2]), Math.min(box[3], paper[3])];
  const around = (box: Box) => onPaper(boxAt(middle(box), (box[2] - box[0]) * 1.25 + font * 1.5, (box[3] - box[1]) * 1.25 + font * 1.6));
  const before = printsOf(scene, new Set()).filter(({ by }) => by === prank), after = printsOf(scene, new Set(pranks.keys()));

  const writing = writingOf(what);
  if (writing) {
    const places = writing.places.map(([right, wrong]) => [...named(after, writing.parts, right), ...(wrong ? named(before, writing.parts, wrong) : [])]).filter((boxes) => boxes.length).map(hull);
    // Two that stand close together share a circle, or its line would run through the writing.
    const close = places.length > 1 && (clash(around(places[0]), places[1]) || clash(places[0], around(places[1])));
    if (places.length) return (close ? [hull(places)] : places).map(around);
  }
  if (what.kind === "compass") return [onPaper(grow(compassBox(scene.compass), font * 0.8))];
  const island = what.kind === "island" ? scene.islands.find(({ by }) => by === prank) : undefined, copy = scene.actors.find((actor) => actor.by === prank && actor.copy);
  if (island) return [around(hull([boxOf([island.ring]), ...named(before, ["island"], island.id)]))];
  if (copy) return [around(hull([boxOf(copy.land.rings.map((ring) => ring.map((point) => apply(copy.turn.wrong, point)))), ...named(before, ["name"], copy.land.code)]))];
  // A country with its name and flag. Of a large one only these.
  const land = "code" in what ? lands.find(({ code }) => code === what.code) : undefined, signs = land ? named(after, ["name", "flag"], land.code) : [];
  const fits = (box: Box) => box[2] - box[0] < font * 8 && box[3] - box[1] < font * 6;
  const whole = land ? [land.box, boxOf([land.main])].map((box) => hull([box, ...signs])).find(fits) : undefined;
  return [whole ? around(whole) : signs.length ? around(hull(signs)) : onPaper(boxAt(spotOf(scene, prank), font * 5.8, font * 4.6))];
}
