import { describe, expect, it } from "vitest";
import { countryName, getCountryByCca3 } from "@/data/countries";
import type { Locale } from "@/lib/types";
import { BOARDS } from "./boards";
import { HIDES, lampRect, placeLabels, type Rect } from "./labels";
import { cascade, hit, inside, layoutBoard, type Box, type Layout } from "./layout";
import { OWN_NAMES } from "./texts";

/** Width, height and the free part of the map: a small phone, a tall one, a phone held sideways, a tablet, a desktop. */
const SCREENS: [string, number, number, Box][] = [
  ["phone", 360, 582, [14, 102, 346, 476]], ["tall phone", 390, 786, [14, 102, 376, 680]], ["sideways", 844, 332, [14, 18, 550, 320]],
  ["tablet", 768, 966, [14, 102, 754, 860]], ["desktop", 1280, 662, [14, 18, 920, 650]],
];
const namesOf = (codes: readonly string[], locale: Locale) => codes.map((code) => OWN_NAMES[locale][code]?.map ?? [countryName(getCountryByCca3(code)!, locale)]);

describe("the names on the map", { timeout: 60_000 }, () => {
  const apart = (a: Rect, b: Rect) => Math.hypot(Math.max(a[0] - b[2], b[0] - a[2], 0), Math.max(a[1] - b[3], b[1] - a[3], 0));
  /** Length of the borders under a box, measured by walking along them in steps of about a quarter of a pixel. */
  const hidden = (layout: Layout, [left, top, right, bottom]: Rect) => {
    let sum = 0;
    for (const line of layout.borders.flatMap((border) => border.lines)) for (const [i, [x, y]] of line.slice(1).entries()) {
      const [px, py] = line[i], length = Math.hypot(x - px, y - py), steps = Math.max(1, Math.ceil(length * 4));
      for (let step = 0; step < steps; step++) {
        const k = (step + 0.5) / steps, wx = px + (x - px) * k, wy = py + (y - py) * k;
        if (wx > left && wx < right && wy > top && wy < bottom) sum += length / steps;
      }
    }
    return sum;
  };
  for (const [screen, width, height, free] of SCREENS) it(`stay readable, inside the picture and beside their own lamp (${screen})`, () => {
    const named = { small: 0, large: 0 }, all = { small: 0, large: 0 };
    for (const board of BOARDS) {
      const layout = layoutBoard(board, width, height, free), lamps = layout.spots.map((spot) => lampRect(layout, spot.lamp)), kind = board.codes.length <= 8 ? "small" : "large";
      expect(layout.text).toBeGreaterThanOrEqual(12);
      for (const locale of ["en", "de"] as const) {
        // The typeface of the names is narrow: a letter is about half as wide as it is high.
        const labels = placeLabels(layout, namesOf(board.codes, locale), (text) => text.length * layout.text * 0.48);
        expect(new Set(labels.map((label) => label.index)).size).toBe(labels.length);
        labels.forEach(({ index, lines, x, y, box, sign }, n) => {
          const where = `${board.id}: ${lines.join(" ")}`;
          expect(box[0] >= free[0] && box[1] >= free[1] && box[2] <= width && box[3] <= free[3], where).toBe(true);
          for (const other of [...lamps, ...labels.slice(n + 1).map((label) => label.box)]) expect(apart(box, other), where).toBeGreaterThan(0);
          for (const [other, lamp] of lamps.entries()) if (other !== index) expect(apart(box, lamp), where).toBeGreaterThanOrEqual(Math.min(14, apart(box, lamps[index]) - 1.5));
          // On land a name stands on its own country, unless it hangs on the lamp as a sign.
          const under = layout.spots.findIndex((spot) => inside(spot.rings, x, y));
          expect(sign || under === index || under < 0, where).toBe(true);
          if (sign && kind === "large") expect(hidden(layout, box), where).toBeLessThan(HIDES + 1);
          expect(hit(layout, x, y, labels), `a tap on ${where}`).toBe(index);
        });
        named[kind] += labels.length; all[kind] += board.codes.length;
      }
    }
    // Who has little room gets a sign; on the largest boards a few names only show on a phone when they are pressed.
    expect(named.small / all.small).toBeGreaterThan(0.99);
    expect(named.large / all.large).toBeGreaterThan(Math.min(width, height) < 600 ? 0.85 : 0.98);
  });
});

describe("the change that runs through the map", { timeout: 60_000 }, () => {
  it("starts at the tapped country and goes outwards", () => {
    for (const board of BOARDS) {
      const layout = layoutBoard(board, 390, 600, [14, 14, 376, 586]), all = board.codes.map((_, index) => index);
      for (const origin of all) {
        const order = cascade(layout, origin, all), far = order.map((index) => Math.hypot(layout.spots[index].lamp[0] - layout.spots[origin].lamp[0], layout.spots[index].lamp[1] - layout.spots[origin].lamp[1]));
        expect(order[0]).toBe(origin);
        expect([...order].sort((a, b) => a - b)).toEqual(all);
        expect(far).toEqual([...far].sort((a, b) => a - b));
      }
      expect(cascade(layout, null, [2, 0, 1])).toEqual([2, 0, 1]);
    }
  });
});
