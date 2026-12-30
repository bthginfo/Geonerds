import { describe, expect, it } from "vitest";
import { angleBetween, toVec3, wrapLng } from "@/components/globe/math";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import type { Difficulty } from "@/lib/types";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { SUNSET_CITIES } from "./cities";
import { STORIED } from "./facts";
import { pointsFor } from "./points";
import { buildRun, dayOfRun, duelDay, eveningsOf, isTrap, LEVELS, RUN_LENGTH } from "./run";
import { altitudeAt, sunsetOn, type Day } from "./sun";

const MINUTE = 60_000;
/** Ramadan comes round to every season, and duels are played on any day. */
const DAYS: Day[] = [{ year: 2027, month: 2, day: 15 }, { year: 2027, month: 6, day: 21 }, { year: 2030, month: 12, day: 26 }, { year: 2039, month: 9, day: 23 }];
const runs = (difficulty: Difficulty, seeds = 10) => DAYS.flatMap((day) => Array.from({ length: seeds }, (_, seed) => ({ day, run: buildRun(difficulty, `seed-${seed}`, day, { favourites: STORIED }) })));

describe("a run around the Earth", () => {
  it("asks for twelve different cities in the order of their sunsets, right around the Earth", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const { run } of runs(difficulty)) {
      expect(run).toHaveLength(RUN_LENGTH);
      expect(new Set(run.map((round) => round.answer.en)).size).toBe(RUN_LENGTH);
      run.forEach((round, i) => {
        if (i) { expect(round.at - run[i - 1].at).toBeGreaterThanOrEqual(LEVELS[difficulty].step * MINUTE); expect(round.from).toBeGreaterThanOrEqual(run[i - 1].at); }
        expect(round.at - round.from).toBeGreaterThan(20 * MINUTE);
      });
      expect(run[11].at - run[0].at).toBeGreaterThan(14.5 * 60 * MINUTE);
      expect(run[11].at - run[0].at).toBeLessThan(26 * 60 * MINUTE);
    }
  });
  it("has exactly one right answer, and every city is still in daylight and in the picture", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const { day, run } of runs(difficulty)) for (const round of run) {
      expect(round.options).toHaveLength(LEVELS[difficulty].options);
      expect(new Set(round.options).size).toBe(round.options.length);
      expect(round.options).toContain(round.answer);
      expect(sunsetOn(round.answer, day)).toBe(round.at);
      for (const city of round.options) {
        expect(altitudeAt(city, round.from), city.en).toBeGreaterThan(0);
        expect(angleBetween(toVec3(round.view.lat, round.view.lng), toVec3(city.lat, city.lng))).toBeLessThan((60.1 * Math.PI) / 180);
        if (city !== round.answer) expect((sunsetOn(city, day)! - round.at) / MINUTE, city.en).toBeGreaterThanOrEqual(LEVELS[difficulty].gap[0]);
        expect(city.tier).toBeLessThanOrEqual(LEVELS[difficulty].tier);
      }
    }
  });
  it("gets harder: closer calls, and latitude against longitude", () => {
    const facts = DIFFICULTIES_FOR_TEST.map((difficulty) => {
      const rounds = runs(difficulty, 12).flatMap(({ day, run }) => run.map((round) => ({ round, next: Math.min(...round.options.filter((c) => c !== round.answer).map((c) => (sunsetOn(c, day)! - round.at) / MINUTE)) })));
      const next = rounds.map((r) => r.next).sort((a, b) => a - b);
      return { median: next[next.length >> 1], traps: rounds.filter(({ round }) => round.options.some((c) => c !== round.answer && isTrap(round.answer, c))).length / rounds.length };
    });
    expect(facts[0].median).toBeGreaterThan(facts[1].median);
    expect(facts[1].median).toBeGreaterThan(facts[2].median);
    expect(facts[2].median).toBeLessThan(25);
    expect(facts[0].traps).toBe(0);
    expect(facts[2].traps).toBeGreaterThan(0.25);
  });
  it("keeps the lanterns of an easy question clearly apart, the right one furthest east", () => {
    for (const { run } of runs("easy")) for (const { answer, options } of run) for (const city of options) if (city !== answer) expect(wrapLng(answer.lng - city.lng), `${answer.en} ${city.en}`).toBeGreaterThanOrEqual(14);
  });
  it("is the same for both players of a duel and different for the next one", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) {
      const play = (seed: string) => buildRun(difficulty, seed, dayOfRun(seed, true), { favourites: STORIED });
      const first = play("duel-a"), other = play("duel-b");
      expect(play("duel-a")).toEqual(first);
      expect(other.map((r) => r.answer.en)).not.toEqual(first.map((r) => r.answer.en));
    }
    const days = Array.from({ length: 60 }, (_, i) => duelDay(`d${i}`));
    expect(new Set(days.map((day) => day.month)).size).toBeGreaterThan(9);
    for (const day of days) expect(new Date(Date.UTC(day.year, day.month - 1, day.day)).getUTCDate()).toBe(day.day);
  });
  it("takes today outside a duel and keeps that day for practising the mistakes of the run", () => {
    expect(dayOfRun("own", false, new Date(2027, 1, 9, 23, 58))).toEqual({ year: 2027, month: 2, day: 9 });
    expect(dayOfRun("own", false, new Date(2027, 1, 10, 0, 5))).toEqual({ year: 2027, month: 2, day: 9 });
    expect(dayOfRun("next", false, new Date(2027, 1, 10, 0, 5))).toEqual({ year: 2027, month: 2, day: 10 });
  });
  it("leaves out places where the sun does not set that day", () => {
    expect(eveningsOf(DAYS[1]).some(({ city }) => city.en === "Tromsø")).toBe(false);
    expect(eveningsOf(DAYS[2]).some(({ city }) => city.en === "Tromsø")).toBe(false);
    expect(eveningsOf(DAYS[0])).toHaveLength(SUNSET_CITIES.length);
    expect(eveningsOf(DAYS[1]).length).toBeGreaterThan(SUNSET_CITIES.length - 4);
  });
  it("prefers cities that were not asked lately and brings back missed ones", () => {
    const count = (recent: { seen: string[]; missed: string[] } | undefined, wanted: string[]) => Array.from({ length: 40 }, (_, i) => buildRun("medium", `r${i}`, DAYS[0], { recent })).flat().filter((round) => wanted.includes(round.answer.en)).length;
    const some = ["Cairo", "Tokyo", "Lima", "Dakar", "Astana", "Perth"];
    expect(count({ seen: some, missed: [] }, some)).toBeLessThan(count(undefined, some) * 0.6);
    expect(count({ seen: some, missed: some }, some)).toBeGreaterThan(count(undefined, some));
  });
});

describe("points", () => {
  it("never pass 150 times the level for a right answer", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) {
      const all = Array.from({ length: 20 }, (_, streak) => pointsFor(difficulty, streak));
      expect(all[0]).toBe(100 * DIFFICULTY_MULTIPLIER[difficulty]);
      expect(Math.max(...all)).toBe(150 * DIFFICULTY_MULTIPLIER[difficulty]);
    }
  });
});
