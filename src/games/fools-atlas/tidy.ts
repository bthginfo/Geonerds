import { printsOf } from "./check";
import { LINES } from "./names";
import { PLACES } from "./places";
import { apply, areaDistance, boxAt, clash, type Box, type Point, type Ring } from "./plane";
import { composeScene, labelAlong, starRadius, textBox, type Both, type CapitalMark, type FlagMark, type LineMark, type NameMark, type Scene, type SceneInput } from "./scene";
import type { Side } from "./pages";

/**
 * A prank puts writing where nobody has made room for it: a long name where a short one
 * stood, a line across half of the page. Here it is moved a little until it neither covers
 * other writing nor leaves the page, so that the only thing wrong is what the prank did.
 */
export const sceneOf = (input: SceneInput): Scene => tidy(composeScene(input));

const NONE: ReadonlySet<number> = new Set();
const SIDES: readonly Side[] = ["n", "s", "e", "w"];
/** Rings of places around a point, the nearest first, in letters. */
const AROUND: readonly Point[] = [[0, 0], ...Array.from({ length: 9 }, (_, ring) => Array.from({ length: 16 }, (_, i): Point => { const turn = (i * Math.PI) / 8, reach = (ring + 1) * 0.35; return [Math.cos(turn) * reach, Math.sin(turn) * reach]; })).flat()];

interface Option<T> { value: T; boxes: readonly Box[]; cost: number; /** Worked out only for a place that can still win. */ more?: () => number }

function tidy(scene: Scene): Scene {
  const { font, ground: { size: { width, height }, page, project, lands }, pranks } = scene;
  if (!pranks.length) return scene;
  const sides = PLACES[page.id];
  let { names, capitals, flags, lines } = scene;
  const overlap = (p: Box, q: Box) => (clash(p, q) ? (Math.min(p[2], q[2]) - Math.max(p[0], q[0])) * (Math.min(p[3], q[3]) - Math.max(p[1], q[1])) + 4 : 0);
  const outside = ([x0, y0, x1, y1]: Box) => Math.max(0, 2 - x0) + Math.max(0, 2 - y0) + Math.max(0, x1 - width + 2) + Math.max(0, y1 - height + 2);

  /** Everything else on the page, for other pranks both before and after they are put right. */
  const obstacles = (by: number, own: readonly string[]): Box[] => {
    const draft = { ...scene, names, capitals, flags, lines }, others = new Set(pranks.map((_, i) => i).filter((i) => i !== by));
    return [...printsOf(draft, NONE), ...(others.size ? printsOf(draft, others) : [])].filter(({ group }) => !own.includes(group)).map(({ box }) => box);
  };
  const choose = <T,>(options: readonly Option<T>[], taken: readonly Box[]): T => {
    let best = options[0], least = Infinity;
    for (const option of options) {
      const trouble = option.boxes.reduce((sum, box) => sum + outside(box) * 12 + taken.reduce((all, one) => all + overlap(box, one), 0), 0);
      if (trouble === 0 && option.cost === 0) return option.value;
      if (trouble * 40 + option.cost >= least) continue;
      const cost = trouble * 40 + option.cost + (option.more?.() ?? 0);
      if (cost < least) { least = cost; best = option; }
    }
    return best.value;
  };
  const wrongOnly = <T,>(value: Both<T>, wrong: T): Both<T> => ({ wrong, right: value.right });
  const touched = ({ by, shown }: { by: number; shown: Both<boolean> }) => by >= 0 && shown.wrong;

  // Lines: their names slide along them.
  lines = lines.map((mark): LineMark => {
    if (!touched(mark)) return mark;
    const prank = pranks[mark.by], lat = prank.kind === "line" && prank.how === "shifted" ? prank.lat : LINES[mark.id].lat, lng = sides.lines[mark.id] ?? page.centre[0];
    const options = Array.from({ length: 81 }, (_, i) => (i % 2 ? -1 : 1) * Math.ceil(i / 2)).map((step): Option<{ at: Point; angle: number }> => {
      const label = labelAlong(project, font, lat, lng + step), [x0, y0, x1, y1] = textBox(mark.lines.wrong, [0, 0], font), lean = (label.angle * Math.PI) / 180, long = x1 - x0, high = y1 - y0;
      return { value: label, boxes: [boxAt(label.at, long * Math.cos(lean) + high * Math.abs(Math.sin(lean)), high * Math.cos(lean) + long * Math.abs(Math.sin(lean)))], cost: Math.abs(step) };
    });
    const label = choose(options, obstacles(mark.by, [`line:${mark.id}`]));
    return { ...mark, at: wrongOnly(mark.at, label.at), angle: wrongOnly(mark.angle, label.angle) };
  });

  // Names, together with the flag that goes with them.
  const beside = (name: Box, flag: FlagMark, side: Side): Point => {
    const [x0, y0, x1, y1] = name, gap = 2.5, x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    return side === "n" ? [x, y0 - gap - flag.height / 2] : side === "s" ? [x, y1 + gap + 1 + flag.height / 2] : side === "w" ? [x0 - gap - flag.width / 2, y] : [x1 + gap + flag.width / 2, y];
  };
  const sidesFrom = (first: Side | undefined) => (first ? [first, ...SIDES.filter((side) => side !== first)] : [undefined]);
  names.forEach((mark, index) => {
    if (!touched(mark)) return;
    const prank = pranks[mark.by], flag = prank.kind === "names" || prank.kind === "twin" ? undefined : flags.find((one) => one.code === mark.code && one.by === mark.by);
    const host = prank.kind === "names" ? lands.find((land) => land.code === (prank.a === mark.code ? prank.b : prank.a))?.rings : hostOf(scene, mark);
    const start = mark.at.wrong, off = (at: Point) => (host ? areaDistance(host, at) : 0), least = off(start);
    const options = AROUND.flatMap(([dx, dy]) => sidesFrom(flag && sides.flags[mark.code]).map((side, turn): Option<{ at: Point; flag?: Point }> => {
      const at: Point = [start[0] + dx * font, start[1] + dy * font], box = textBox(mark.lines.wrong, at, font), seat = flag && side ? beside(box, flag, side) : undefined;
      return { value: { at, flag: seat }, boxes: flag && seat ? [box, boxAt(seat, flag.width, flag.height)] : [box], cost: Math.hypot(dx, dy) * font + turn * 6, more: () => Math.max(0, off(at) - least) * 3 };
    }));
    const taken = obstacles(mark.by, [`name:${index}`, ...(flag ? [`flag:${mark.code}`] : [])]);
    const found = choose(options, taken), { flag: seat } = found;
    names = names.map((one, i): NameMark => (i === index ? { ...one, at: wrongOnly(one.at, found.at) } : one));
    if (flag && seat) flags = flags.map((one) => (one === flag ? { ...one, at: wrongOnly(one.at, seat) } : one));
  });

  // Capitals: the name may stand on any side of its star.
  capitals.forEach((mark) => {
    if (!touched(mark)) return;
    const star = mark.star.wrong, [x0, , x1] = textBox(mark.lines.wrong, [0, 0], font), reach = starRadius(font) + 2, half = (x1 - x0) / 2;
    const options = AROUND.slice(0, 33).flatMap(([dx, dy]) => [mark.at.wrong, [star[0] + reach + half, star[1]], [star[0] - reach - half, star[1]], [star[0], star[1] - reach - font * 0.48], [star[0], star[1] + reach + font * 0.48]].map(([x, y], turn): Option<Point> => {
      const at: Point = [x + dx * font, y + dy * font];
      return { value: at, boxes: [textBox(mark.lines.wrong, at, font)], cost: turn * 3 + Math.hypot(dx, dy) * font * 2 };
    }));
    const at = choose(options, [...obstacles(mark.by, [`capital:${mark.code}`]), boxAt(star, 2 * starRadius(font), 2 * starRadius(font))]);
    capitals = capitals.map((one): CapitalMark => (one === mark ? { ...one, at: wrongOnly(one.at, at) } : one));
  });

  // Swapped flags stand beside the name of the other country, each with room for its own size.
  flags.forEach((mark) => {
    const prank = mark.by >= 0 ? pranks[mark.by] : null;
    if (prank?.kind !== "flags") return;
    const host = prank.a === mark.code ? prank.b : prank.a, name = names.find((one) => one.code === host);
    if (!name) return;
    const box = textBox(name.lines.right, name.at.right, font);
    const options = AROUND.slice(0, 49).flatMap(([dx, dy]) => sidesFrom(sides.flags[host]).map((side, turn): Option<Point> => {
      const [x, y] = beside(box, mark, side ?? "s"), at: Point = [x + dx * font, y + dy * font];
      return { value: at, boxes: [boxAt(at, mark.width, mark.height)], cost: turn * 8 + Math.hypot(dx, dy) * font * 2 };
    }));
    const at = choose(options, obstacles(mark.by, [`flag:${mark.code}`]));
    flags = flags.map((one): FlagMark => (one === mark ? { ...one, at: wrongOnly(one.at, at) } : one));
  });
  return { ...scene, names, capitals, flags, lines };
}

/** The land a name stands on as the prank has drawn it. */
function hostOf(scene: Scene, mark: NameMark): readonly Ring[] | undefined {
  const actor = scene.actors.find((one) => one.by === mark.by && one.land.code === mark.code);
  return actor?.land.rings.map((ring) => ring.map((point) => apply(actor.turn.wrong, point)));
}
