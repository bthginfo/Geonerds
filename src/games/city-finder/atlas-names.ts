/** Cells of the coarse picture: sea, the country being played, or 1 … n for its neighbours. */
export const SEA = 0;
export const HOME_LAND = -1;

/** Steps to the nearest cell that belongs to someone else; the edge of the picture counts as foreign. */
function depths(owner: ArrayLike<number>, cols: number, rows: number): Float32Array {
  const depth = new Float32Array(cols * rows).fill(1e6);
  const at = (x: number, y: number, own: number) => (x < 0 || y < 0 || x >= cols || y >= rows || owner[y * cols + x] !== own ? 0 : depth[y * cols + x]);
  const relax = (x: number, y: number, steps: readonly (readonly [number, number, number])[]) => {
    const index = y * cols + x, own = owner[index];
    for (const [dx, dy, cost] of steps) depth[index] = Math.min(depth[index], at(x + dx, y + dy, own) + cost);
  };
  const before = [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.4], [1, -1, 1.4]] as const, after = [[1, 0, 1], [0, 1, 1], [1, 1, 1.4], [-1, 1, 1.4]] as const;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) relax(x, y, before);
  for (let y = rows - 1; y >= 0; y--) for (let x = cols - 1; x >= 0; x--) relax(x, y, after);
  return depth;
}

export interface NameSpot {
  /** Centre of the name, in cells. */
  x: number;
  y: number;
  /** Which of the offered sizes fits. */
  size: number;
}

/**
 * Where the names of the surrounding countries fit on an atlas page: around the
 * roomiest spot of the part in view, over the sea if need be, but never over
 * another country and never over the one being played.
 *
 * `sizes` lists the width and height of each name in cells, largest first.
 */
export function nameSpots(owner: ArrayLike<number>, cols: number, rows: number, sizes: ReadonlyMap<number, readonly (readonly [number, number])[]>): Map<number, NameSpot> {
  const depth = depths(owner, cols, rows);
  const cells = new Map<number, number[]>();
  for (let index = 0; index < cols * rows; index++) {
    if (owner[index] > 0 && depth[index] >= 1.4) { const list = cells.get(owner[index]) ?? []; list.push(index); cells.set(owner[index], list); }
  }
  const spots = new Map<number, NameSpot>();
  for (const [own, list] of cells) {
    const wanted = sizes.get(own);
    if (!wanted) continue;
    list.sort((a, b) => depth[b] - depth[a]);
    const room = depth[list[0]];
    const step = Math.max(1, Math.floor(list.length / 500));
    search: for (let size = 0; size < wanted.length; size++) {
      const [w, h] = wanted[size];
      // A large name in a small corner would look like the name of something else.
      if (size < wanted.length - 1 && room < h * 1.6) continue;
      for (let i = 0; i < list.length; i += step) {
        const x = list[i] % cols, y = Math.floor(list[i] / cols);
        const x0 = Math.floor(x - w / 2), x1 = Math.ceil(x + w / 2), y0 = Math.floor(y - h / 2), y1 = Math.ceil(y + h / 2);
        if (x0 < 0 || y0 < 0 || x1 >= cols || y1 >= rows) continue;
        let mine = 0, all = 0, free = true;
        for (let cy = y0; free && cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
          const cell = owner[cy * cols + cx];
          all++;
          if (cell === own) mine++;
          else if (cell !== SEA) { free = false; break; }
        }
        if (free && mine >= all * 0.6) { spots.set(own, { x, y, size }); break search; }
      }
    }
  }
  return spots;
}
