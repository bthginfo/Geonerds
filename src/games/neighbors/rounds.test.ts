import { describe, expect, it } from "vitest";
import { COUNTRIES, getCountryByCca3, poolForDifficulty } from "@/data/countries";
import { createSeededRandom } from "@/lib/random";
import type { Difficulty } from "@/lib/types";
import { ACROSS_THE_SEA, BOARD, clueText, openingClues, shownNeighbours, spread, whoRounds, worth, type WhoRound } from "./rounds";

const line = ({ answer, clues, options }: WhoRound) => [answer.cca3, clues.map((clue) => clue.slice(0, 2)).join(""), options.map((country) => country.cca3).join("-")].join(" ");
const LEVELS: Difficulty[] = ["easy", "medium", "hard"];

describe("who am I", () => {
  it("deals duels exactly as before the rework", () => {
    const duel = (seed: string, difficulty: Difficulty, count = 3) => whoRounds({ difficulty, count, seed, challenge: true }).map(line);
    // Recorded with the code that dealt the invitations still open.
    expect(duel("geo:duel-1", "easy", 10).slice(0, 3)).toEqual(["EGY recosupoarlacuneca KAZ-UKR-EGY-AGO", "MMR recosupoarlacuneca ESP-MMR-CAN-PAK", "TUR recosupoarlacuneca IDN-COL-TUR-SAU"]);
    expect(duel("geo-v2:duel-2", "medium", 10).slice(0, 3)).toEqual(["BHR coarreposulacuca SEN-BTN-ZAF-BHR", "TWN poarsurecolacuca LVA-TWN-HRV-NPL", "NER rearsucopolacuneca TUN-CZE-NPL-NER"]);
    expect(duel("geo-v3:duel-3", "hard", 10).slice(0, 3)).toEqual(["VNM pocoresuarlacuneca VNM-ARM-SYR-MYS", "SLE coarporesulacuneca SLE-CIV-SOM-MUS", "ARG coposuarrelacuneca COL-ARG-JAM-URY"]);
    const all = ["geo-v3:x", "geo-v3:y", "geo:z"].flatMap((seed) => LEVELS.flatMap((difficulty) => duel(seed, difficulty, 0))).join("|");
    let hash = 2166136261;
    for (const char of all) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
    expect([all.length, hash]).toEqual([44672, 680984451]);
  });

  it("opens with two vague clues", () => {
    for (const country of COUNTRIES) for (const seed of ["a", "b", "c"]) {
      const opening = openingClues(country, createSeededRandom(seed + country.cca3));
      expect(new Set(opening).size, country.cca3).toBe(2);
      for (const clue of opening) expect(spread(clue, country), `${country.cca3} ${clue}`).toBeGreaterThan(2);
      expect(opening).not.toContain("subregion");
      expect(opening).not.toContain("capital");
    }
    expect(spread("currency", getCountryByCca3("POL")!)).toBe(1);
    expect(spread("currency", getCountryByCca3("FRA")!)).toBeGreaterThan(15);
    for (const { clues } of whoRounds({ difficulty: "hard", count: 0, seed: "all" })) expect([...clues].sort()).toEqual([...BOARD].sort());
  });

  it("charges more for telling clues and never less than the old minimum", () => {
    expect(worth([], "easy")).toBe(100);
    expect(worth(["coast"], "easy")).toBe(90);
    expect(worth(["region", "language"], "easy")).toBe(55);
    expect(worth(["capital"], "hard")).toBe(100);
    for (const difficulty of LEVELS) {
      expect(worth(BOARD, difficulty)).toBe(worth(["coast", "region", "area"], difficulty, true));
      expect(worth([], difficulty, true)).toBe(worth([], difficulty));
    }
    expect([[], ["coast"], ["coast", "area"], ["coast", "area", "capital"]].map((bought) => worth(bought as never, "easy", true))).toEqual([100, 70, 45, 25]);
  });

  it("knows who lives across the sea", () => {
    expect(Object.keys(ACROSS_THE_SEA).sort()).toEqual(COUNTRIES.filter((country) => country.borders.length === 0).map((country) => country.cca3).sort());
    for (const country of COUNTRIES) {
      const shown = shownNeighbours(country);
      expect(shown.length, country.cca3).toBeGreaterThan(0);
      expect(shown).not.toContain(country);
      expect(new Set(shown).size).toBe(shown.length);
    }
    for (const codes of Object.values(ACROSS_THE_SEA)) for (const code of codes) expect(getCountryByCca3(code), code).toBeDefined();
  });

  it("offers rivals from the same part of the world", () => {
    for (const [difficulty, least] of [["easy", 1], ["medium", 2], ["hard", 3]] as const) for (const { answer, options } of whoRounds({ difficulty, count: 0, seed: "rivals" })) {
      expect(new Set(options).size).toBe(4);
      expect(options).toContain(answer);
      const near = poolForDifficulty(difficulty).filter((country) => country !== answer && country.region === answer.region).length;
      expect(options.filter((country) => country !== answer && country.region === answer.region).length, answer.cca3).toBeGreaterThanOrEqual(Math.min(least, near));
    }
  });

  it("deals the same run again and new countries first", () => {
    const deal = (seen: string[] = []) => whoRounds({ difficulty: "medium", count: 20, seed: "again", recent: { seen, missed: [] } });
    expect(deal().map(line)).toEqual(deal().map(line));
    const first = deal().map((round) => round.answer.cca3);
    expect(deal(first).filter((round) => first.includes(round.answer.cca3))).toEqual([]);
  });

  it("puts every clue into short words", () => {
    const china = getCountryByCca3("CHN")!, japan = getCountryByCca3("JPN")!, switzerland = getCountryByCca3("CHE")!;
    expect(clueText("neighbours", china, "de")).toMatch(/ und \d+ mehr$/);
    expect(clueText("neighbours", japan, "de")).toBe("Russland, Südkorea");
    expect(clueText("coast", switzerland, "de")).toBe("Kein Zugang zum Meer");
    expect(clueText("area", switzerland, "de")).toBe("41.300\u00a0km²");
    expect(clueText("currency", getCountryByCca3("FSM")!, "de")).toBe("Dollar");
    for (const country of COUNTRIES) for (const clue of BOARD) expect(clueText(clue, country, "de").length, `${country.cca3} ${clue}`).toBeGreaterThan(1);
  });
});
