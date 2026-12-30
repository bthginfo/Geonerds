import { apply, areaDistance, boxAt, boxDistance, boxOf, clash, grow, inside, middle, within, type Box, type Point, type Ring } from "./plane";
import { compassBox, flagBox, now, starRadius, textBox, type Scene } from "./scene";

interface Print { id: string; box: Box; /** Prints of one group belong together and may touch. */ group: string; by: number }

/** Everything printed on the map with the room it takes. */
export function printsOf(scene: Scene, solved: ReadonlySet<number>): Print[] {
  const { font } = scene, star = starRadius(font);
  const text = (id: string, group: string, mark: Scene["seas"][number] | Scene["names"][number]): Print[] => (now(mark.shown, mark.by, solved) ? [{ id, group, by: mark.by, box: textBox(now(mark.lines, mark.by, solved), now(mark.at, mark.by, solved), font) }] : []);
  return [
    ...scene.names.flatMap((mark, i) => text(`name:${mark.code}`, `name:${i}`, mark)),
    ...scene.seas.flatMap((mark) => text(`sea:${mark.id}`, `sea:${mark.id}`, mark)),
    ...scene.lines.flatMap((mark) => text(`line:${mark.id}`, `line:${mark.id}`, mark)),
    ...scene.capitals.flatMap((mark) => (now(mark.shown, mark.by, solved) ? [...text(`capital:${mark.code}`, `capital:${mark.code}`, mark), { id: `star:${mark.code}`, group: `capital:${mark.code}`, by: mark.by, box: boxAt(now(mark.star, mark.by, solved), star * 2, star * 2) }] : [])),
    ...scene.flags.flatMap((mark) => (now(mark.shown, mark.by, solved) ? [{ id: `flag:${mark.code}`, group: `flag:${mark.code}`, by: mark.by, box: flagBox(mark, now(mark.at, mark.by, solved)) }] : [])),
    ...scene.islands.flatMap((mark) => (solved.has(mark.by) ? [] : [{ id: `island:${mark.id}`, group: `island:${mark.id}`, by: mark.by, box: textBox(mark.name, mark.nameAt, font) }])),
    { id: "compass", group: "compass", by: scene.compass.by, box: compassBox(scene.compass) },
  ];
}

/** What is not cleanly drawn: writing that collides, leaves the page or stands where it does not belong. */
export function flaws(scene: Scene, solved: ReadonlySet<number>): string[] {
  const { ground: { size: { width, height }, lands }, font } = scene, prints = printsOf(scene, solved), found: string[] = [];
  const window: Box = [2, 2, width - 2, height - 2];
  prints.forEach((print, i) => {
    if (!within(print.box, window)) found.push(`${print.id} leaves the page`);
    for (const other of prints.slice(i + 1)) if (print.group !== other.group && clash(print.box, other.box)) found.push(`${print.id} on ${other.id}`);
  });
  const landAt = (point: Point) => lands.find((land) => boxDistance(point, land.box) === 0 && inside(land.rings, point));
  for (const mark of scene.names) {
    if (mark.by >= 0 && !solved.has(mark.by)) continue;
    const land = lands.find((one) => one.code === mark.code), at = now(mark.at, mark.by, solved), box = textBox(now(mark.lines, mark.by, solved), at, font);
    if (!now(mark.shown, mark.by, solved)) continue;
    if (!land) { found.push(`name:${mark.code} without its land`); continue; }
    const under = landAt(at);
    if (under && under.code !== mark.code) found.push(`name:${mark.code} stands in ${under.code}`);
    const reach = ([middle(box), [box[0], at[1]], [box[2], at[1]], [at[0], box[1]], [at[0], box[3]]] as Point[]).reduce((least, point) => (least ? Math.min(least, areaDistance(land.rings, point)) : 0), Infinity);
    // A dwarf has its name beside it, with its star in between a little further out.
    const dwarf = land.area < font * font * 3;
    if (reach > font * (dwarf || scene.capitals.some((one) => one.code === mark.code) ? 1.1 : 0.6)) found.push(`name:${mark.code} is ${reach.toFixed(0)} px off its land`);
  }
  for (const mark of scene.capitals) {
    const land = lands.find((one) => one.code === mark.code);
    if (land && areaDistance(land.rings, mark.star.right) > 3) found.push(`star:${mark.code} outside its country`);
  }
  for (const mark of scene.seas) if (landAt(mark.at.right)) found.push(`sea:${mark.id} stands on ${landAt(mark.at.right)?.code}`);
  // The compass lies on one ground, water or a single country, never across a coast, not even one that a prank has put there.
  const rose = grow(compassBox(scene.compass), -4), across = (rings: readonly Ring[]) => rings.some((ring) => ring.some(([x, y]) => x > rose[0] && x < rose[2] && y > rose[1] && y < rose[3]));
  const coasts = lands.filter((land) => clash(land.box, rose) && across(land.rings)).map((land) => land.code);
  const pieces = [
    ...scene.actors.filter((actor) => actor.shown.wrong && !solved.has(actor.by)).map(({ land, turn }) => ({ id: land.code, rings: land.rings.map((ring) => ring.map((point) => apply(turn.wrong, point))) })),
    ...scene.islands.filter((mark) => !solved.has(mark.by)).map((mark) => ({ id: mark.id, rings: [mark.ring] })),
  ].filter(({ rings }) => clash(boxOf(rings), rose) && across(rings)).map(({ id }) => id);
  if (coasts.length || pieces.length) found.push(`compass across ${[...new Set([...coasts, ...pieces])].join(" ")}`);
  return found;
}
