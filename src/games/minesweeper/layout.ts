import { getCountryByCca3 } from "@/data/countries";
import { placeLabels, regionView, sizeOf, widestSpot, type RegionView, type Spot, type World } from "@/games/jigsaw/region";
import { haversineKm } from "@/lib/utils";

export interface BoardNode {
  code: string;
  /** Centre of the coin. */
  at: Spot;
  /** Where the country really lies. */
  home: Spot;
  /** The coin had to move off its country: a line leads back. */
  away: boolean;
}

export interface NodeLabel { width: number; height: number }

const idOf = (code: string) => String(getCountryByCca3(code)?.ccn3 ?? "");

/** The country with the shortest way to all others: the map is centred on it. */
export function middleCountry(codes: readonly string[]): string {
  const place = (code: string): Spot => { const at = getCountryByCca3(code)?.latlng; return at ? [at[1], at[0]] : [0, 0]; };
  let best = codes[0], shortest = Infinity;
  for (const code of codes) {
    const longest = Math.max(...codes.map((other) => haversineKm(place(code), place(other))));
    if (longest < shortest) { shortest = longest; best = code; }
  }
  return best;
}

/** Enough of the country can be seen to put a coin on it. */
function shows(view: RegionView, code: string): boolean {
  const shape = view.byId.get(idOf(code));
  if (!shape) return false;
  const [[x0, y0], [x1, y1]] = shape.box;
  const width = Math.min(view.width, x1) - Math.max(0, x0), height = Math.min(view.height, y1) - Math.max(0, y0);
  return width > 0 && height > 0 && (sizeOf(shape.box) < 24 || widestSpot(shape, view.width, view.height, 8).room >= 9);
}

/** A window on the map with every country of the board; giants are shown in part as long as that is enough. */
export function boardView(world: World, codes: readonly string[], size: { width: number; height: number }, inset: { top: number; right: number; bottom: number; left: number }): RegionView | null {
  const middle = middleCountry(codes), around = codes.filter((code) => code !== middle).map(idOf);
  let last: RegionView | null = null;
  for (const [whole, reach] of [[2.2, 0.9], [2.6, 1.6], [4, 2.4], [7, 4], [1e6, 1]] as const) {
    last = regionView(world, idOf(middle), { ...size, around, inset, whole, reach });
    if (!last || codes.every((code) => shows(last!, code))) break;
  }
  return last;
}

/** Coins with their names, on their countries as far as they do not cover each other. */
export function placeNodes(view: RegionView, codes: readonly string[], coin: number, labels: ReadonlyMap<string, NodeLabel>): BoardNode[] {
  const homes = codes.map((code): Spot => {
    const shape = view.byId.get(idOf(code));
    return shape ? widestSpot(shape, view.width, view.height, coin / 2).at : [view.width / 2, view.height / 2];
  });
  const boxes = codes.map((code, index) => {
    const label = labels.get(code) ?? { width: 0, height: 0 };
    return { at: [homes[index][0], homes[index][1] + label.height / 2] as Spot, width: Math.max(coin + 4, label.width), height: coin + label.height + 2, down: label.height / 2 };
  });
  const placed = placeLabels(boxes, view.width, view.height, coin > 50 ? 14 : 7);
  return codes.map((code, index) => {
    const at: Spot = [placed[index][0], placed[index][1] - boxes[index].down];
    return { code, at, home: homes[index], away: Math.hypot(at[0] - homes[index][0], at[1] - homes[index][1]) > coin * 0.42 };
  });
}

/** The next coin in the direction of an arrow key. */
export function nodeTowards(nodes: readonly BoardNode[], from: string, key: string): string | null {
  const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
  const start = nodes.find((node) => node.code === from);
  if (!way || !start) return null;
  let best: string | null = null, shortest = Infinity;
  for (const node of nodes) {
    const dx = node.at[0] - start.at[0], dy = node.at[1] - start.at[1];
    const along = dx * way[0] + dy * way[1], aside = Math.abs(dx * way[1] - dy * way[0]);
    if (node.code === from || along <= 0 || aside > along * 1.8) continue;
    const cost = along + aside * 1.4;
    if (cost < shortest) { shortest = cost; best = node.code; }
  }
  return best;
}
