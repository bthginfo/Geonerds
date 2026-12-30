import { describe, expect, it } from "vitest";
import { angleBetween, toVec3, type LatLng } from "@/components/globe/math";
import { getCountryByCca3 } from "@/data/countries";
import { DIFFICULTIES_FOR_TEST as LEVELS } from "@/games/season-test-kit";
import { scoreIssue } from "@/lib/score-rules";
import { encore } from "./encore";
import { BOWLS, closeness, planRun, planScore, RUN, startOf } from "./plan";
import { continentsOf, POOLS, TINY } from "./pool";
import { colourAt, mixPlaces, nextPowder, placeOf, POWDERS, shadeOf } from "./powders";
import { choose, GRACE, isOver, maxMissPoints, maxPoints, passTime, RULES, sameView, startRun, throwFrom, type Landing, type RunState } from "./rules";
import { TEXTS } from "./texts";

const SEEDS = Array.from({ length: 60 }, (_, i) => `seed-${i}`);
const start = (level: (typeof LEVELS)[number], seed = "one", practice = false) => { const plan = planRun(seed, level); return startRun(plan.codes, plan.powders, level, practice, closeness); };
const HIT = (code: string): Landing => ({ hit: code, good: true, km: 0 }), FAR: Landing = { hit: "NZL", good: false, km: 9000 }, CLOSE: Landing = { hit: "CHE", good: false, km: 100 };
const HERE: LatLng = { lat: 10, lng: 10 };
const spot = (code: string) => { const [lat, lng] = getCountryByCca3(code)!.latlng!; return toVec3(lat, lng); };

describe("the countries of a run", () => {
  it("are known, on one level only, and enough for many runs", () => {
    const all = LEVELS.flatMap((level) => POOLS[level]);
    expect(new Set(all).size).toBe(all.length);
    for (const code of all) expect([code, Boolean(getCountryByCca3(code)?.latlng), continentsOf(code).length > 0]).toEqual([code, true, true]);
    for (const level of LEVELS) expect(POOLS[level].length).toBeGreaterThanOrEqual(3 * RUN);
    for (const code of TINY) expect(all).toContain(code);
  });
  it("are fifteen different ones from all over the world", () => {
    for (const level of LEVELS) {
      for (const seed of SEEDS) {
        const { codes, powders } = planRun(seed, level);
        expect(new Set(codes).size).toBe(RUN);
        expect(new Set(powders).size).toBe(POWDERS);
        for (const code of codes) expect(POOLS[level]).toContain(code);
        expect(new Set(codes.map((code) => continentsOf(code)[0])).size).toBeGreaterThanOrEqual(3);
        expect(codes.filter((code) => TINY.has(code)).length).toBeLessThanOrEqual(4);
      }
    }
  });
  it("are the same for the same seed and vary between seeds", () => {
    for (const level of LEVELS) {
      expect(planRun("duel", level)).toEqual(planRun("duel", level));
      expect(new Set(SEEDS.map((seed) => planRun(seed, level).codes.join())).size).toBe(SEEDS.length);
      expect(new Set(SEEDS.flatMap((seed) => planRun(seed, level).codes)).size).toBeGreaterThan(POOLS[level].length * 0.95);
    }
  });
  it("bring back what was missed and leave out what was just played", () => {
    const seen = [...POOLS.easy].slice(0, 20), { codes } = planRun("again", "easy", { seen, missed: seen.slice(0, 2) });
    expect(codes).toEqual(expect.arrayContaining(seen.slice(0, 2)));
    expect(codes.filter((code) => seen.includes(code))).toHaveLength(2);
  });
  it("stand in an order in which two of three open bowls mostly go together", () => {
    for (const level of LEVELS) {
      const scores = SEEDS.map((seed) => planScore(planRun(seed, level).codes.map(spot)));
      expect(scores.reduce((sum, score) => sum + score, 0) / scores.length).toBeGreaterThan(RUN * 0.55);
    }
  });
  it("are not simply in the middle when the run begins", () => {
    for (const level of LEVELS) for (const seed of SEEDS) { const { start: { lat, lng }, codes } = planRun(seed, level); expect(Math.abs(lat)).toBeLessThanOrEqual(50); expect(startOf(codes)).toEqual({ lat, lng }); }
    expect(startOf(["DEU"])).not.toEqual({ lat: 51, lng: 9 });
  });
  it("get harder from level to level", () => {
    const area = (level: (typeof LEVELS)[number]) => { const all = POOLS[level].map((code) => getCountryByCca3(code)!.area).sort((a, b) => a - b); return all[all.length >> 1]; };
    expect(area("easy")).toBeGreaterThan(area("medium") * 3);
    expect(area("medium")).toBeGreaterThan(area("hard") * 3);
    expect(RULES.easy.near).toBeGreaterThan(RULES.medium.near);
    expect(RULES.medium.near).toBeGreaterThan(RULES.hard.near);
    expect([RULES.easy.distance, RULES.medium.distance, RULES.medium.way, RULES.hard.way]).toEqual([true, false, true, false]);
  });
});

describe("the bowls", () => {
  /** Plays a run with a rule for choosing the bowl, and hits everything. */
  const play = (level: (typeof LEVELS)[number], pick: (state: RunState, step: number) => number, seed = "one", practice = false) => {
    let state = start(level, seed, practice);
    const opened: string[] = [];
    for (let step = 0; !isOver(state); step++) {
      expect(state.bowls.filter(Boolean)).toHaveLength(Math.min(BOWLS, state.codes.length - state.done.length));
      const open = state.bowls.flatMap((bowl) => (bowl ? [bowl] : []));
      expect(new Set(open.map((bowl) => bowl.powder)).size).toBe(open.length);
      expect(state.bowls[state.active]).not.toBeNull();
      let slot = pick(state, step) % state.bowls.length;
      while (!state.bowls[slot]) slot = (slot + 1) % state.bowls.length;
      state = choose(state, slot);
      expect(state.active).toBe(slot);
      const outcome = throwFrom(state, slot, HIT(state.bowls[slot]!.code), HERE, closeness)!;
      opened.push(outcome.bowl.code);
      state = outcome.state;
    }
    return { state, opened };
  };
  it("ask for the same fifteen countries whatever is thrown first", () => {
    for (const level of LEVELS) {
      const codes = [...planRun("one", level).codes].sort();
      for (const pick of [() => 0, () => 1, () => 2, (_: RunState, step: number) => step * 7]) {
        const { state, opened } = play(level, pick);
        expect([...opened].sort()).toEqual(codes);
        expect(state.done.map((done) => done.round).sort((a, b) => a - b)).toEqual(codes.map((_, i) => i));
        expect(state.bowls.every((bowl) => bowl === null)).toBe(true);
      }
    }
  });
  it("rather take a powder that was not thrown next door", () => {
    expect(nextPowder([0, 1], [{ powder: 2, closeness: 0.9 }], [2, 5, 3, 4, 6, 0, 1])).toBe(5);
    expect(closeness("DEU", "DEU")).toBe(1);
    expect(closeness("DEU", "POL")).toBeGreaterThan(0.5);
    expect(closeness("DEU", "BRA")).toBeLessThan(0.01);
  });
  it("hold two handfuls", () => {
    const first = throwFrom(start("easy"), 1, FAR, HERE, closeness)!;
    expect([first.kind, first.near, first.state.bowls[1]!.thrown, first.state.done.length]).toEqual(["again", false, 1, 0]);
    const second = throwFrom(first.state, 1, CLOSE, HERE, closeness)!;
    expect([second.kind, second.done!.end, second.done!.points, second.done!.picked]).toEqual(["gone", "near", 20, "CHE"]);
    expect(second.state.bowls[1]!.code).toBe(second.state.codes[3]);
    // One near miss is enough, whichever throw it was.
    const other = throwFrom(throwFrom(start("medium"), 0, CLOSE, HERE, closeness)!.state, 0, FAR, HERE, closeness)!;
    expect([other.done!.end, other.done!.points, other.done!.good]).toEqual(["near", 30, false]);
    const late = throwFrom(throwFrom(start("hard"), 0, FAR, HERE, closeness)!.state, 0, HIT("X"), HERE, closeness)!;
    expect([late.done!.end, late.done!.points, late.done!.good]).toEqual(["second", 100, true]);
    expect(throwFrom({ ...first.state, bowls: [null, null, null] }, 0, FAR, HERE, closeness)).toBeNull();
  });
  it("pay more for every further hit from the same view", () => {
    let state = start("easy"), sum = 0;
    const points = [100, 125, 150, 175, 200, 200, 200];
    for (const [i, expected] of points.entries()) {
      // A shaky finger turns the globe a little.
      const outcome = throwFrom(state, state.active, HIT("X"), { lat: 10 + (i % 3), lng: 10 - (i % 4) }, closeness)!;
      expect([i, outcome.done!.points, outcome.done!.views, outcome.done!.extra]).toEqual([i, expected, i + 1, expected - 100]);
      state = outcome.state;
      sum += expected;
    }
    // A miss does not end the row, turning does.
    state = throwFrom(state, state.active, FAR, { lat: 10, lng: 60 }, closeness)!.state;
    expect(throwFrom(state, state.active, HIT("X"), { lat: 11, lng: 10 }, closeness)!.done).toMatchObject({ end: "second", points: 150 });
    expect(throwFrom(state, (state.active + 1) % 3, HIT("X"), { lat: 11, lng: 40 }, closeness)!.done).toMatchObject({ points: 100, views: 1 });
    expect(state.done.reduce((all, done) => all + done.points, 0)).toBe(sum);
    expect(sameView({ lat: 0, lng: 179 }, { lat: 0, lng: -179 })).toBe(true);
  });
  it("never bring more than the limit, and the best run passes the check of the leaderboard", () => {
    // 100, 125, 150, 175 and then 200 for each of the other eleven: no run can bring more. Medium rounds two halves up.
    const best = { easy: 2750, medium: 4126, hard: 5500 };
    for (const level of LEVELS) {
      const { state } = play(level, () => 0), score = state.done.reduce((sum, done) => sum + done.points, 0);
      expect(score).toBe(best[level]);
      expect(Math.max(...state.done.map((done) => done.points))).toBe(maxPoints(level));
      expect([maxPoints(level), maxMissPoints(level)]).toEqual({ easy: [200, 20], medium: [300, 30], hard: [400, 40] }[level]);
      expect(scoreIssue({ gameId: "powder-planet", difficulty: level, mode: "choice", score, correct: RUN, total: RUN, bestStreak: RUN, durationMs: RUN * 1200, createdAt: 0 })).toBeNull();
      expect(scoreIssue({ gameId: "powder-planet", difficulty: level, mode: "choice", score: maxMissPoints(level) * RUN, correct: 0, total: RUN, bestStreak: 0, durationMs: RUN * 1200, createdAt: 0 })).toBeNull();
    }
  });
  it("run out on hard only, and not while practising", () => {
    expect([start("easy").timed, start("medium").timed, start("hard").timed, start("hard", "one", true).timed]).toEqual([false, false, true, false]);
    let state = start("hard");
    const waited = passTime(state, 44, [], closeness);
    expect(waited.gone).toBeNull();
    expect(waited.state.bowls.map((bowl) => bowl!.left)).toEqual([1, 1, 1]);
    // One at a time: the others last a little longer. Powder in the air keeps its bowl.
    const { state: next, gone } = passTime(waited.state, 2, [1], closeness);
    expect([gone!.slot, gone!.outcome.done!.end, gone!.outcome.done!.points]).toEqual([0, "late", 0]);
    expect(next.bowls.map((bowl) => bowl!.left)).toEqual([45, GRACE, GRACE]);
    // A near miss before keeps its points.
    const close = passTime(throwFrom(waited.state, 2, CLOSE, HERE, closeness)!.state, 0.5, [0, 1], closeness).state;
    expect(passTime(close, 1, [0, 1], closeness).gone!.outcome.done).toMatchObject({ end: "near", points: 40 });
    // Somebody who does nothing at all reaches the end as well.
    for (let i = 0; i < 2000 && !isOver(state); i++) state = passTime(state, 0.25, [], closeness).state;
    expect(isOver(state)).toBe(true);
    expect(state.done.every((done) => done.points === 0)).toBe(true);
    expect(passTime(start("easy"), 999, [], closeness).gone).toBeNull();
  });
});

describe("the powders", () => {
  it("mix to clear colours only, never to brown or grey", () => {
    for (let i = 0; i < 360; i++) { const { l, c } = shadeOf(colourAt(i / 360)); expect(c, `chroma at ${i}`).toBeGreaterThan(0.11); expect(l, `lightness at ${i}`).toBeGreaterThan(0.56); }
    for (let a = 0; a < POWDERS; a++) for (let b = 0; b < POWDERS; b++) { expect(mixPlaces(placeOf(a), placeOf(b), 0)).toBeCloseTo(placeOf(a)); const end = mixPlaces(placeOf(a), placeOf(b), 1); expect(Math.min(Math.abs(end - placeOf(b)), 1 - Math.abs(end - placeOf(b)))).toBeLessThan(1e-9); }
  });
});

describe("the last handfuls", () => {
  it("are one for every hit and fall where it is still white", () => {
    const painted = ["DEU", "FRA", "POL"].map((code, i) => ({ at: spot(code), powder: i }));
    for (const hits of [0, 1, 7, 15]) {
      const { facing, handfuls } = encore(painted, hits, "seed");
      expect(handfuls).toHaveLength(hits);
      expect(encore(painted, hits, "seed")).toEqual({ facing, handfuls });
      for (const [i, one] of handfuls.entries()) {
        expect(one.when).toBeGreaterThanOrEqual(0);
        expect(one.when).toBeLessThan(1);
        if (i) expect(one.when).toBeGreaterThanOrEqual(handfuls[i - 1].when);
        for (const other of painted) expect(angleBetween(one.at, other.at)).toBeGreaterThan(0.25);
      }
    }
  });
  it("begin on the side that has most colour", () => {
    const side = (codes: string[]) => encore(codes.map((code, i) => ({ at: spot(code), powder: i })), 0, "seed").facing;
    expect(Math.abs(side(["DEU", "FRA", "POL"]) - 10)).toBeLessThan(20);
    expect(Math.abs(side(["CAN", "MEX", "PER", "CHN"]) + 95)).toBeLessThan(25);
  });
});

describe("the words", () => {
  const shape = (value: unknown): unknown => (value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)])) : typeof value);
  it("exist in both languages", () => {
    expect(shape(TEXTS.de)).toEqual(shape(TEXTS.en));
    for (const x of [TEXTS.en, TEXTS.de]) for (let way = 0; way < 8; way++) expect(x.wayFar(way, 1234) + x.way(way)).not.toMatch(/undefined|NaN/);
    expect(TEXTS.de.wayFar(2, 2040)).toBe("Etwa 2.000 km weiter nach Osten.");
    expect(TEXTS.en.wayFar(2, 143)).toBe("About 140 km further east.");
  });
});
