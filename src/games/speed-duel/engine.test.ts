import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import outlines from "@/data/country-outlines.json";
import {
  ANSWER_MS, DUEL_LENGTH, INTRO_MS, MIN_ANSWER_MS, REVEAL_MS, WIN_AT, botAnswers, buildDuel, evaluate, newMatch, normalizeRoom, plausibleRun,
  pullOf, questionCountry, settle, submit, worthRecording, type DuelAnswer, type MatchCore,
} from "./engine";
import { SPEED_DUEL_MESSAGES } from "./messages";

const right = (seed: string, ms = 2000): DuelAnswer[] => buildDuel(seed).map((q) => [q.correct, ms]);
const wrong = (seed: string, ms = 2000): DuelAnswer[] => buildDuel(seed).map((q) => [(q.correct + 1) % 4, ms]);

describe("speed-duel questions", () => {
  it("deals the same 15 questions per seed and valid ones for 300 seeds", () => {
    expect(buildDuel("x")).toEqual(buildDuel("x"));
    expect(buildDuel("x")).not.toEqual(buildDuel("y"));
    const topo = JSON.parse(readFileSync("public/geo/countries-110m.json", "utf8")) as { objects: { countries: { geometries: { id?: string }[] } } };
    const mapped = new Set(topo.objects.countries.geometries.map((g) => String(g.id)));
    const started = performance.now();
    for (let i = 0; i < 300; i++) {
      const run = buildDuel(`seed-${i}`);
      expect(run).toHaveLength(DUEL_LENGTH);
      expect(new Set(run.map((q) => q.answer)).size).toBe(DUEL_LENGTH);
      for (const q of run) {
        expect(new Set(q.options).size).toBe(4);
        expect(q.options[q.correct]).toBe(q.answer);
        for (const code of q.options) for (const locale of ["en", "de"] as const) expect(questionCountry(code).name[locale]).toBeTruthy();
        if (q.kind === "outline") expect(Object.hasOwn(outlines.countries, q.answer), q.answer).toBe(true);
        if (q.kind === "map") expect(mapped.has(questionCountry(q.answer).ccn3!), q.answer).toBe(true);
        for (const code of ["PSE", "TWN", "UNK", "ISR"]) expect(q.options).not.toContain(code);
        if (q.kind === "flag") expect(q.options.includes("TCD") && q.options.includes("ROU")).toBe(false);
      }
    }
    expect((performance.now() - started) / 300).toBeLessThan(50);
  });
});

describe("speed-duel rope", () => {
  it("rewards speed, punishes wrong answers and holds still without one", () => {
    const [q] = buildDuel("x");
    expect(pullOf(q, [q.correct, 1000])).toBeGreaterThan(pullOf(q, [q.correct, 6000]));
    expect(pullOf(q, [(q.correct + 1) % 4, 1000])).toBeLessThan(0);
    expect(pullOf(q, [-1, ANSWER_MS])).toBe(0);
  });
  it("ends early on a pull-over, is antisymmetric and decides by position at the end", () => {
    const questions = buildDuel("x");
    const early = evaluate(questions, right("x"), wrong("x"));
    expect(early.winner).toBe("a");
    expect(early.position).toBe(WIN_AT);
    expect(early.positions.length).toBeLessThan(5);
    expect(evaluate(questions, wrong("x"), right("x")).winner).toBe("b");
    const close = evaluate(questions, right("x", 2000), right("x", 2500));
    expect(close.positions).toHaveLength(DUEL_LENGTH);
    expect(close.winner).toBe("a");
    expect(evaluate(questions, right("x"), right("x")).winner).toBe("draw");
    expect(evaluate(questions, right("x").slice(0, 3), right("x").slice(0, 3)).winner).toBeNull();
  });
});

describe("speed-duel match clock", () => {
  const questions = buildDuel("x");
  const at = (match: MatchCore, side: "a" | "b", ms: number, now = match.qAt + ms) => {
    const result = submit(match, side, match.q, questions[match.q].correct, ms, now);
    if ("error" in result) throw new Error(result.error);
    return result.match;
  };
  it("opens the next question only after both answered or time ran out", () => {
    let match = newMatch(1000);
    expect(match.qAt).toBe(1000 + INTRO_MS);
    match = at(match, "a", 1500);
    expect(settle(match, questions, match.qAt + 2000).q).toBe(0);
    const both = settle(at(match, "b", 3000), questions, match.qAt + 3000);
    expect(both.q).toBe(1);
    expect(both.qAt).toBe(match.qAt + 3000 + REVEAL_MS);
    const late = settle(match, questions, match.qAt + ANSWER_MS + 1);
    expect(late.b).toEqual([[-1, ANSWER_MS]]);
    expect(late.q).toBe(1);
  });
  it("bounds reported times by the match clock", () => {
    const match = newMatch(0);
    const time = (ms: number, now: number) => at(match, "a", ms, now).a[0][1];
    expect(time(3, match.qAt + 200)).toBe(MIN_ANSWER_MS);
    // Claims 0.5 s although 8 s have passed: only the latency allowance is granted.
    expect(time(500, match.qAt + 8000)).toBe(6500);
    expect(time(7600, match.qAt + 8000)).toBe(7600);
  });
  it("rejects early, repeated, foreign and malformed answers", () => {
    const match = newMatch(0);
    expect(submit(match, "a", 0, 1, 500, match.qAt - 1000)).toEqual({ error: "too_early" });
    expect(submit(match, "a", 1, 1, 500, match.qAt + 500)).toEqual({ error: "wrong_question" });
    expect(submit(match, "a", 0, 7, 500, match.qAt + 500)).toEqual({ error: "invalid_answer" });
    expect(submit(at(match, "a", 900), "a", 0, 1, 900, match.qAt + 950)).toEqual({ error: "already_answered" });
  });
});

describe("speed-duel rivals", () => {
  it("plays deterministic bots that get stronger", () => {
    expect(botAnswers("s", "easy")).toEqual(botAnswers("s", "easy"));
    const rate = (strength: "easy" | "medium" | "hard") => {
      let hits = 0;
      for (let i = 0; i < 100; i++) { const qs = buildDuel(`${i}`); hits += botAnswers(`${i}`, strength).filter(([c], j) => c === qs[j].correct).length; }
      return hits / 1500;
    };
    expect(rate("easy")).toBeLessThan(rate("medium"));
    expect(rate("medium")).toBeLessThan(rate("hard"));
  });
  it("accepts real runs and rejects impossible ones", () => {
    const run = right("s", 2000);
    const enough = INTRO_MS + 15 * 2000 + 14 * REVEAL_MS;
    expect(plausibleRun("s", run, enough)).toEqual(run);
    expect(plausibleRun("s", run, enough / 2)).toBeNull();
    expect(plausibleRun("s", right("s", 400), 120_000)).toBeNull();
    expect(plausibleRun("s", right("s", 100), 120_000)).toBeNull();
    expect(plausibleRun("s", [[9, 2000]], 120_000)).toBeNull();
    expect(plausibleRun("s", "nope", 120_000)).toBeNull();
    expect(worthRecording("s", run)).toBe(true);
    expect(worthRecording("s", run.slice(0, 6))).toBe(false);
    expect(worthRecording("s", wrong("s"))).toBe(false);
  });
  it("normalises room codes", () => {
    expect(normalizeRoom(" abc23 ")).toBe("ABC23");
    expect(normalizeRoom("ABC1O")).toBeNull();
    expect(normalizeRoom(5)).toBeNull();
  });
  it("has the same strings in both languages", () => {
    expect(Object.keys(SPEED_DUEL_MESSAGES.de).sort()).toEqual(Object.keys(SPEED_DUEL_MESSAGES.en).sort());
    for (const locale of ["en", "de"] as const) expect(SPEED_DUEL_MESSAGES[locale]["games.speed-duel.short"].length).toBeLessThanOrEqual(90);
  });
});
