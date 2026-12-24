export interface ChainPoint { x: number; y: number }
export interface ChainLink { d: string; at: ChainPoint }
export interface ChainLayout { points: ChainPoint[]; links: ChainLink[]; flag: { width: number; height: number }; cell: { width: number; height: number } }

/** Room for the badge that sits on every link. */
const BADGE = 34;

/** Lays the stations out as a winding line: left to right, around the bend, right to left. */
export function chainLayout(stations: number, width: number, height: number): ChainLayout {
  // Cells a little wider than high read best.
  const fit = (cols: number) => Math.abs(Math.log(width / cols / (height / Math.ceil(stations / cols)) / 1.15));
  const cols = fit(3) <= fit(4) ? 3 : 4;
  const rows = Math.ceil(stations / cols);
  const cell = { width: width / cols, height: Math.min(height / rows, 210) };
  const top = (height - cell.height * rows) / 2;
  const flagWidth = Math.round(Math.max(40, Math.min(112, cell.width * 0.54, (cell.height - 34) * 0.95)));
  const flag = { width: flagWidth, height: Math.round(flagWidth * 0.7) };
  const points = Array.from({ length: stations }, (_, index) => {
    const row = Math.floor(index / cols), along = index % cols, col = row % 2 ? cols - 1 - along : along;
    // The name below the flag needs its share of the cell.
    return { x: (col + 0.5) * cell.width, y: top + (row + 0.5) * cell.height - 10 };
  });
  const links = points.slice(1).map((to, index) => {
    const from = points[index], half = flag.width / 2 + 5;
    if (from.y === to.y) {
      const side = Math.sign(to.x - from.x), bend = Math.min(16, cell.height * 0.12);
      const a = from.x + side * half, b = to.x - side * half, middle = (a + b) / 2;
      return { d: `M${a},${from.y}Q${middle},${from.y - bend} ${b},${to.y}`, at: { x: middle, y: from.y - bend / 2 } };
    }
    // Around the bend, on the outer side.
    const side = from.x > width / 2 ? 1 : -1, start = from.x + side * half;
    const room = (side > 0 ? width - start : start) - BADGE / 2, bulge = Math.max(0, Math.min(cell.height * 0.55, room / 0.75));
    const out = start + side * bulge;
    return { d: `M${start},${from.y}C${out},${from.y} ${out},${to.y} ${start},${to.y}`, at: { x: start + side * bulge * 0.75, y: (from.y + to.y) / 2 } };
  });
  return { points, links, flag, cell };
}
