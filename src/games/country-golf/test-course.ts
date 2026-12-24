/** A square country for the tests, with any relief, fenced in or surrounded by the sea. */
import { buildCourse, encodeHeights, encodeRing, type Course, type CourseFile } from "./physics";

export interface TestCourse { height: (x: number, y: number) => number; fence: boolean; size: number; spike?: boolean; cup?: [number, number]; tee?: [number, number] }

const MARGIN = 20;

function file({ height, fence, size, spike = false, tee = [60, 60], cup = [size - 40, size - 40] }: TestCourse): CourseFile {
  const a = MARGIN, b = MARGIN + size, step = 2, n = Math.ceil((size + MARGIN * 2) / step) + 1, middle = MARGIN + size / 2;
  const ring = [a, a, b, a, ...(spike ? [b, middle - 1, middle - 10, middle, b, middle + 1] : []), b, b, a, b];
  const metres = Array.from({ length: n * n }, (_, i) => Math.max(0, height((i % n) * step, Math.floor(i / n) * step))), top = Math.max(200, ...metres);
  return {
    id: "TST", w: size + MARGIN * 2, h: size + MARGIN * 2, km: 2, view: [a, a, b, b], land: [encodeRing(ring)], fence: [fence ? [0, ring.length / 2] : []], near: [], lines: [], names: [], far: { box: [0, 0, size + MARGIN * 2, size + MARGIN * 2], rings: [] },
    relief: { x: 0, y: 0, w: n, h: n, step, top, data: encodeHeights(Uint8Array.from(metres, (m) => Math.round(Math.sqrt(m / top) * 255)), new Uint8Array(n * n).fill(1), n, n) },
    cities: [["Tee", 0, ...tee, 10, 1], ["Cup", "Loch", ...cup, 10, 0]],
    holes: [{ id: "TST-1", from: 0, to: 1, level: 1, par: [3, 4, 5], km: 300, top: 100 }],
  };
}

export const testCourse = Object.assign((options: TestCourse): Course => buildCourse(file(options)), { file });
