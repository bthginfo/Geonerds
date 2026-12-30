import { readFileSync } from "node:fs";
import { geoContains, geoDistance } from "d3-geo";
import { describe, expect, it } from "vitest";
import { parseCountries } from "@/lib/geo";
import { FACTS } from "./facts";
import { BENDS, TALL, WIDE } from "./map-data";
import { JOURNEY_HOME_MESSAGES } from "./messages";
import { LINES, STATIONS, stationOf } from "./network";
import { timeBetween } from "./routes";
import { TEXTS } from "./texts";
import { fitMap, nameSpot, neighbourTowards, pickStation, railOf, signSpot, spot } from "./view";

const FRAMES = [[360, 400], [390, 418], [390, 584], [768, 740], [558, 390], [381, 375], [947, 664], [1066, 844]] as const;

describe("the railway network of the journey home", () => {
  it("has 36 different stations with both names, a place and a fact each", () => {
    expect(STATIONS).toHaveLength(36);
    expect(new Set(STATIONS.map(({ id }) => id)).size).toBe(36);
    for (const locale of ["en", "de"] as const) {
      expect(new Set(STATIONS.map(({ name }) => name[locale])).size).toBe(36);
      expect(Object.keys(FACTS[locale]).sort()).toEqual(STATIONS.map(({ id }) => id).sort());
      for (const [id, fact] of Object.entries(FACTS[locale])) {
        expect(fact.length, `${locale} ${id}`).toBeGreaterThan(30);
        expect(fact.length, `${locale} ${id}`).toBeLessThanOrEqual(122);
        expect(fact, `${locale} ${id}`).toMatch(/[.!“]$/);
        expect(fact, `${locale} ${id}`).not.toMatch(/ [–—-] | · |'|"/);
      }
    }
  });

  it("places every station in China, or in a harbour of the coast that the outline rounds off", () => {
    const china = parseCountries(JSON.parse(readFileSync("public/geo/countries-10m.json", "utf8"))).filter(({ id, properties }) => id === "156" || id === "344" || /Hong Kong/.test(properties.name));
    for (const { id, at: [lat, lng] } of STATIONS) {
      const near = Array.from({ length: 9 }, (_, i) => (i ? [lng + Math.cos(i) * 0.12, lat + Math.sin(i) * 0.12] : [lng, lat]) as [number, number]);
      expect(near.some((point) => china.some((country) => geoContains(country as never, point))), id).toBe(true);
    }
  });

  it("joins them all with real lines of a believable speed", () => {
    expect(LINES.length).toBeGreaterThanOrEqual(50);
    expect(new Set(LINES.map(([a, b]) => [a, b].sort().join())).size).toBe(LINES.length);
    for (const [a, b, halves] of LINES) {
      const [from, to] = [stationOf(a).at, stationOf(b).at], km = geoDistance([from[1], from[0]], [to[1], to[0]]) * 6371;
      // Times are rounded to half hours, so up to a quarter of an hour may be missing or too much.
      const slowest = km / (halves / 2 + 0.25), fastest = km / Math.max(0.1, halves / 2 - 0.25);
      expect(Number.isInteger(halves) && halves >= 1, `${a}-${b}`).toBe(true);
      expect(slowest, `${a}-${b} is too fast`).toBeLessThan(290);
      expect(fastest, `${a}-${b} is too slow`).toBeGreaterThan(40); // the train to Haikou crosses the sea on a ferry
    }
    for (const { id } of STATIONS) expect(timeBetween("beijing", id), id).toBeLessThan(80);
    expect(BENDS).toHaveLength(LINES.length);
  });

  it("offers junctions as a help on medium, but not most of the map", () => {
    const junctions = STATIONS.filter((station) => station.junction).length;
    expect(junctions).toBeGreaterThanOrEqual(6);
    expect(junctions).toBeLessThan(STATIONS.length / 3);
  });
});

describe("the map of the journey home", () => {
  const inside = ([x, y]: readonly number[], flat: readonly number[]) => {
    let within = false;
    for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) if (flat[i + 1] > y !== flat[j + 1] > y && x < ((flat[j] - flat[i]) * (y - flat[i + 1])) / (flat[j + 1] - flat[i + 1]) + flat[i]) within = !within;
    return within;
  };
  it("keeps every station on land and true to its direction", () => {
    for (const layout of [TALL, WIDE]) {
      for (const { id } of STATIONS) expect(layout.land.some((ring) => inside(layout.stations[id], ring)), id).toBe(true);
      const off: number[] = [];
      for (const [a, b] of LINES) {
        const [ax, ay] = layout.stations[a], [bx, by] = layout.stations[b], [from, to] = [stationOf(a).at, stationOf(b).at];
        const drawn = Math.atan2(ay - by, bx - ax), real = Math.atan2(to[0] - from[0], (to[1] - from[1]) * Math.cos((35 * Math.PI) / 180)), turn = Math.abs(drawn - real) % (2 * Math.PI);
        off.push((Math.min(turn, 2 * Math.PI - turn) * 180) / Math.PI);
      }
      off.sort((x, y) => x - y);
      expect(off[Math.floor(off.length / 2)]).toBeLessThan(14);
      expect(off[off.length - 1]).toBeLessThan(35);
    }
  });

  it("gives every finger a station of its own, at every size", () => {
    for (const [width, height] of FRAMES) {
      const view = fitMap(width, height), spots = STATIONS.map(({ id }) => ({ id, at: spot(view, id) }));
      for (const { id, at: [x, y] } of spots) {
        expect(x > 6 && x < width - 6 && y > 6 && y < height - 6, `${id} at ${width}`).toBe(true);
        for (let i = 0; i < 8; i++) expect(pickStation(view, x + Math.cos(i) * 19, y + Math.sin(i) * 19), `${id} at ${width}`).toBe(id);
        const [nx, ny] = nameSpot(view, id);
        expect(nx > 14 && nx < width - 14 && ny > 5 && ny < height - 5, `name of ${id} at ${width}`).toBe(true);
        const [sx, sy] = signSpot(view, id);
        expect(Math.hypot(sx - x, sy - y)).toBeLessThan(18 * view.ui);
      }
      expect(pickStation(view, width / 2, -200)).toBeNull();
    }
  });

  it("shows one piece of gold for every half hour", () => {
    const view = fitMap(390, 584);
    LINES.forEach(([, , halves], i) => {
      const { points, piece, gap } = railOf(view, i), long = points.slice(1).reduce((sum, [x, y], k) => sum + Math.hypot(x - points[k][0], y - points[k][1]), 0);
      expect(long / (piece + gap)).toBeCloseTo(halves, 1);
    });
  });

  it("reaches every city with the arrow keys", () => {
    for (const [width, height] of [[390, 584], [947, 664]]) {
      const view = fitMap(width, height), seen = new Set([STATIONS[0].id]), queue = [STATIONS[0].id];
      while (queue.length) {
        const here = queue.shift()!;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const next = neighbourTowards(view, here, dx, dy); if (!seen.has(next)) { seen.add(next); queue.push(next); } }
      }
      expect(seen.size).toBe(STATIONS.length);
    }
  });
});

describe("the words of the journey home", () => {
  it("has the four messages that other pages need, in the form they need", () => {
    const keys = ["games.journey-home.name", "games.journey-home.short", "howto.journey-home", "journeyhome.setupNote"];
    const rules = (["en", "de"] as const).map((locale) => {
      const messages = JOURNEY_HOME_MESSAGES[locale];
      expect(Object.keys(messages).sort()).toEqual([...keys].sort());
      expect(messages["games.journey-home.short"].length).toBeLessThanOrEqual(58);
      const [lead, ...lines] = messages["howto.journey-home"].split("\n");
      expect(lead.length).toBeLessThanOrEqual(192);
      for (const line of lines) expect(line).toMatch(/^[^:]{2,12}: \S/);
      return lines.length;
    });
    expect(rules[0]).toBe(rules[1]);
  });

  it("writes hours the way each language does", () => {
    expect(TEXTS.en.hours(5)).toBe("2.5\u00a0h");
    expect(TEXTS.de.hours(5)).toBe("2,5\u00a0h");
  });

  it("sets the goal with words for numbers, so that no digit stands next to the hour", () => {
    expect([1, 3, 6].map(TEXTS.de.goal)).toEqual(["Bring deinen Fahrgast bis 20 Uhr nach Hause", "Bring alle drei bis 20 Uhr nach Hause", "Bring alle sechs bis 20 Uhr nach Hause"]);
    expect([1, 3, 6].map(TEXTS.en.goal)).toEqual(["Get your passenger home by eight", "Get all three home by eight", "Get all six home by eight"]);
    for (const { goal, dayBefore } of [TEXTS.en, TEXTS.de]) for (const text of [...[1, 2, 3, 4, 5, 6].map(goal), ...[1, 2].map(dayBefore)]) expect(text.replace("20 Uhr", "")).not.toMatch(/\d|undefined/);
  });

  it("counts the days down to New Year under the clock", () => {
    expect([TEXTS.de.eve(2), TEXTS.de.eve(1), TEXTS.de.today]).toEqual(["3 Tage vor Neujahr", "2 Tage vor Neujahr", "Tag vor Neujahr"]);
    expect([TEXTS.en.eve(2), TEXTS.en.eve(1), TEXTS.en.today]).toEqual(["2 days before", "day before", "New Year’s Eve"]);
  });
});
