import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { createSeededRandom } from "@/lib/random";
import { scoreIssue } from "@/lib/score-rules";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty, RunResult } from "@/lib/types";
import { puzzleSeed } from "@/games/puzzle-kit";
import { BALLOON, CLEAR, buildCourse, dailyRoute, gateKey, nextRoute } from "./course";
import { BALLOON_VOYAGE_MESSAGES } from "./messages";
import { ROUTE_INDEX, courseAt, crest, decodeRoute, groundAt, kmAt, legAt, type Route, type RouteFile } from "./route-data";
import { BalloonSim, MAX_LIVES, STEP, WIND, autopilot, nearestRing } from "./sim";

const folder = new URL("../../../public/balloon/", import.meta.url);
const files = readdirSync(folder).filter((file) => file.endsWith(".json") && file !== "land.json");
const texts = new Map(files.map((file) => [file.slice(0, -5), readFileSync(new URL(file, folder), "utf8")]));
const routes = new Map<string, Route>([...texts].map(([id, text]) => [id, decodeRoute(JSON.parse(text) as RouteFile)]));
const LEVELS: Difficulty[] = ["easy", "medium", "hard"];
const fly = (sim: BalloonSim, choose?: Parameters<typeof autopilot>[1], limit = 400) => {
  for (let i = 0; i < limit / STEP && sim.phase !== "done" && sim.phase !== "over"; i++) { sim.burning = autopilot(sim, choose); sim.step(); }
  return sim;
};
const start = (route: Route, difficulty: Difficulty, seed = "test", practice = false) => new BalloonSim(buildCourse(route, seed, difficulty), DIFFICULTY_MULTIPLIER[difficulty], practice);
/** What the leaderboard would object to in this flight. */
const issue = (sim: BalloonSim) => scoreIssue({ gameId: "balloon-voyage", mode: "classic", difficulty: sim.course.difficulty, score: sim.score, correct: sim.marks.filter((mark) => mark.ok).length, total: sim.marks.length, bestStreak: sim.best, durationMs: sim.clock * 1000 } as unknown as RunResult);

describe("route files", () => {
  it("has a compact file for every route in the list", () => {
    expect(ROUTE_INDEX.length).toBeGreaterThanOrEqual(24);
    expect(new Set(ROUTE_INDEX.map((route) => route.id)).size).toBe(ROUTE_INDEX.length);
    for (const entry of ROUTE_INDEX) {
      expect(texts.get(entry.id)!.length, entry.id).toBeLessThan(60_000);
      expect(routes.get(entry.id)!.legs.map((leg) => leg.c), entry.id).toEqual(entry.legs);
    }
    expect(files.length).toBe(ROUTE_INDEX.length);
  });

  it("crosses real countries at an even pace", () => {
    for (const [id, route] of routes) {
      route.legs.forEach((leg, i) => {
        const country = getCountryByCca3(leg.c), seconds = (route.legs[i + 1]?.t ?? route.total) - leg.t;
        expect(country?.independent, `${id} ${leg.c}`).toBe(true);
        expect(leg.c, id).not.toBe(route.legs[i + 1]?.c);
        for (const [slow, fast] of Object.values(WIND)) {
          expect(seconds / fast, `${id} ${leg.c}`).toBeGreaterThanOrEqual(6);
          expect(seconds / slow, `${id} ${leg.c}`).toBeLessThanOrEqual(12.3);
        }
      });
      expect(kmAt(route, 0)).toBe(0);
      expect(kmAt(route, route.total)).toBe(route.km);
      for (let t = 0; t < route.total; t += 0.5) expect(kmAt(route, t + 0.5)).toBeGreaterThanOrEqual(kmAt(route, t));
    }
  });

  it("reaches every part of the world in both directions", () => {
    const regions = new Set(ROUTE_INDEX.flatMap((route) => route.legs.map((code) => getCountryByCca3(code)?.region)));
    expect(regions.size).toBeGreaterThanOrEqual(5);
    for (const route of ROUTE_INDEX) expect(ROUTE_INDEX.some((other) => other.id !== route.id && other.from.en === route.to.en && other.to.en === route.from.en), route.id).toBe(true);
  });

  it("knows where it is", () => {
    const route = routes.get("lisbon-istanbul")!;
    expect(route.legs[legAt(route, 25)].c).toBe("FRA");
    expect(courseAt(route, 40)).toBeGreaterThan(45);
    expect(courseAt(route, 40)).toBeLessThan(135);
    expect(crest(routes.get("delhi-hanoi")!, 9, 20)).toBeGreaterThan(40);
  });
});

describe("courses", () => {
  it("offers the right ring, with decoys that are not on the way", () => {
    for (const [id, route] of routes) for (const difficulty of LEVELS) {
      const { gates } = buildCourse(route, `s-${id}`, difficulty);
      expect(gates.length).toBe(route.legs.length - 1);
      gates.forEach((gate, i) => {
        const codes = gate.rings.map((ring) => ring.code), name = `${id} ${difficulty} ${gateKey(gate)}`;
        expect(codes[gate.right], name).toBe(route.legs[i + 1].c);
        expect(new Set(codes).size, name).toBe(codes.length);
        expect(codes, name).not.toContain(gate.from);
        expect(codes.length, name).toBeGreaterThanOrEqual(2);
        if (difficulty === "hard" && crest(route, gate.t - 0.75, gate.t + 0.5) < 34) expect(codes.length, name).toBe(3);
      });
    }
  });

  it("keeps rings above the mountains, inside the picture and apart from each other", () => {
    for (const [id, route] of routes) for (const difficulty of LEVELS) for (const gate of buildCourse(route, `r-${id}`, difficulty).gates) {
      const name = `${id} ${difficulty} ${gateKey(gate)}`, floor = crest(route, gate.t - 0.6, gate.t + 0.4);
      gate.rings.forEach((ring, i) => {
        expect(ring.y - gate.r, name).toBeGreaterThan(floor);
        expect(ring.y + gate.r, name).toBeLessThanOrEqual(99);
        if (i) expect(ring.y - gate.rings[i - 1].y, name).toBeGreaterThanOrEqual(2 * gate.r + 1);
      });
      expect(gate.r * 2, name).toBeGreaterThanOrEqual(BALLOON.tall);
    }
  });

  it("leaves clear air around every border", () => {
    for (const [id, route] of routes) for (const difficulty of LEVELS) {
      const course = buildCourse(route, `c-${id}`, difficulty);
      for (const item of [...course.clouds, ...course.stars, ...course.cards]) for (const gate of course.gates) {
        const gap = item.t - gate.t;
        expect(gap > 0 ? gap >= CLEAR.after - 0.35 : -gap >= CLEAR.before - 0.35, `${id} ${difficulty} ${gap}`).toBe(true);
      }
      for (const cloud of course.clouds) expect(cloud.y - cloud.ry).toBeGreaterThan(crest(route, cloud.t - cloud.rx, cloud.t + cloud.rx) - 0.5);
    }
  });

  it("puts the right ring at every height", () => {
    const count = [0, 0, 0];
    for (const [id, route] of routes) for (const gate of buildCourse(route, id, "hard").gates) if (gate.rings.length === 3) count[gate.right]++;
    const all = count.reduce((a, b) => a + b, 0);
    for (const n of count) expect(n / all).toBeGreaterThan(0.27);
  });

  it("is the same for the same seed and differs for another", () => {
    const route = routes.get("istanbul-ulaanbaatar")!, view = (seed: string) => { const c = buildCourse(route, seed, "medium"); return JSON.stringify([c.gates, c.clouds, c.stars, c.cards]); };
    expect(view("a")).toBe(view("a"));
    expect(view("a")).not.toBe(view("b"));
  });

  it("practises only the missed borders", () => {
    const route = routes.get("lisbon-istanbul")!, course = buildCourse(route, "p", "medium", new Set(["ITA-SVN"])), gate = course.gates.find((g) => g.to === "SVN")!;
    expect(course.begin).toBeGreaterThan(0);
    expect(course.begin).toBeLessThan(gate.t - 4);
    const sim = fly(new BalloonSim(course, 1, true));
    expect(sim.phase).toBe("done");
    expect(sim.marks.map((mark) => gateKey(mark.gate))).toContain("ITA-SVN");
    expect(sim.marks.length).toBeLessThanOrEqual(2);
    expect(sim.score).toBe(0);
  });
});

describe("choice of route", () => {
  it("gives everybody the same route on one day and none twice within two months", () => {
    for (const difficulty of LEVELS) {
      const ids = Array.from({ length: 60 }, (_, i) => { const now = new Date(Date.UTC(2026, 11, 24 + i, i % 24)); return dailyRoute(ROUTE_INDEX, puzzleSeed("balloon-voyage", { variant: "daily", difficulty, now })).id; });
      expect(new Set(ids).size).toBe(60);
      const now = new Date(Date.UTC(2026, 11, 24, 3)), later = new Date(Date.UTC(2026, 11, 24, 22));
      expect(dailyRoute(ROUTE_INDEX, puzzleSeed("balloon-voyage", { difficulty, now })).id).toBe(dailyRoute(ROUTE_INDEX, puzzleSeed("balloon-voyage", { difficulty, now: later })).id);
    }
  });

  it("chains flights without going straight back", () => {
    for (let run = 0; run < 40; run++) {
      const random = createSeededRandom(`chain-${run}`), flown: string[] = [];
      for (let i = 0; i < 12; i++) {
        const route = nextRoute(ROUTE_INDEX, flown, random), last = ROUTE_INDEX.find((r) => r.id === flown[flown.length - 1]);
        expect(flown).not.toContain(route.id);
        if (last) expect(`${route.from.en}-${route.to.en}`).not.toBe(`${last.to.en}-${last.from.en}`);
        flown.push(route.id);
      }
    }
  });
});

describe("flight", () => {
  it("can be completed on every route and level without a scratch", () => {
    for (const [id, route] of routes) for (const difficulty of LEVELS) for (const seed of ["one", "two"]) {
      const sim = fly(start(route, difficulty, seed)), name = `${id} ${difficulty} ${seed}`;
      expect(sim.phase, name).toBe("done");
      expect(sim.marks.every((mark) => mark.ok), name).toBe(true);
      expect(sim.marks.length, name).toBe(route.legs.length - 1);
      expect(sim.lives, `${name} hurt`).toBe(MAX_LIVES);
      expect(issue(sim), name).toBeNull();
      expect(sim.score, name).toBeGreaterThan(100 * DIFFICULTY_MULTIPLIER[difficulty] * sim.marks.length);
    }
  }, 60_000);

  it("does not depend on the frame rate", () => {
    const run = (dt: number) => { const sim = start(routes.get("dublin-athens")!, "medium"); let steps = 0; while (sim.clock < 30) { sim.burning = Math.floor(sim.clock * 2.2) % 2 === 0; sim.advance(dt); if (++steps > 100_000) break; } return sim; };
    const a = start(routes.get("dublin-athens")!, "medium"), b = start(routes.get("dublin-athens")!, "medium");
    for (let i = 0; i < 3600; i++) { a.burning = b.burning = i % 130 < 60; a.step(); b.advance(STEP * 1.0000001); }
    expect(b.t).toBeCloseTo(a.t, 6);
    expect(b.y).toBeCloseTo(a.y, 6);
    expect(run(1 / 60).marks.length).toBe(run(1 / 144).marks.length);
  });

  it("never scores above the shared limit, however the flight goes", () => {
    let i = 0;
    for (const [id, route] of routes) {
      const difficulty = LEVELS[i++ % 3], random = createSeededRandom(id);
      const sim = fly(start(route, difficulty, "limit"), (gate) => (random() < 0.8 ? gate.right : Math.floor(random() * gate.rings.length)));
      expect(issue(sim), id).toBeNull();
    }
  });

  it("ends after three wrong rings", () => {
    const sim = fly(start(routes.get("lisbon-istanbul")!, "easy"), (gate) => (gate.right + 1) % gate.rings.length);
    expect(sim.phase).toBe("over");
    expect(sim.marks.length).toBe(3);
    expect(sim.lives).toBe(0);
  });

  it("costs lives to fall and only speed to touch down gently", () => {
    const sim = start(routes.get("amsterdam-odesa")!, "medium");
    sim.burning = true;
    for (let i = 0; i < 1.6 / STEP; i++) sim.step();
    sim.burning = false;
    for (let i = 0; i < 6 / STEP && sim.lives === MAX_LIVES; i++) sim.step();
    expect(sim.lives).toBe(MAX_LIVES - 1);
    const calm = start(routes.get("amsterdam-odesa")!, "medium");
    calm.burning = true;
    for (let i = 0; i < 60; i++) calm.step();
    for (let i = 0; i < 3 / STEP; i++) { calm.burning = calm.vy < -9; calm.step(); }
    expect(calm.lives).toBe(MAX_LIVES);
    expect(calm.drain().some((event) => event.type === "bounce")).toBe(true);
  });

  it("draws the balloon into the nearest ring, so every border has an answer", () => {
    for (let run = 0; run < 24; run++) {
      const sim = start(routes.get("copenhagen-tehran")!, LEVELS[run % 3], `m${run}`, true), random = createSeededRandom(`hands-${run}`);
      let until = 0;
      while (sim.phase !== "done" && sim.clock < 200) {
        if (sim.clock > until) { until = sim.clock + 0.2 + random() * 0.8; sim.burning = random() < 0.47; }
        const before = sim.marks.length; sim.step();
        if (sim.phase === "ready") sim.burning = true;
        if (sim.marks.length > before) {
          const { gate, picked } = sim.marks[before], off = Math.abs(gate.rings[picked].y - (sim.y + BALLOON.centre));
          expect(nearestRing(gate, sim.y + BALLOON.centre)).toBe(picked);
          expect(off, `${run} ${gateKey(gate)}`).toBeLessThan(gate.r * 0.75);
        }
      }
      expect(sim.marks.length).toBeGreaterThan(5);
      expect(sim.lives).toBe(MAX_LIVES);
    }
  });

  it("lands on the ground of the destination", () => {
    const sim = fly(start(routes.get("quito-rio")!, "medium"));
    expect(sim.t).toBe(sim.course.route.total);
    expect(sim.y).toBeCloseTo(groundAt(sim.course.route, sim.t), 3);
  });
});

describe("texts", () => {
  it("has the same texts in both languages", () => {
    expect(Object.keys(BALLOON_VOYAGE_MESSAGES.de).sort()).toEqual(Object.keys(BALLOON_VOYAGE_MESSAGES.en).sort());
    for (const texts of Object.values(BALLOON_VOYAGE_MESSAGES)) for (const text of Object.values(texts)) expect(text.trim().length).toBeGreaterThan(0);
  });
});
