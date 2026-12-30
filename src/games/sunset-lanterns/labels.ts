/** Finds a place for the names of a few lanterns. Pure geometry in screen pixels, y points down. */

export interface Box { left: number; top: number; right: number; bottom: number }
export interface Stand {
  /** Foot of the lantern. */
  x: number;
  y: number;
  /** Half the width and the full height of the lantern, and how far its foot reaches below. */
  half: number;
  tall: number;
  foot: number;
  /** Size of the name. */
  width: number;
  height: number;
}

const GAP = 3;
/** Below, above, right, left, then the corners: in the order in which they look best. */
const PLACES: ((s: Stand) => [number, number])[] = [
  (s) => [s.x, s.y + s.foot + GAP + s.height / 2],
  (s) => [s.x, s.y - s.tall - GAP - s.height / 2],
  (s) => [s.x + s.half + GAP + s.width / 2, s.y - s.tall * 0.42],
  (s) => [s.x - s.half - GAP - s.width / 2, s.y - s.tall * 0.42],
  (s) => [s.x + s.width / 2 - s.half, s.y + s.foot + GAP + s.height / 2],
  (s) => [s.x - s.width / 2 + s.half, s.y + s.foot + GAP + s.height / 2],
  (s) => [s.x + s.width / 2 - s.half, s.y - s.tall - GAP - s.height / 2],
  (s) => [s.x - s.width / 2 + s.half, s.y - s.tall - GAP - s.height / 2],
];

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const nameBox = (s: Stand, [x, y]: [number, number]): Box => ({ left: x - s.width / 2, right: x + s.width / 2, top: y - s.height / 2, bottom: y + s.height / 2 });
export const lanternBox = (s: Stand): Box => ({ left: s.x - s.half, right: s.x + s.half, top: s.y - s.tall, bottom: s.y + s.foot });

/** Centre of every name relative to the foot of its lantern, with as little covered as possible. */
export function placeNames(stands: Stand[], frame: Box): { x: number; y: number }[] {
  const lanterns = stands.map(lanternBox);
  /** Pushed back inside when a name would stick out of the picture. */
  const inside = (s: Stand, [x, y]: [number, number]): [number, number] => [
    Math.min(Math.max(x, frame.left + s.width / 2), frame.right - s.width / 2),
    Math.min(Math.max(y, frame.top + s.height / 2), frame.bottom - s.height / 2),
  ];
  const choices = stands.map((s, i) => PLACES.map((place, rank) => {
    const at = inside(s, place(s)), box = nameBox(s, at);
    const covered = lanterns.reduce((sum, lantern, j) => sum + overlap(box, lantern) * (j === i ? 0.7 : 1), 0);
    return { at, box, cost: covered + rank * 14 };
  }).sort((a, b) => a.cost - b.cost));
  let best: { cost: number; picked: number[] } = { cost: Infinity, picked: stands.map(() => 0) };
  const search = (i: number, cost: number, picked: number[]) => {
    if (cost >= best.cost) return;
    if (i === stands.length) { best = { cost, picked: [...picked] }; return; }
    choices[i].forEach((choice, k) => {
      const hidden = picked.reduce((sum, other, j) => sum + overlap(choice.box, choices[j][other].box) * 3, 0);
      search(i + 1, cost + choice.cost + hidden, [...picked, k]);
    });
  };
  search(0, 0, []);
  return stands.map((s, i) => { const [x, y] = choices[i][best.picked[i]].at; return { x: x - s.x, y: y - s.y }; });
}
