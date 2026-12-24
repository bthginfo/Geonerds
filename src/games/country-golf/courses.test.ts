import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { puzzleSeed } from "@/games/puzzle-kit";
import { scoreIssue } from "@/lib/score-rules";
import type { Difficulty, RunResult } from "@/lib/types";
import { ALL_TEES, HOLES, buildRound, holePoints, isGood, shareText, verdict, type HoleResult } from "./courses";
import { CUP_R, MAX_RANGE, MAX_STROKES, buildCourse, clearance, roll, strike, type CourseFile } from "./physics";
import proofs from "./proofs.json";

const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard"];
const folder = resolve(process.cwd(), "public/golf"), ids = [...new Set(ALL_TEES.map((tee) => tee.cca3))];
const read = (cca3: string) => readFileSync(resolve(folder, `${cca3.toLowerCase()}.json`), "utf8");

describe("a round", () => {
  it("has nine holes in nine countries from around the world", () => {
    for (const difficulty of DIFFICULTIES) for (let i = 0; i < 60; i++) {
      const round = buildRound(difficulty, `test:${i}`), regions = round.map((tee) => getCountryByCca3(tee.cca3)?.region);
      expect(round).toHaveLength(HOLES);
      expect(new Set(round.map((tee) => tee.cca3)).size).toBe(HOLES);
      expect(new Set(regions).size).toBeGreaterThanOrEqual(3);
      expect(regions.filter((region) => region === "Europe").length).toBeLessThanOrEqual(4);
    }
  });

  it("asks easier places on easy", () => {
    for (let i = 0; i < 40; i++) expect(buildRound("easy", `e${i}`).every((tee) => tee.known <= 2 && tee.level <= 2)).toBe(true);
  });

  it("is the same for everybody on one day and another one the next", () => {
    const seed = (difficulty: Difficulty, day: string) => puzzleSeed("country-golf", { variant: "daily", difficulty, now: new Date(`${day}T15:00:00Z`) });
    const round = (difficulty: Difficulty, day: string) => buildRound(difficulty, seed(difficulty, day)).map((tee) => tee.id).join();
    for (const difficulty of DIFFICULTIES) {
      expect(round(difficulty, "2027-01-05")).toBe(round(difficulty, "2027-01-05"));
      expect(round(difficulty, "2027-01-05")).not.toBe(round(difficulty, "2027-01-06"));
    }
    expect(round("medium", "2027-01-05")).not.toBe(round("hard", "2027-01-05"));
  });

  it("gives both sides of a duel the same holes", () => {
    expect(buildRound("hard", "duel-7").map((tee) => tee.id)).toEqual(buildRound("hard", "duel-7").map((tee) => tee.id));
  });

  it("prefers holes not played lately and brings back some mistakes", () => {
    const seen = ALL_TEES.filter((_, i) => i % 3 === 0).map((tee) => tee.id), missed = ["ESP-1", "ITA-1"].filter((id) => ALL_TEES.some((tee) => tee.id === id)), round = buildRound("easy", "again", { seen, missed }).map((tee) => tee.id);
    expect(missed.every((id) => round.includes(id))).toBe(true);
    expect(round.filter((id) => seen.includes(id) && !missed.includes(id))).toHaveLength(0);
  });
});

describe("scoring", () => {
  const result = (strokes: number, par: number, holed = true): HoleResult => ({ id: "ESP-1", cca3: "ESP", strokes, par, holed, points: 0 });

  it("never exceeds what the server accepts", () => {
    for (const difficulty of DIFFICULTIES) for (let par = 2; par <= 6; par++) for (let strokes = 1; strokes <= MAX_STROKES; strokes++) for (const holed of [true, false]) {
      const good = isGood(result(strokes, par, holed)), score = HOLES * holePoints(strokes, par, holed, difficulty);
      expect(scoreIssue({ gameId: "country-golf", mode: "choice", difficulty, correct: good ? HOLES : 0, total: HOLES, score, durationMs: 180_000 } as RunResult)).toBeNull();
    }
  });

  it("pays more for fewer strokes and nothing for a ball that was picked up", () => {
    const points = [1, 2, 3, 4, 5, 6, 7].map((strokes) => holePoints(strokes, 4, true, "easy"));
    expect(points).toEqual([300, 300, 260, 200, 100, 60, 30]);
    expect(holePoints(MAX_STROKES, 4, false, "hard")).toBe(0);
  });

  it("has a word for every result", () => {
    expect([result(1, 3), result(2, 5), result(2, 4), result(2, 3), result(3, 3), result(4, 3), result(5, 3), result(7, 3), result(8, 3, false)].map(verdict)).toEqual(["ace", "albatross", "eagle", "birdie", "par", "bogey", "double", "over", "pickedUp"]);
  });

  it("shares the card without giving places away", () => {
    const card = [result(1, 2), result(2, 3), result(3, 3), result(4, 3), result(8, 3, false)];
    expect(shareText("GeoNerds Country Golf #5 (Easy)", card, "4 over par, 18 strokes")).toBe("GeoNerds Country Golf #5 (Easy)\n⛳ 🌟🟢⚪ 🟡⚫\n4 over par, 18 strokes\ngeo-nerds.com");
  });
});

describe("the shipped courses", () => {
  it("cover many countries, and every file is on the list", () => {
    expect(ids.length).toBeGreaterThanOrEqual(60);
    expect(readdirSync(folder).sort()).toEqual(ids.map((id) => `${id.toLowerCase()}.json`).sort());
    for (const id of ids) {
      expect(getCountryByCca3(id), id).toBeDefined();
      expect(existsSync(resolve(process.cwd(), `public/flags-true/${getCountryByCca3(id)!.flag}.svg`)), id).toBe(true);
    }
  });

  it("stay small", () => {
    const sizes = ids.map((id) => read(id).length);
    expect(Math.max(...sizes)).toBeLessThan(80 * 1024);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(3 * 1024 * 1024);
  });

  it("can all be finished within eight strokes, and their cities lie on dry land", () => {
    for (const id of ids) {
      const course = buildCourse(JSON.parse(read(id)) as CourseFile), tees = ALL_TEES.filter((tee) => tee.cca3 === id);
      expect(course.holes.map((hole) => hole.id)).toEqual(tees.map((tee) => tee.id));
      expect(course.holes.length, id).toBeGreaterThanOrEqual(4);
      for (const [name, , x, y] of course.cities) expect(clearance(course, x, y), `${id} ${name}`).toBeGreaterThan(CUP_R);
      for (const hole of course.holes) {
        const [easy, medium, hard] = hole.par, shots = (proofs as Record<string, number[]>)[hole.id], cup = { x: course.cities[hole.to][2], y: course.cities[hole.to][3] };
        expect(easy >= 2 && easy <= medium && medium <= hard && hard <= 6, hole.id).toBe(true);
        // The strokes that finished this hole when it was built must still do so, stroke by stroke.
        let ball = { x: course.cities[hole.from][2], y: course.cities[hole.from][3] }, holed = false, strokes = 0;
        for (let i = 0; i < shots.length && !holed; i += 3) {
          expect(shots[i + 2]).toBeLessThanOrEqual(MAX_RANGE);
          const end = roll(course, strike(ball, shots[i], shots[i + 1], shots[i + 2]), cup);
          strokes += end.end === "water" ? 2 : 1;
          holed = end.end === "cup";
          if (end.end === "rest") ball = { x: end.x, y: end.y };
        }
        expect(holed, `${hole.id} is not finished`).toBe(true);
        expect(strokes, hole.id).toBeLessThanOrEqual(MAX_STROKES);
      }
    }
  }, 60_000);
});
