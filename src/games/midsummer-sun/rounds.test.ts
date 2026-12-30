import { describe, expect, it } from "vitest";
import { updateRecent, type Recent } from "@/games/recent";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import { placeById } from "./places";
import { DUEL_GAP, FIND_GAP, isArab, makeRounds, minutesAt, roundCount, roundKey, type Round } from "./rounds";
import { FULL_DAY } from "./sun";

const SEEDS = Array.from({ length: 400 }, (_, index) => `seed-${index}`);
const placesOf = (round: Round) => (round.kind === "duel" ? round.places : round.kind === "find" ? round.options : [round.place]);

describe.each(DIFFICULTIES_FOR_TEST)("a run on %s", (difficulty) => {
  const runs = SEEDS.map((seed) => makeRounds(seed, difficulty));

  it("has its fixed number of rounds and never repeats a question or a city", () => {
    for (const run of runs) {
      expect(run).toHaveLength(roundCount(difficulty));
      expect(new Set(run.map(roundKey)).size).toBe(run.length);
      const cities = run.filter((round) => !(round.kind === "wreath" && round.day === "december")).flatMap(placesOf).map((place) => place.id);
      expect(new Set(cities).size).toBe(cities.length);
    }
  });

  it("crosses the globe: midnight sun, north, temperate, subtropics, tropics, south and polar night", () => {
    for (const run of runs) {
      const zones = run.flatMap((round) => (round.kind === "wreath" && round.day === "june" ? [round.place.zone] : []));
      expect([...zones].sort()).toEqual(["midnight", "north", "polar", "south", "temperate", "tropics", "warm"]);
      expect(run.flatMap((round) => (round.kind === "wreath" ? [round.place] : [])).some(isArab)).toBe(true);
    }
  });

  it("starts gently and mixes the kinds", () => {
    for (const run of runs) {
      const [first] = run, kinds = run.map((round) => round.kind), polar = run.flatMap((round, index) => (round.kind === "wreath" && (round.minutes === 0 || round.minutes === FULL_DAY) ? [index] : []));
      expect(first.kind === "wreath" && ["temperate", "warm"].includes(first.place.zone)).toBe(true);
      expect(kinds.filter((kind) => kind === "duel")).toHaveLength(1);
      expect(kinds.filter((kind) => kind === "find")).toHaveLength(1);
      expect(Math.abs(kinds.indexOf("duel") - kinds.indexOf("find"))).toBeGreaterThan(1);
      expect(polar).toHaveLength(2);
      expect(polar[1] - polar[0]).toBeGreaterThan(1);
    }
  });

  it("asks only questions with one clear answer", () => {
    for (const round of runs.flat()) {
      if (round.kind === "duel") {
        const [a, b] = round.minutes, gap = Math.abs(a - b);
        expect(gap).toBeGreaterThanOrEqual(DUEL_GAP[difficulty][0]);
        expect(gap).toBeLessThanOrEqual(DUEL_GAP[difficulty][1]);
        expect(round.minutes[round.longer]).toBe(Math.max(a, b));
      }
      if (round.kind === "find") {
        expect(round.options).toHaveLength(4);
        expect(round.options).toContain(round.place);
        for (const a of round.options) for (const b of round.options) if (a !== b) expect(Math.abs(minutesAt(a) - minutesAt(b))).toBeGreaterThanOrEqual(FIND_GAP[difficulty]);
      }
    }
  });

  it("never runs out of places, whatever the seed and whatever was played before", () => {
    let recent: Recent = { seen: [], missed: [] };
    for (let index = 0; index < 5000; index++) {
      const run = makeRounds(`many-${index}`, difficulty, index % 2 ? recent : undefined);
      if (run.length !== roundCount(difficulty) || run.some((round) => placesOf(round).some((place) => !place))) throw new Error(`seed many-${index}`);
      if (index % 2) recent = updateRecent(recent, run.map((round, at) => ({ key: round.key, good: at % 3 > 0 })));
    }
  });

  it("is the same for both sides of a duel", () => {
    for (const seed of SEEDS.slice(0, 20)) expect(makeRounds(seed, difficulty)).toEqual(makeRounds(seed, difficulty));
  });

  it("varies from run to run", () => {
    const keys = new Set(runs.flat().map(roundKey));
    expect(keys.size).toBeGreaterThan(difficulty === "easy" ? 80 : 140);
  });

  it("prefers what a player has not seen lately", () => {
    const seen = makeRounds("first", difficulty).map(roundKey);
    const again = SEEDS.slice(0, 40).flatMap((seed) => makeRounds(seed, difficulty, { seen, missed: [] }).map(roundKey)).filter((key) => key.startsWith("june:") && seen.includes(key));
    // A city that filled a gap for the Arab world may come back, but hardly ever.
    expect(again.length).toBeLessThan(6);
  });
});

describe("the levels", () => {
  it("know more and more places", () => {
    const places = DIFFICULTIES_FOR_TEST.map((difficulty) => new Set(SEEDS.flatMap((seed) => makeRounds(seed, difficulty)).flatMap(placesOf).map((place) => place.id)));
    expect(places[0].size).toBeLessThan(places[1].size);
    expect(places[1].size).toBeLessThan(places[2].size);
    for (const id of places[0]) expect(placeById(id).level).toBe(1);
    for (const id of places[1]) expect(placeById(id).level).toBeLessThanOrEqual(2);
  });

  it("bring a city back in December on hard only, after it was asked for June", () => {
    for (const seed of SEEDS) {
      for (const difficulty of ["easy", "medium"] as const) expect(makeRounds(seed, difficulty).some((round) => round.kind === "wreath" && round.day === "december")).toBe(false);
      const run = makeRounds(seed, "hard"), at = run.findIndex((round) => round.kind === "wreath" && round.day === "december"), back = run[at];
      expect(at).toBeGreaterThanOrEqual(8);
      if (back.kind !== "wreath") throw new Error("no December round");
      const before = run.findIndex((round) => round.kind === "wreath" && round.day === "june" && round.place.id === back.place.id);
      expect(before).toBeGreaterThanOrEqual(0);
      expect(at - before).toBeGreaterThanOrEqual(2);
      expect(back.minutes).toBeGreaterThan(0);
      expect(back.minutes).toBeLessThan(FULL_DAY);
    }
  });
});
