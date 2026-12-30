import { describe, expect, it } from "vitest";
import { angleBetween, distanceKm, toVec3 } from "@/components/globe/math";
import { updateRecent, type Recent } from "@/games/recent";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import { createSeededRandom } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty } from "@/lib/types";
import { citiesOf, createRounds, hasArabCity, isDetour, LEVELS, POLES, POLES_REST, ROUNDS_PER_RUN, wayBetween, type Round } from "./logic";
import { judge, judgeHeart, judgePoles, maxMissed, maxRight, reachOf, roundPoints } from "./scoring";

const SEEDS = Array.from({ length: 150 }, (_, i) => `seed-${i}`);

/** Near to far, no city twice, at most three couples of a country, no two with nearly the same middle. */
function expectVariety(difficulty: Difficulty, rounds: readonly Round[]) {
  const pairs = rounds.filter((round) => round.couple), couples = pairs.map((round) => round.couple!), ways = pairs.map((round) => round.km);
  expect(rounds).toHaveLength(ROUNDS_PER_RUN);
  expect([...ways].sort((a, b) => a - b)).toEqual(ways);
  expect(new Set(couples.flatMap((couple) => [couple.a, couple.b])).size).toBe(couples.length * 2);
  expect(couples.filter(hasArabCity).length).toBeGreaterThanOrEqual(2);
  if (difficulty === "hard") expect(couples.filter(isDetour).length).toBeGreaterThanOrEqual(3);
  const countries = couples.flatMap((couple) => [...new Set(citiesOf(couple).map((city) => city.cca3))]);
  for (const cca3 of countries) expect(countries.filter((other) => other === cca3).length).toBeLessThanOrEqual(3);
  pairs.forEach((round, i) => pairs.slice(0, i).forEach((other) => expect(distanceKm(round.middle, other.middle)).toBeGreaterThan(450)));
  const [near, between, far] = LEVELS[difficulty].map(({ from, to }) => ways.filter((km) => km >= from && km < to).length);
  expect([near, between, far]).toEqual([LEVELS[difficulty][0].count, LEVELS[difficulty][1].count, LEVELS[difficulty][2].count + couples.length - 7]);
}

describe("a run", () => {
  it("has seven couples from near to far and ends with the poles", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const seed of SEEDS) {
      const rounds = createRounds(difficulty, seed);
      expectVariety(difficulty, rounds);
      expect(new Set(rounds.map((round) => round.key)).size).toBe(ROUNDS_PER_RUN);
      expect(rounds.map((round) => round.couple === null)).toEqual([false, false, false, false, false, false, false, true]);
      expect(rounds.at(-1)!.key).toBe(POLES);
    }
  });

  it("is the same for the same seed and different for others", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) {
      expect(createRounds(difficulty, "duel")).toEqual(createRounds(difficulty, "duel"));
      expect(new Set(SEEDS.map((seed) => createRounds(difficulty, seed).map((round) => round.key).join())).size).toBeGreaterThan(145);
    }
  });

  it("asks every couple of a level sooner or later", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) {
      const asked = new Set(SEEDS.flatMap((seed) => createRounds(difficulty, seed).map((round) => round.key)));
      expect(asked.size).toBeGreaterThan(42);
    }
  });

  it("gets harder: fewer marks, longer ways, more ways through the far north and over the date line", () => {
    const mean = (difficulty: "easy" | "medium" | "hard") => SEEDS.flatMap((seed) => createRounds(difficulty, seed).slice(0, -1)).reduce((sum, round, _, all) => sum + round.km / all.length, 0);
    expect(mean("medium")).toBeGreaterThan(mean("easy") * 1.6);
    expect(mean("hard")).toBeGreaterThan(mean("medium") * 1.3);
    for (const seed of SEEDS) {
      expect(createRounds("easy", seed).every((round) => round.marked[0] && round.marked[1])).toBe(true);
      expect(createRounds("medium", seed).slice(0, -1).every((round) => round.marked[0] !== round.marked[1])).toBe(true);
      expect(createRounds("hard", seed).slice(0, -1).every((round) => !round.marked[0] && !round.marked[1])).toBe(true);
      expect(createRounds("hard", seed).filter((round) => round.couple && isDetour(round.couple)).length).toBeGreaterThanOrEqual(3);
    }
  });

  it("starts with a view that does not give the middle away, and shows both cities when both are marked", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const seed of SEEDS) for (const { view, middle, reach, a, b, couple } of createRounds(difficulty, seed)) {
      expect(distanceKm(view.at, middle)).toBeGreaterThan(reach * 1.2);
      expect(Math.abs(view.at.lat)).toBeLessThanOrEqual(86);
      if (difficulty !== "easy" || !couple) continue;
      const at = toVec3(view.at.lat, view.at.lng);
      for (const city of [a, b]) expect(angleBetween(at, toVec3(city.lat, city.lng))).toBeLessThan(view.span!);
    }
  });

  it("starts with couples the player has not seen and brings one mistake back", () => {
    const seen: string[] = [], keys = (seed: string, missed: string[] = []) => createRounds("medium", seed, { seen, missed }).slice(0, -1).map((round) => round.key);
    for (let run = 0; run < 4; run++) {
      const now = keys(`run-${run}`);
      expect(now.filter((key) => seen.includes(key)).length).toBeLessThanOrEqual(run < 3 ? 0 : 2);
      seen.push(...now);
    }
    for (const seed of SEEDS.slice(0, 20)) expect(keys(seed, [seen[2]])).toContain(seen[2]);
  });
});

describe("the round from pole to pole", () => {
  const NOTHING: Recent = { seen: [], missed: [] };
  /** What the shell remembers of a run: the key of every entry of the review. */
  const after = (rounds: readonly { key: string }[], good: (key: string) => boolean, before = NOTHING) => updateRecent(before, rounds.map(({ key }) => ({ key, good: good(key) })));

  it("ends a first run and every duel", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const seed of SEEDS.slice(0, 40)) {
      const duel = createRounds(difficulty, seed);
      expect(duel.at(-1)!.key).toBe(POLES);
      expect(createRounds(difficulty, seed, NOTHING)).toEqual(duel);
    }
  });

  it("rests while the player remembers it, right or wrong, and an eighth couple comes instead", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const seed of SEEDS) for (const right of [true, false]) {
      const memory = after(createRounds(difficulty, `${seed}-before`, NOTHING), (key) => key !== POLES || right);
      expect(memory.seen).toContain(POLES);
      const rounds = createRounds(difficulty, seed, memory);
      expect(rounds.every((round) => round.couple && round.key !== POLES)).toBe(true);
      expectVariety(difficulty, rounds);
    }
  });

  it("leaves runs with the same variety when the player has seen nearly everything", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const player of SEEDS.slice(0, 5)) {
      const luck = createSeededRandom(player);
      const met: number[] = [];
      let memory = NOTHING;
      for (let i = 0; i < 14; i++) {
        const rounds = createRounds(difficulty, `${player}-${i}`, memory);
        expectVariety(difficulty, rounds);
        if (rounds.some((round) => round.key === POLES)) met.push(i);
        if (memory.missed.some((key) => key !== POLES)) expect(rounds.some((round) => memory.missed.includes(round.key))).toBe(true);
        memory = after(rounds, () => luck() < 0.65, memory);
      }
      // First thing, then again after a rest of at least four runs.
      expect(met[0]).toBe(0);
      expect(met.length).toBeGreaterThan(1);
      for (let i = 1; i < met.length; i++) expect(met[i] - met[i - 1]).toBeGreaterThan(4);
    }
  });

  it("can be practised after a mistake: the same seed and memory deal the same run again", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const seed of SEEDS.slice(0, 40)) {
      const run = createRounds(difficulty, seed, NOTHING), only = new Set(after(run, (key) => key !== POLES).missed);
      const again = createRounds(difficulty, seed, NOTHING).filter((round) => only.has(round.key));
      expect(again).toEqual([run.at(-1)]);
      expect(again[0].couple).toBeNull();
    }
  });

  it("returns after a rest", () => {
    const later = (count: number) => after(Array.from({ length: count }, (_, i) => ({ key: `other-${i}` })), () => true, after([{ key: POLES }], () => true));
    expect(createRounds("easy", "later", later(POLES_REST - 1)).at(-1)!.key).not.toBe(POLES);
    expect(createRounds("easy", "later", later(POLES_REST)).at(-1)!.key).toBe(POLES);
  });
});

describe("the middle", () => {
  it("is as far from one city as from the other, and half the way", () => {
    for (const seed of SEEDS.slice(0, 40)) for (const { a, b, middle, km, couple } of createRounds("hard", seed)) {
      if (!couple) continue;
      expect(distanceKm(a, middle)).toBeCloseTo(km / 2, 3);
      expect(distanceKm(b, middle)).toBeCloseTo(km / 2, 3);
    }
  });

  it("of Berlin and Los Angeles lies in the Canadian Arctic, not in the Atlantic", () => {
    const { middle } = wayBetween({ lat: 52.52, lng: 13.4 }, { lat: 34.05, lng: -118.24 });
    expect(middle.lat).toBeGreaterThan(64);
    expect(middle.lng).toBeLessThan(-65);
  });
});

describe("points", () => {
  it("fall smoothly with the distance and never jump", () => {
    let before = 101;
    for (let km = 0; km <= 2500; km += 5) {
      const { points } = judge(km, 500);
      expect(points).toBeLessThanOrEqual(before);
      if (km) expect(before - points).toBeLessThan(4);
      before = points;
    }
    expect(judge(0, 500).points).toBe(100);
    expect(judge(500, 500)).toMatchObject({ good: true, spot: false });
    expect(judge(501, 500).good).toBe(false);
    expect(judge(2000, 500).points).toBe(0);
  });

  it("matter relative to the way: 200 km off is wrong for Paris and Rome, right for Tokyo and New York", () => {
    expect(judge(200, reachOf(1107)).good).toBe(false);
    expect(judge(200, reachOf(10850))).toMatchObject({ good: true, spot: true });
  });

  it("stay below the maximum the server knows", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) {
      const factor = DIFFICULTY_MULTIPLIER[difficulty];
      expect(maxRight(difficulty)).toBe(150 * factor);
      expect(maxMissed(difficulty)).toBe(66 * factor);
      for (let km = 0; km < 3000; km += 1) for (const streak of [0, 4, 9]) {
        const verdict = judge(km, 600), points = roundPoints(verdict, difficulty, streak);
        expect(points).toBeLessThanOrEqual(verdict.good ? maxRight(difficulty) : maxMissed(difficulty));
        expect(points).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("count the distance to the equator for the bear and the penguin", () => {
    for (const lng of [-170, -60, 0, 99]) expect(judgePoles({ lat: 0, lng })).toMatchObject({ km: 0, points: 100, spot: true });
    expect(judgePoles({ lat: 5, lng: 20 }).good).toBe(true);
    expect(judgePoles({ lat: -20, lng: 20 }).good).toBe(false);
    expect(judgeHeart({ lat: 0, lng: 1 }, { lat: 0, lng: 0 }, 600).km).toBeCloseTo(111.2, 1);
  });
});
