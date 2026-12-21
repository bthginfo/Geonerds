import { describe, expect, it } from "vitest";
import type { Difficulty, Locale } from "@/lib/types";
import { getCountryByCca3 } from "@/data/countries";
import outlines from "@/data/country-outlines.json";
import { haversineKm } from "@/lib/utils";
import { playCampaign } from "./bot";
import {
  NEUTRAL, PLAYER, answer, buy, chooseEvent, countriesOf, endTurn, fiftyFifty, goalCount, incomeFor, needFor, newCampaign, proceed, startAttack, targetsOf, topicsFor,
  type Campaign, type Challenge,
} from "./engine";
import { MAP_IDS, PLAYABLE, SEA_LINKS, anchorOf, countryOf, empireMap, landNeighbours, tierOf } from "./maps";
import { WORLD_EMPIRE_MESSAGES } from "./messages";
import { MARKER_GAP, buildQuestion, markerOffset, planQuestions, questionTypes } from "./questions";
import { parseSave, validCampaign, withCampaign } from "./storage";

const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard"];
const start = (over: Partial<Parameters<typeof newCampaign>[0]> = {}) => newCampaign({ map: "europe", home: "DEU", difficulty: "medium", seed: "test", ...over });

/** Answers the open question. */
function reply(c: Campaign, right: boolean): Campaign {
  const { questions, index } = c.challenge!;
  const { correct } = questions[index];
  return answer(c, right ? correct : (correct + 1) % 4);
}
/** Answers a whole challenge the same way. */
function resolve(c: Campaign, right: boolean): Campaign {
  const total = c.stats.total;
  do c = proceed(reply(c, right)).campaign;
  while (c.phase === "challenge" && c.stats.total < total + c.challenge!.questions.length && c.challenge!.index > 0);
  return c;
}

describe("World Empire maps", () => {
  it("connects every country of every map", () => {
    for (const id of MAP_IDS) {
      const { countries, links } = empireMap(id);
      const seen = new Set([countries[0]]);
      for (const code of seen) for (const next of links[code]) seen.add(next);
      expect([id, countries.filter((code) => !seen.has(code))]).toEqual([id, []]);
      for (const code of countries) {
        expect(new Set(links[code]).size).toBe(links[code].length);
        for (const other of links[code]) expect(links[other]).toContain(code);
      }
    }
  });

  it("covers the world with sensible sea links and no disputed targets", () => {
    const world = new Set(empireMap("world").countries);
    expect(world.size).toBe(194);
    for (const code of ["TWN", "PSE"]) expect(world.has(code)).toBe(false);
    const seen = new Set<string>();
    for (const [a, b] of SEA_LINKS) {
      expect(world.has(a) && world.has(b)).toBe(true);
      expect([a, b, landNeighbours(a).includes(b)]).toEqual([a, b, false]);
      const key = [a, b].sort().join();
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
    // Except for the named ocean crossings, both ends are regional neighbours.
    const oceans = ["CAN-ISL", "BRA-SEN", "USA-RUS"];
    for (const [a, b] of SEA_LINKS) if (!oceans.includes(`${a}-${b}`) && a !== "AUS" && b !== "AUS") expect([a, b, haversineKm(anchorOf(a), anchorOf(b)) < 4600]).toEqual([a, b, true]);
  });

  it("has a marker for every playable country", () => {
    for (const { cca3 } of PLAYABLE) expect(anchorOf(cca3)).toHaveLength(2);
  });
});

describe("World Empire questions", () => {
  it("builds one right answer among four different options", () => {
    for (const difficulty of DIFFICULTIES) for (const { cca3 } of PLAYABLE) {
      const types = questionTypes(cca3, difficulty);
      expect(types.length).toBeGreaterThan(1);
      for (let seed = 0; seed < 2; seed++) for (const q of planQuestions(cca3, 4, difficulty, String(seed), new Set())) {
        const label = `${difficulty} ${q.key} ${q.options}`;
        expect(new Set(q.options).size, label).toBe(4);
        q.options.forEach((code) => expect(getCountryByCca3(code), label).toBeDefined());
        const right = q.options[q.correct];
        const wrong = q.options.filter((code) => code !== right);
        const adjacent = (code: string) => countryOf(cca3).borders.includes(code) || countryOf(code).borders.includes(cca3);
        if (q.type === "borders") { expect(landNeighbours(cca3), label).toContain(right); wrong.forEach((code) => expect(adjacent(code), label).toBe(false)); }
        else if (q.type === "notBorders") { expect(adjacent(right), label).toBe(false); wrong.forEach((code) => expect(landNeighbours(cca3), label).toContain(code)); }
        else if (q.type === "location") {
          expect(q.options, label).not.toContain(cca3);
          const at = q.options.map((code) => markerOffset(cca3, code));
          const radius = Math.max(...at.map(([x, y]) => Math.hypot(x, y)));
          at.forEach((a, i) => at.forEach((b, j) => { if (i < j) expect(Math.hypot(a[0] - b[0], a[1] - b[1]) / radius, label).toBeGreaterThanOrEqual(MARKER_GAP); }));
        } else expect(right, label).toBe(cca3);
        if (q.type === "outline") q.options.forEach((code) => expect((outlines.countries as Record<string, { d: string }>)[code]?.d, label).toBeTruthy());
        if (q.type === "capital") expect(new Set(q.options.map((code) => countryOf(code).capital)).size, label).toBe(4);
      }
    }
  });

  it("never pairs near-identical flags", () => {
    for (let seed = 0; seed < 60; seed++) {
      let n = seed;
      const random = () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
      for (const [a, b] of [["TCD", "ROU"], ["IDN", "MCO"], ["NLD", "LUX"]]) for (const difficulty of DIFFICULTIES) expect(buildQuestion("flag", a, difficulty, random, new Set())!.options).not.toContain(b);
    }
  });

  it("does not repeat a question while fresh ones remain", () => {
    for (const { cca3 } of PLAYABLE) {
      const asked = new Set<string>();
      for (let round = 0; round < 3; round++) {
        const [q] = planQuestions(cca3, 1, "medium", String(round), asked);
        expect(asked.has(q.key), `${cca3} ${q.key}`).toBe(false);
        asked.add(q.key);
      }
    }
  });
});

describe("World Empire rules", () => {
  it("is reproducible per seed and different between seeds", () => {
    const run = (seed: string) => playCampaign(start({ seed }), 0.75, "same");
    expect(run("a")).toEqual(run("a"));
    const starts = new Set(["a", "b", "c", "d", "e", "f"].map((seed) => start({ seed }).rivals.map((r) => r.id + r.home).join()));
    expect(starts.size).toBeGreaterThan(4);
  });

  it("only allows neighbours as targets and asks more of larger countries", () => {
    const c = start();
    expect(targetsOf(c).map((t) => t.cca3).sort()).toEqual(empireMap("europe").links.DEU);
    expect(startAttack(c, "PRT")).toBe(c);
    expect(tierOf("LUX")).toBe(1);
    expect(tierOf("POL")).toBe(2);
    expect(tierOf("FRA")).toBe(3);
  });

  it("claims after enough right answers and fortifies after a wrong one", () => {
    let c = startAttack(start(), "POL");
    const need = c.challenge!.questions.length;
    expect(c.orders).toBe(1);
    for (let i = 0; i < need; i++) { expect(c.owner.POL).not.toBe(PLAYER); c = proceed(reply(c, true)).campaign; }
    expect(c.owner.POL).toBe(PLAYER);
    expect(c.stats).toMatchObject({ correct: need, total: need, claimed: 1 });
    expect(incomeFor(c)).toBeGreaterThan(incomeFor(start()));

    const before = start();
    const failed = resolve(startAttack(before, "POL"), false);
    expect(failed.owner.POL).toBe(before.owner.POL);
    expect(needFor(failed, "POL")).toBe(needFor(before, "POL") + 1);
    expect(needFor({ ...failed, turn: failed.turn + 3 }, "POL")).toBe(needFor(before, "POL"));
  });

  it("answers only once and cannot pick a removed option", () => {
    let c = startAttack(start(), "POL");
    c = fiftyFifty(c);
    expect(c.challenge!.hidden).toHaveLength(2);
    expect(c.challenge!.hidden).not.toContain(c.challenge!.questions[0].correct);
    expect(answer(c, c.challenge!.hidden[0])).toBe(c);
    const once = reply(c, true);
    expect(answer(once, 0)).toBe(once);
  });

  it("spies report the topics that are then asked", () => {
    for (let seed = 0; seed < 20; seed++) for (const { cca3 } of targetsOf(start({ seed: String(seed) }))) {
      const c = start({ seed: String(seed) });
      expect(startAttack(c, cca3).challenge!.questions.map((q) => q.type)).toEqual(topicsFor(c, cca3));
    }
  });

  const defence = (target: string, hearts = 3): Campaign => {
    const c = start();
    const from = empireMap("europe").links[target].find((code) => code !== "DEU")!;
    const challenge: Challenge = { kind: "defend", target, from, by: 1, questions: planQuestions(target, 1, "medium", "x", new Set()), index: 0, picked: null, hidden: [] };
    return { ...c, hearts, owner: { ...c.owner, [target]: PLAYER, [from]: 1 }, phase: "challenge", challenge };
  };
  it("keeps a defended country and loses an undefended one", () => {
    const held = proceed(reply(defence("AUT"), true));
    expect(held.campaign.owner.AUT).toBe(PLAYER);
    expect(held.campaign.hearts).toBe(3);
    const lost = proceed(reply(defence("AUT"), false));
    expect(lost.campaign.owner.AUT).toBe(1);
    expect(lost.campaign.hearts).toBe(2);
    expect(lost.moves[0]).toMatchObject({ by: 1, to: "AUT", success: true });
    const home = proceed(reply(defence("DEU"), false)).campaign;
    expect(home.owner.DEU).toBe(PLAYER);
    expect(home.hearts).toBe(2);
  });

  it("wins at the goal or as the last empire, loses without hearts or to a rival's goal", () => {
    const base = start();
    const fill = (count: number, by: number) => {
      const c = structuredClone(base);
      c.owner = Object.fromEntries(Object.keys(c.owner).map((code) => [code, NEUTRAL]));
      c.owner.DEU = PLAYER;
      c.rivals.forEach((r, i) => { c.owner[r.home] = i + 1; });
      for (const code of Object.keys(c.owner)) if (code !== "POL" && c.owner[code] === NEUTRAL && countriesOf(c, by).length < count) c.owner[code] = by;
      return c;
    };
    const won = resolve(startAttack(fill(goalCount("europe") - 1, PLAYER), "POL"), true);
    expect([won.phase, won.reason]).toEqual(["won", "goal"]);
    const beaten = resolve(startAttack(fill(goalCount("europe"), 1), "POL"), false);
    expect([beaten.phase, beaten.reason]).toEqual(["lost", "rival"]);
    const fallen = proceed(reply(defence("AUT", 1), false)).campaign;
    expect([fallen.phase, fallen.reason]).toEqual(["lost", "hearts"]);
    const alone = { ...base, owner: { ...base.owner } };
    base.rivals.forEach((r) => { alone.owner[r.home] = NEUTRAL; });
    const last = resolve(startAttack(alone, "LUX"), true);
    expect([last.phase, last.reason]).toEqual(["won", "last"]);
  });

  it("shields bounce one rival challenge and events always resolve", () => {
    const rich = { ...start(), gold: 500 };
    const shielded = buy(rich, "shield", "DEU");
    expect(shielded.shields).toEqual(["DEU"]);
    expect(buy(shielded, "shield", "DEU")).toBe(shielded);
    expect(buy(rich, "heart").hearts).toBe(rich.hearts + 1);
    for (const id of ["harvest", "storm", "merchant", "envoy", "wager", "unrest"] as const) for (const choice of [0, 1] as const) {
      const c = start();
      const home = c.rivals[0].home;
      const after = chooseEvent({ ...c, phase: "event", event: { id, country: id === "unrest" ? home : "POL", rival: id === "unrest" ? 1 : null } }, choice);
      expect(after.event).toBeNull();
      expect(["orders", "challenge"]).toContain(after.phase);
    }
  });

  it("keeps rivals inside the rules on every map", () => {
    for (const map of MAP_IDS) {
      let c = newCampaign({ map, home: empireMap(map).countries[3], difficulty: "hard", seed: map });
      for (let i = 0; i < 25 && c.phase !== "lost" && c.phase !== "won"; i++) {
        const step = endTurn(c);
        for (const move of step.moves) expect(empireMap(map).links[move.from]).toContain(move.to);
        c = step.campaign;
        while (c.phase === "challenge") c = resolve(c, true);
        if (c.phase === "event") c = chooseEvent(c, 1);
        expect(c.owner[c.home]).toBe(PLAYER);
      }
    }
  });
});

describe("World Empire saves", () => {
  it("restores a campaign at any point", () => {
    let c = start({ seed: "save" });
    for (let step = 0; step < 60 && c.phase !== "won" && c.phase !== "lost"; step++) {
      const save = parseSave(JSON.stringify(withCampaign({ slots: {}, records: {} }, c)));
      expect(save.slots.europe).toEqual(c);
      if (c.phase === "event") c = chooseEvent(c, 0);
      else if (c.phase === "challenge") c = c.challenge!.picked === null ? reply(c, step % 4 !== 0) : proceed(c).campaign;
      else c = c.orders > 0 ? startAttack(c, targetsOf(c)[0].cca3) : endTurn(c).campaign;
    }
  });

  it("ignores damaged data without touching other slots", () => {
    for (const raw of [null, "", "{", "[]", "42", "null", '{"slots":3}']) expect(parseSave(raw)).toEqual({ slots: {}, records: {} });
    const c = start();
    const broken: unknown[] = [
      { ...c, version: 2 }, { ...c, hearts: 0 }, { ...c, gold: "9" }, { ...c, owner: {} }, { ...c, owner: { ...c.owner, DEU: 1 } }, { ...c, owner: { ...c.owner, POL: 9 } },
      { ...c, phase: "challenge" }, { ...c, rivals: [] }, { ...c, map: "africa" }, { ...c, stats: null }, { ...c, challenge: { kind: "attack" }, phase: "challenge" },
    ];
    for (const value of broken) expect(validCampaign(value, "europe")).toBe(false);
    const africa = newCampaign({ map: "africa", home: "KEN", difficulty: "easy", seed: "s" });
    const save = parseSave(JSON.stringify({ slots: { europe: { ...c, owner: {} }, africa }, records: { europe: { wins: 2, losses: 0, bestTurns: 11 }, asia: "x" } }));
    expect(save).toEqual({ slots: { africa }, records: { europe: { wins: 2, losses: 0, bestTurns: 11 } } });
  });

  it("frees the slot and counts the result when a campaign ends", () => {
    const c = start();
    const save = withCampaign(withCampaign({ slots: {}, records: {} }, c), { ...c, phase: "won", turn: 17 });
    expect(save).toEqual({ slots: {}, records: { europe: { wins: 1, losses: 0, bestTurns: 17 } } });
  });
});

describe("World Empire balance", () => {
  it("medium is an even fight at 75 % and rewards knowledge", () => {
    const rate = (accuracy: number) => {
      const { countries } = empireMap("europe");
      let wins = 0;
      for (let i = 0; i < 60; i++) if (playCampaign(newCampaign({ map: "europe", home: countries[(i * 7) % countries.length], difficulty: "medium", seed: `s${i}` }), accuracy, `b${i}`).phase === "won") wins++;
      return wins / 60;
    };
    expect(rate(0.6)).toBeLessThan(0.3);
    const even = rate(0.75);
    expect(even).toBeGreaterThan(0.35);
    expect(even).toBeLessThan(0.7);
    expect(rate(0.9)).toBeGreaterThan(0.9);
  }, 30_000);
});

describe("World Empire texts", () => {
  it("has the same keys and placeholders in both languages", () => {
    const holes = (locale: Locale, key: string) => (WORLD_EMPIRE_MESSAGES[locale][key].match(/\{\w+\}/g) ?? []).sort();
    expect(Object.keys(WORLD_EMPIRE_MESSAGES.de).sort()).toEqual(Object.keys(WORLD_EMPIRE_MESSAGES.en).sort());
    for (const key of Object.keys(WORLD_EMPIRE_MESSAGES.en)) expect([key, holes("de", key)]).toEqual([key, holes("en", key)]);
    for (const locale of ["en", "de"] as const) expect(WORLD_EMPIRE_MESSAGES[locale]["games.world-empire.short"].length).toBeLessThanOrEqual(90);
  });
});
