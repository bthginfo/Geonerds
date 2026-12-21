import { describe, expect, it } from "vitest";
import { COUNTRIES, getCountryByCca3 } from "@/data/countries";
import { capitalAccepted, capitalLabel, countryAccepted } from "@/games/aliases";
import { generateDailyRounds, generateWeeklyRounds } from "@/games/daily/daily-rounds";
import { generateQuestion } from "@/games/geonerd/questions";
import { generateRankingRounds, rankingValue } from "@/games/ranking/generator";
import { hasDisputedNeighbourCount, landNeighbourCount, makeChoices, secondRegion, withoutFlagTwin } from "@/games/round-utils";
import { currencyLabel, simplifyCurrency } from "@/lib/currency";
import { matchAnswer } from "@/lib/fuzzy";
import { defensibleLanguages, languageLabel, officialLanguages } from "@/lib/languages";
import { createSeededRandom } from "@/lib/random";
import watersJson from "../../public/geo/waters.json";
import { withDisplayNames, type Water } from "@/lib/waters";

const country = (code: string) => getCountryByCca3(code)!;
const days = Array.from({ length: 200 }, (_, index) => {
  const date = new Date(Date.UTC(2027, 0, 1 + index));
  return date.toISOString().slice(0, 10);
});

describe("quiz content has exactly one defensible answer", () => {
  it("never offers a flag's indistinguishable twin", () => {
    for (const [code, twin] of [["IDN", "MCO"], ["MCO", "IDN"], ["ROU", "TCD"], ["TCD", "ROU"]]) {
      const choices = withoutFlagTwin(country(code), [country(code), country(twin), country("FRA"), country("JPN")], COUNTRIES);
      expect(choices).toHaveLength(4);
      expect(new Set(choices).size).toBe(4);
      expect(choices.map((entry) => entry.cca3)).not.toContain(twin);
      expect(choices.map((entry) => entry.cca3)).toContain(code);
    }
    const untouched = makeChoices(country("DEU"), COUNTRIES, "easy", 4, createSeededRandom("twin"));
    expect(withoutFlagTwin(country("DEU"), untouched, COUNTRIES)).toBe(untouched);
  });

  it("does not leak the country through its currency name", () => {
    for (const entry of COUNTRIES) for (const currency of entry.currencies) {
      const unit = simplifyCurrency(currency);
      expect(unit.split(" "), currency).toHaveLength(currency === "Zimbabwean bonds" ? 2 : 1);
    }
    expect(simplifyCurrency("Icelandic króna")).toBe("Króna");
    expect(currencyLabel("Swiss franc", "de")).toBe("Franken");
    expect(currencyLabel("Egyptian pound", "de")).toBe("Pfund");
  });

  it("uses well-known official languages and has a German name for each", () => {
    expect(officialLanguages(country("PER"))[0]).toBe("Spanish");
    expect(officialLanguages(country("AUT"))).toEqual(["German"]);
    expect(officialLanguages(country("NAM"))).toEqual(["English"]);
    for (const entry of COUNTRIES) {
      expect(officialLanguages(entry).length, entry.cca3).toBeGreaterThan(0);
      for (const language of officialLanguages(entry)) {
        const german = languageLabel(language, "de");
        if (/(an|ish|ese|ic)$/.test(language) && german === language) throw new Error(`Untranslated: ${language}`);
      }
    }
  });

  it("keeps second continents and own languages out of the Daily distractors", () => {
    for (const day of days) {
      const en = generateDailyRounds(day, "en");
      const de = generateDailyRounds(day, "de");
      expect(de.map((round) => [round.key, round.options.map((option) => option.id)])).toEqual(en.map((round) => [round.key, round.options.map((option) => option.id)]));
      for (const round of en) {
        const subject = round.factCountry!;
        if (round.key.startsWith("cont-")) expect(round.options.map((option) => option.id)).not.toContain(secondRegion(subject) ?? "-");
        if (round.key.startsWith("lang-")) {
          const own = defensibleLanguages(subject);
          expect(round.options.filter((option) => own.has(option.label))).toHaveLength(1);
        }
      }
    }
  });

  it("asks for land neighbour counts only where they are undisputed", () => {
    expect(landNeighbourCount(country("CHN"))).toBe(14);
    for (const code of ["BRA", "MAR", "SRB", "FRA", "DNK"]) expect(hasDisputedNeighbourCount(country(code)), code).toBe(true);
    for (let week = 1; week <= 52; week++) for (const round of generateWeeklyRounds(`2027-W${String(week).padStart(2, "0")}`, "en")) {
      if (!round.key.startsWith("border-count-")) continue;
      expect(hasDisputedNeighbourCount(round.factCountry!)).toBe(false);
      expect(round.answerLabel).toBe(String(landNeighbourCount(round.factCountry!)));
    }
  });

  it("builds millionaire questions with four distinct options in both languages", () => {
    for (const locale of ["en", "de"] as const) for (let index = 0; index < 1200; index++) {
      const question = generateQuestion(index % 20, locale);
      expect(new Set(question.options).size, question.text).toBe(4);
      expect(question.correctIndex).toBeGreaterThanOrEqual(0);
    }
  });

  it("separates ranked values clearly enough to be known", () => {
    for (const [difficulty, ratio] of [["easy", 1.6], ["medium", 1.3], ["hard", 1.1]] as const) {
      for (const round of generateRankingRounds(COUNTRIES, difficulty, 100, createSeededRandom(`gap-${difficulty}`))) {
        const values = round.items.map((entry) => rankingValue(entry, round.metric)).sort((a, b) => a - b);
        for (let index = 1; index < values.length; index++) {
          if (round.metric === "neighbors") expect(values[index]).toBeGreaterThan(values[index - 1]);
          else expect(values[index] / values[index - 1]).toBeGreaterThanOrEqual(ratio);
        }
      }
    }
  });
});

describe("typed answers", () => {
  it("accepts common names and rejects near misses that name another place", () => {
    const names: [string, string][] = [["Weißrussland", "BLR"], ["Birma", "MMR"], ["Moldau", "MDA"], ["Swasiland", "SWZ"], ["St Lucia", "LCA"], ["VAE", "ARE"], ["DR Kongo", "COD"], ["Kapverden", "CPV"], ["uk", "GBR"]];
    for (const [guess, code] of names) expect(matchAnswer(guess, countryAccepted(country(code))).status, guess).toBe("correct");
    for (const [guess, code] of [["as", "USA"], ["ok", "GBR"], ["Slovenja", "SVK"]]) {
      expect(matchAnswer(guess, countryAccepted(country(code))).status, guess).not.toBe("correct");
    }
  });

  it("knows German capitals and alternative seats of government", () => {
    for (const [code, german] of [["KWT", "Kuwait-Stadt"], ["PRK", "Pjöngjang"], ["OMN", "Maskat"], ["UZB", "Taschkent"], ["SGP", "Singapur"]]) {
      expect(capitalLabel(country(code), "de")).toBe(german);
    }
    for (const [guess, code] of [["La Paz", "BOL"], ["Kapstadt", "ZAF"], ["Mbabane", "SWZ"], ["Kiev", "UKR"], ["Ulaanbaatar", "MNG"]]) {
      expect(matchAnswer(guess, capitalAccepted(country(code))).status, guess).toBe("correct");
    }
  });

  it("accepts everyday river and lake names in both languages", () => {
    const waters = (watersJson as unknown as Water[]).map(withDisplayNames);
    for (const guess of ["Amazon", "Amazonas", "Nil", "Wolga", "Sambesi", "Rio Negro", "Lake Victoria", "Oberer See", "Lake Titicaca", "Jenissei"]) {
      expect(waters.some((water) => matchAnswer(guess, water.accepted).status === "correct"), guess).toBe(true);
    }
    for (const locale of ["name", "nameDe"] as const) {
      const labels = waters.map((water) => water[locale] ?? water.name);
      expect(new Set(labels).size).toBe(labels.length);
    }
  });
});
