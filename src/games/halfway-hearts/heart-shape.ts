/** One heart for everything: the folded one, the one the ribbons draw. Tip at 0,0 and one unit tall. */

/** Outline from the tip (0) along the right lobe to the notch (1). */
export function heartEdge(u: number): [number, number] {
  const t = Math.PI * (1 - u);
  const x = 16 * Math.sin(t) ** 3;
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [x / 29, (y + 17) / 29];
}

/** Height of the notch between the lobes. */
export const NOTCH = 22 / 29;

/** Evenly spaced points along one half, so that a bird flies it at a steady pace. */
export function heartHalf(side: 1 | -1, count = 48): [number, number][] {
  const fine = Array.from({ length: 401 }, (_, i) => heartEdge(i / 400));
  const run = [0];
  for (let i = 1; i < fine.length; i++) run.push(run[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const total = run[run.length - 1];
  let k = 0;
  return Array.from({ length: count + 1 }, (_, i) => {
    const want = (total * i) / count;
    while (k < fine.length - 2 && run[k + 1] < want) k++;
    const f = (want - run[k]) / Math.max(1e-9, run[k + 1] - run[k]);
    return [side * (fine[k][0] + (fine[k + 1][0] - fine[k][0]) * f), fine[k][1] + (fine[k + 1][1] - fine[k][1]) * f];
  });
}
