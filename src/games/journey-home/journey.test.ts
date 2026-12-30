import { describe, expect, it } from "vitest";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty } from "@/lib/types";
import { clockTime, duskAt, runningClock, showClock } from "./clock";
import { budgetFor, createJourneys, nearestFirst, PASSENGERS, practiceJourneys, TOTAL_PASSENGERS, type Journey } from "./generator";
import { LINES, STATIONS, type StationId } from "./network";
import { arrivals, bestTime, bestWay, fastestWay, lineTime, timeBetween, wayThrough } from "./routes";
import { BONUS, journeyBonus, MAX_PER_PASSENGER, passengerPoints } from "./score";
import { inTime, isLate, isOver, linger, passTo, planTo, startTrip, type Trip } from "./trip";

const SEEDS = Array.from({ length: 50 }, (_, i) => `seed-${i}`);
const RUNS = new Map<string, Journey[]>();
/** Every run is made only once for all tests. */
function runOf(difficulty: Difficulty, seed: string): Journey[] {
  const key = `${difficulty} ${seed}`, run = RUNS.get(key) ?? createJourneys(difficulty, seed);
  RUNS.set(key, run);
  return run;
}
const orders = (list: StationId[]): StationId[][] => (list.length < 2 ? [list] : list.flatMap((first, i) => orders(list.filter((_, k) => k !== i)).map((rest) => [first, ...rest])));
/** Drives to these cities one after the other, as the conductor does. */
function drive(journey: Journey, targets: readonly StationId[]): Trip {
  let trip = startTrip(journey);
  for (const target of targets) while (trip.at !== target && !isOver(trip)) trip = passTo(trip, planTo(trip, target).stations[1]);
  return trip;
}

describe("the fastest way", () => {
  it("follows real lines and adds up", () => {
    for (const { id: from } of STATIONS) for (const { id: to } of STATIONS) {
      const way = fastestWay(from, to);
      expect(way.stations[0]).toBe(from);
      expect(way.stations.at(-1)).toBe(to);
      expect(way.stations.slice(1).reduce((sum, id, i) => sum + lineTime(way.stations[i], id), 0)).toBe(way.halves);
      expect(way.halves).toBe(timeBetween(from, to));
    }
    for (const [a, b, halves] of LINES) expect(timeBetween(a, b)).toBeLessThanOrEqual(halves);
  });

  it("finds the best order as trying out all of them does", () => {
    for (const seed of SEEDS.slice(0, 12)) for (const { start, homes, best } of runOf("medium", seed)) {
      const tried = Math.min(...orders(homes).map((order) => wayThrough(start, order).halves));
      expect(best).toBe(tried);
      expect(bestTime(start, homes)).toBe(tried);
      const way = bestWay(start, homes), times = arrivals(way.stations, homes);
      expect(way.halves).toBe(tried);
      expect(times.size).toBe(homes.length);
      expect(Math.max(...times.values())).toBe(tried);
    }
  });
});

describe("the journeys of a run", () => {
  it("can all be made in time, on every level", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const seed of SEEDS) {
      const journeys = runOf(difficulty, seed);
      expect(journeys.map(({ homes }) => homes.length)).toEqual([...PASSENGERS]);
      for (const journey of journeys) {
        const { start, homes, best, bestStations, budget } = journey, order = [...arrivals(bestStations, homes)].sort((a, b) => a[1] - b[1]).map(([id]) => id), trip = drive(journey, order);
        expect(homes).not.toContain(start);
        expect(best).toBeLessThan(budget);
        expect(trip.used).toBe(best);
        expect(isOver(trip) && !isLate(trip)).toBe(true);
        expect(inTime(trip)).toBe(homes.length);
      }
      const homes = journeys.flatMap((journey) => journey.homes);
      expect(homes).toHaveLength(TOTAL_PASSENGERS);
      expect(new Set(homes).size).toBe(TOTAL_PASSENGERS);
      expect(new Set(journeys.map(({ start }) => start)).size).toBe(4);
    }
  });

  it("are the same for the same seed and different for others", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) expect(createJourneys(difficulty, "duel")).toEqual(createJourneys(difficulty, "duel"));
    const runs = SEEDS.map((seed) => runOf("easy", seed).map(({ start, homes }) => [start, ...homes].join()).join("|"));
    expect(new Set(runs).size).toBe(SEEDS.length);
    const used = new Set(SEEDS.flatMap((seed) => runOf("easy", seed).flatMap(({ homes }) => homes)));
    expect(used.size).toBe(STATIONS.length);
  });

  it("start with cities that were not asked lately", () => {
    const seen = createJourneys("easy", "first").flatMap(({ homes }) => homes), next = createJourneys("easy", "second", { seen, missed: [] }).flatMap(({ homes }) => homes);
    expect(next.filter((id) => !seen.includes(id)).length).toBeGreaterThanOrEqual(STATIONS.length - seen.length - 3);
  });

  it("leave less time on harder levels and punish always taking the nearest home", () => {
    const share = (difficulty: Difficulty) => { let sum = 0; for (const seed of SEEDS) for (const { best, budget } of runOf(difficulty, seed)) sum += budget / best; return sum / (SEEDS.length * 4); };
    const [easy, medium, hard] = DIFFICULTIES_FOR_TEST.map(share);
    expect(easy).toBeGreaterThan(medium + 0.08);
    expect(medium).toBeGreaterThan(hard + 0.05);
    for (let best = 4; best < 100; best++) for (let index = 0; index < 4; index++) expect(budgetFor("hard", index, best)).toBeGreaterThanOrEqual(best + 2);
    const late = (index: number) => SEEDS.filter((seed) => { const { start, homes, budget } = runOf("hard", seed)[index]; return nearestFirst(start, homes) > budget; }).length / SEEDS.length;
    expect(late(3)).toBeGreaterThan(0.4);
    expect(late(0)).toBeLessThan(0.15);
  });

  it("practise only the passengers who were late", () => {
    for (const count of [1, 4, 6, 11]) {
      const missed = new Set<string>(STATIONS.slice(3, 3 + count).map(({ id }) => id)), journeys = practiceJourneys("hard", "again", missed);
      expect(journeys.flatMap(({ homes }) => homes).sort()).toEqual([...missed].sort());
      for (const { start, homes, best, budget } of journeys) { expect(homes.length).toBeLessThanOrEqual(5); expect(homes).not.toContain(start); expect(best).toBeLessThan(budget); }
    }
  });
});

describe("a trip", () => {
  const journey: Journey = { start: "beijing", homes: ["shijiazhuang", "wuhan"], best: 0, bestStations: [], budget: 8 };
  it("lets people off as the train passes, and counts the time", () => {
    const trip = drive(journey, ["wuhan"]);
    expect([...trip.home.keys()]).toEqual(["shijiazhuang", "wuhan"]);
    expect(trip.home.get("shijiazhuang")).toBe(timeBetween("beijing", "shijiazhuang"));
    expect(trip.used).toBe(timeBetween("beijing", "wuhan"));
    expect(isOver(trip)).toBe(true);
    expect(startTrip(journey).home.size).toBe(0);
  });
  it("loses time by asking for the way", () => {
    const asked = linger(startTrip(journey), 1);
    expect(asked.used).toBe(1);
    expect(asked.at).toBe("beijing");
    expect(isLate(linger(asked, 8))).toBe(true);
  });
});

describe("the points", () => {
  it("never exceed 200 times the level for each passenger, and 3,450 times the level in a run", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) {
      const m = DIFFICULTY_MULTIPLIER[difficulty];
      let sum = 0, streak = 0;
      for (const count of PASSENGERS) {
        for (let i = 0; i < count; i++) sum += passengerPoints(difficulty, streak++);
        sum += journeyBonus(difficulty, count, { used: 10, best: 10, budget: 14 });
      }
      // The server checks results against these numbers: src/lib/score-rules.ts.
      expect(sum).toBe(3450 * m);
      expect(sum).toBeLessThanOrEqual(TOTAL_PASSENGERS * MAX_PER_PASSENGER * m);
      for (let before = 0; before < 40; before++) expect(passengerPoints(difficulty, before)).toBeLessThanOrEqual(150 * m);
    }
  });
  it("reward an early arrival and nothing after eight", () => {
    const at = (used: number) => journeyBonus("easy", 4, { used, best: 20, budget: 30 });
    expect(at(20)).toBe(BONUS * 4);
    expect(at(18)).toBe(BONUS * 4);
    expect(at(25)).toBe(BONUS * 2);
    expect(at(30)).toBe(0);
    expect(at(31)).toBe(0);
    for (let used = 20; used < 30; used++) expect(at(used + 1)).toBeLessThan(at(used));
  });
});

describe("the clock", () => {
  it("counts towards eight in the evening", () => {
    expect(showClock(clockTime(0))).toBe("20:00");
    expect(showClock(clockTime(3))).toBe("18:30");
    expect(clockTime(40)).toEqual({ hour: 0, minute: 0, daysBefore: 0 });
    expect(clockTime(41)).toEqual({ hour: 23, minute: 30, daysBefore: 1 });
    expect(clockTime(40 + 49)).toEqual({ hour: 23, minute: 30, daysBefore: 2 });
    expect(showClock(clockTime(-9))).toBe("00:30");
  });
  it("runs smoothly in between", () => {
    for (let left = -12; left < 100; left++) expect(runningClock(left)).toBe(showClock(clockTime(left)));
    expect(runningClock(2.5)).toBe("18:45");
    expect(runningClock(2.02)).toBe("18:55");
    for (let left = -10; left < 100; left += 0.25) { expect(duskAt(left)).toBeGreaterThanOrEqual(0); expect(duskAt(left)).toBeLessThanOrEqual(1); }
    expect(duskAt(16)).toBe(0);
    expect(duskAt(0)).toBe(1);
  });
});
