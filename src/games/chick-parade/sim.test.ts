import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dot, normalize, toLatLng, toVec3, type Vec3 } from "@/components/globe/math";
import { getCountryByCca3 } from "@/data/countries";
import { scoreIssue } from "@/lib/score-rules";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty } from "@/lib/types";
import { autoplay, eastOf, EGGS, MAX_LAT, northOf, ParadeSim, stepsApart, TOUCH, wayTo, type Input, type SimEvent } from "./sim";
import { buildWorld, EASTER, EASTER_ISLAND, isLand, ownerAt } from "./world";

const world = buildWorld(JSON.parse(readFileSync("public/geo/countries-50m.json", "utf8")));
const LEVELS: Difficulty[] = ["easy", "medium", "hard"], IDLE: Input = { way: null, goal: null }, TICK = 1 / 60;
const make = (level: Difficulty = "easy", seed = "one", options: ParadeSim["options"] = {}) => new ParadeSim(world, level, seed, options);

/** Runs until the condition holds and collects what happened. */
function run(sim: ParadeSim, until: (sim: ParadeSim) => boolean, play: (sim: ParadeSim) => Input = autoplay, seconds = 240): SimEvent[] {
  const events: SimEvent[] = [];
  for (let time = 0; !until(sim); time += TICK) {
    if (time > seconds) throw new Error(`still at question ${sim.quests.length}, ${sim.quest.code}, from ${JSON.stringify(sim.place)}`);
    sim.update(TICK, play(sim));
    events.push(...sim.drain());
  }
  return events;
}
const nearestWrong = (sim: ParadeSim) => sim.eggs.filter((egg) => !egg.open && !egg.golden && !egg.named && egg.code !== sim.quest.code).sort((a, b) => stepsApart(sim.position, a.at) - stepsApart(sim.position, b.at))[0];
const beside = (p: Vec3, east: number, north: number): Vec3 => { const e = eastOf(p), n = northOf(p); return normalize([p[0] + e[0] * east + n[0] * north, p[1] + e[1] * east + n[1] * north, p[2] + e[2] * east + n[2] * north]); };

describe("Chick Parade", () => {
  it.each(LEVELS)("can be won on every planet (%s)", (level) => {
    for (let i = 0; i < 6; i++) {
      const sim = make(level, `win-${i}`), events = run(sim, (s) => s.phase === "over");
      expect([i, sim.correct, sim.quests.length, sim.quest.code]).toEqual([i, EGGS, EGGS, EASTER_ISLAND]);
      expect(sim.chicks).toHaveLength(EGGS - 1 - sim.lost);
      expect(events.filter((event) => event.type === "hatch")).toHaveLength(EGGS);
      // The best run a player can hand in passes the check of the leaderboard.
      expect(scoreIssue({ gameId: "chick-parade", difficulty: level, mode: "choice", score: sim.score, correct: sim.correct, total: EGGS, bestStreak: EGGS, durationMs: Math.round(sim.elapsed * 1000), createdAt: 0 })).toBeNull();
      expect(sim.score).toBeLessThanOrEqual(2735 * DIFFICULTY_MULTIPLIER[level] + 12);
    }
  });

  it("lays the same eggs for the same seed", () => {
    const eggs = (sim: ParadeSim) => sim.eggs.map((egg) => [egg.code, egg.style, ...egg.at.map((v) => v.toFixed(5))].join());
    expect(eggs(make("medium", "a"))).toEqual(eggs(make("medium", "a")));
    expect(eggs(make("medium", "a"))).not.toEqual(eggs(make("medium", "b")));
  });

  it.each(LEVELS)("puts every egg into its own country and none on top of another (%s)", (level) => {
    const sim = make(level, "layout");
    expect(new Set(sim.eggs.map((egg) => egg.code)).size).toBe(sim.eggs.length);
    for (const egg of sim.eggs) {
      const { lat, lng } = toLatLng(egg.at);
      expect([egg.code, ownerAt(world, lat, lng)]).toEqual([egg.code, egg.code]);
      for (const other of sim.eggs) if (other !== egg) expect(stepsApart(egg.at, other.at)).toBeGreaterThan(TOUCH * 1.9);
    }
    // Other eggs lie close by, or the only egg in sight would always be the right one.
    const asked = sim.eggs.filter((egg) => !egg.golden).filter((egg) => sim.eggs.some((other) => other !== egg && stepsApart(egg.at, other.at) < 34));
    expect(asked.length).toBeGreaterThan(sim.eggs.length * 0.6);
  });

  it("keeps north at the top and stops at the ice", () => {
    const sim = make(), before = sim.place;
    for (let i = 0; i < 20; i++) sim.update(TICK, { way: [0, 1], goal: null });
    expect(sim.place.lat).toBeGreaterThan(before.lat + 2);
    expect(Math.abs(sim.place.lng - before.lng)).toBeLessThan(1.5);
    const lng = sim.place.lng;
    for (let i = 0; i < 20; i++) sim.update(TICK, { way: [1, 0], goal: null });
    expect(sim.place.lng).toBeGreaterThan(lng + 2);
    for (let i = 0; i < 900; i++) sim.update(TICK, { way: [0, 1], goal: null });
    expect(sim.place.lat).toBeLessThanOrEqual(MAX_LAT + 0.01);
    expect(sim.place.lat).toBeGreaterThan(MAX_LAT - 1);
  });

  it("stops at the place it was sent to and walks around other eggs on the way", () => {
    const sim = make("hard", "detour"), wrong = run(sim, (s) => s.quests.length > 5).filter((event) => event.type === "wrong");
    expect(wrong).toEqual([]);
    const goal = beside(sim.position, 0.05, 0.03);
    run(sim, (s) => stepsApart(s.position, goal) < 0.9, () => ({ way: null, goal }), 5);
    for (let i = 0; i < 40; i++) sim.update(TICK, { way: null, goal });
    expect(sim.pace).toBe(0);
  });

  it("charges time and points for a wrong egg, but only once", () => {
    const sim = make("medium", "wrong"), first = nearestWrong(sim), { time } = sim.quest;
    const left: number[] = [];
    run(sim, (s) => s.quest.wrong.length > 0, (s) => { left.push(s.quest.left); return { way: null, goal: first.at }; });
    expect(sim.quest.wrong).toEqual([first.code]);
    expect(first.named).toBe(true);
    expect(left[left.length - 1] - sim.quest.left).toBeCloseTo(time * 0.2, 1);
    // The way is shown after a mistake.
    expect(sim.arrowOn).toBe(true);
    for (let i = 0; i < 30; i++) sim.update(TICK, IDLE);
    expect(sim.quest.wrong).toHaveLength(1);
    const { quest } = sim;
    run(sim, () => !!quest.done);
    expect(quest.done).toEqual({ good: false, points: 40 * DIFFICULTY_MULTIPLIER.medium });
    expect(sim.chicks).toHaveLength(1);
  });

  it.each(LEVELS)("lets the chick hatch without points once the time is up, and shows the way (%s)", (level) => {
    const sim = make(level, "late"), { quest } = sim;
    const events = run(sim, () => quest.late, () => IDLE);
    expect(events.map((event) => event.type)).toEqual(["quest", "late"]);
    expect(sim.arrowOn).toBe(true);
    run(sim, () => !!quest.done);
    expect(quest.done).toEqual({ good: false, points: 0 });
    expect([sim.score, sim.chicks.length]).toEqual([0, 1]);
  });

  it("helps early on easy, later on medium and never on hard", () => {
    const shown = LEVELS.map((level) => { const sim = make(level, "arrow"); run(sim, (s) => s.arrowOn, () => IDLE); return 1 - sim.quest.left / sim.quest.time; });
    expect(shown[0]).toBeCloseTo(0.12, 1);
    expect(shown[1]).toBeCloseTo(0.55, 1);
    expect(shown[2]).toBe(1);
  });

  it("lines the chicks up behind the bunny", () => {
    const sim = make("easy", "line");
    run(sim, (s) => s.quests.length === 7);
    run(sim, (s) => s.chicks.every((chick) => !chick.waiting));
    const places = [sim.position, ...sim.chicks.map((chick) => chick.at)];
    for (let i = 1; i < places.length; i++) expect(stepsApart(places[i], places[i - 1])).toBeLessThan(6);
  });

  it("asks riddles on hard only", () => {
    const clues = (level: Difficulty) => new Set(Array.from({ length: 5 }, (_, i) => make(level, `clue-${i}`)).flatMap((sim) => { run(sim, (s) => s.quests.length === EGGS); return sim.quests.map((quest) => quest.clue); }));
    expect(clues("medium")).toEqual(new Set(["name", "golden"]));
    expect(clues("hard")).toEqual(new Set(["name", "capital", "flag", "golden"]));
  });

  describe("fox", () => {
    /** A parade on dry land with a fox close to the last chick. */
    const meet = (seed: string) => {
      const sim = make("medium", seed);
      run(sim, (s) => s.chicks.length > 2 && s.chicks.every((chick) => !chick.waiting && !chick.afloat) && !s.fox);
      const last = sim.chicks[sim.chicks.length - 1], behind = wayTo(sim.position, last.at), dry = (p: Vec3) => { const { lat, lng } = toLatLng(p); return isLand(world, lat, lng); };
      const dens = Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12).map((turn) => [0.25, 0.5, 0.75, 1, 1.25].map((share) => beside(last.at, Math.cos(turn) * 0.05 * share, Math.sin(turn) * 0.05 * share)));
      const den = dens.filter((way) => way.every(dry)).map((way) => way[3]).sort((a, b) => dot(wayTo(last.at, b), behind) - dot(wayTo(last.at, a), behind))[0];
      sim.fox = { at: den, toward: wayTo(den, last.at), state: "stalk", clock: 14, loot: null };
      return { sim, last };
    };

    it("snatches the last chick and can be caught", () => {
      const { sim, last } = meet("fox-1"), count = sim.chicks.length;
      const taken = run(sim, (s) => s.fox?.state === "carry", () => IDLE, 12);
      expect(taken.some((event) => event.type === "snatched" && event.code === last.code)).toBe(true);
      expect(sim.chicks).toHaveLength(count - 1);
      const back = run(sim, (s) => s.chicks.length === count || !s.fox, (s) => ({ way: null, goal: s.fox!.at }), 12);
      expect(back.some((event) => event.type === "rescued" && event.code === last.code)).toBe(true);
      expect(sim.lost).toBe(0);
    });

    it("gets away if nobody runs after him", () => {
      const { sim } = meet("fox-1"), count = sim.chicks.length;
      const events = run(sim, (s) => !s.fox, () => IDLE, 30);
      expect(events.map((event) => event.type)).toContain("lost");
      expect([sim.lost, sim.chicks.length]).toEqual([1, count - 1]);
    });

    it("runs away from a bunny that comes straight at him", () => {
      const { sim } = meet("fox-1"), count = sim.chicks.length, den = beside(sim.position, 0.1, 0);
      sim.fox = { ...sim.fox!, at: den, toward: wayTo(den, sim.position) };
      const events = run(sim, (s) => s.fox?.state === "flee", () => ({ way: [1, 0], goal: null }), 5);
      expect(events.map((event) => event.type)).toContain("scared");
      expect(sim.chicks).toHaveLength(count);
    });

    it("stays on dry land and never comes on easy or while practising", () => {
      for (const seed of ["dry-1", "dry-2", "dry-3"]) {
        const sim = make("hard", seed);
        run(sim, (s) => { if (s.fox) { const { lat, lng } = toLatLng(s.fox.at); expect([seed, lat, lng, isLand(world, lat, lng)]).toEqual([seed, lat, lng, true]); } return s.phase === "over"; });
      }
      for (const sim of [make("easy", "calm"), make("hard", "calm", { practice: true })]) expect(run(sim, (s) => s.phase === "over").some((event) => event.type === "fox")).toBe(false);
    });
  });

  describe("practice", () => {
    it("has no clock and asks only for what went wrong", () => {
      const sim = make("easy", "practice", { practice: true, only: new Set(["FRA", "BRA"]) });
      expect(sim.total).toBe(2);
      expect(sim.quest.time).toBe(Infinity);
      run(sim, (s) => s.phase === "over");
      expect(sim.quests.map((quest) => quest.code).sort()).toEqual(["BRA", "FRA"]);
    });
    it("goes to Easter Island if the golden egg was the mistake", () => {
      const sim = make("easy", "practice", { practice: true, only: new Set([EASTER_ISLAND]) });
      expect([sim.total, sim.quest.clue]).toEqual([1, "golden"]);
      const events = run(sim, (s) => s.phase === "over");
      expect(events.map((event) => event.type)).toContain("finale");
      expect(stepsApart(sim.position, toVec3(EASTER.lat, EASTER.lng))).toBeLessThan(TOUCH * 1.5);
    });
  });

  it("prefers countries that have not come up lately", () => {
    const sim = make("easy", "fresh-1");
    run(sim, (s) => s.quests.length === EGGS);
    const first = sim.quests.map((quest) => quest.code).filter((code) => code !== EASTER_ISLAND);
    const again = make("easy", "fresh-2", { recent: { seen: first, missed: [] } });
    run(again, (s) => s.quests.length === EGGS);
    expect(again.quests.map((quest) => quest.code).filter((code) => first.includes(code))).toEqual([]);
    expect(again.quests.every((quest) => quest.code === EASTER_ISLAND || getCountryByCca3(quest.code)?.independent)).toBe(true);
  });
});
