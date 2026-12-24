import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { metricValue } from "@/games/higher-lower/pairs";
import { crossesEquator } from "@/games/round-utils";
import { generateQuestion, kindOf, pickFromDeck, questionDeck, type GnQuestion } from "./questions";

const ROUNDS = 30;
const run = (seed: string, locale: "de" | "en" = "de") => { const deck = questionDeck(seed, locale); return Array.from({ length: ROUNDS }, (_, round) => [deck(round), deck(round, true)]).flat(); };
const RUNS = Array.from({ length: 60 }, (_, index) => run(`show-${index}`));
const countries = (question: GnQuestion) => question.optionCodes!.map((code) => getCountryByCca3(code!)!);

describe("quiz show", () => {
  it("deals the same questions for a seed, in every language", () => {
    const de = run("same"), en = run("same", "en");
    expect(run("same").map((question) => question.key)).toEqual(de.map((question) => question.key));
    expect(en.map((question) => [question.key, question.correctIndex])).toEqual(de.map((question) => [question.key, question.correctIndex]));
    expect(en.some((question, index) => question.text === de[index].text)).toBe(false);
  });

  it("never repeats a question within a run and rarely a kind", () => {
    for (const questions of RUNS) {
      expect(new Set(questions.map((question) => question.key)).size).toBe(questions.length);
      const main = questions.filter((_, index) => index % 2 === 0);
      const doubles = main.filter((question, index) => index > 0 && kindOf(question.key) === kindOf(main[index - 1].key)).length;
      expect(doubles).toBeLessThan(3);
    }
    const first = run("again").slice(0, 20).map((question) => question.key);
    const deck = questionDeck("again", "de", { seen: first, missed: [] });
    for (let round = 0; round < 20; round++) expect(first).not.toContain(deck(round).key);
  });

  it("has four different options and a word for each where one is promised", () => {
    for (const question of RUNS.flat()) {
      expect(new Set(question.options).size, question.text).toBe(4);
      expect(question.options[question.correctIndex]).toBeTruthy();
      if (question.notes) expect(question.notes.filter(Boolean)).toHaveLength(4);
      if (question.optionCodes) expect(question.optionCodes).toHaveLength(4);
    }
  });

  it("asks only comparisons with a clear winner", () => {
    const metrics = { largestArea: ["area", 1], smallestArea: ["area", -1], largestPop: ["population", 1], smallestPop: ["population", -1], highestDensity: ["density", 1], largestGdp: ["gdp", 1], richest: ["gdpPerHead", 1] } as const;
    let checked = 0;
    for (const question of RUNS.flat()) {
      const kind = kindOf(question.key), list = question.optionCodes?.every(Boolean) ? countries(question) : [];
      const rule = metrics[kind as keyof typeof metrics];
      if (rule) {
        const values = list.map((country) => metricValue(country, rule[0])), best = values[question.correctIndex], rest = values.filter((_, index) => index !== question.correctIndex);
        expect(rule[1] > 0 ? best / Math.max(...rest) : Math.min(...rest) / best).toBeGreaterThanOrEqual(1.15);
        checked++;
      }
      if (kind === "northernmost" || kind === "southernmost") {
        const sign = kind === "northernmost" ? 1 : -1, values = list.map((country) => country.latlng![0] * sign);
        expect(values[question.correctIndex] - Math.max(...values.filter((_, index) => index !== question.correctIndex))).toBeGreaterThanOrEqual(6);
      }
      if (kind === "southern") expect(list.filter((country) => country.latlng![0] < 0 || crossesEquator(country))).toEqual([list[question.correctIndex]]);
      if (kind === "bordersBoth") {
        const pair = question.key.split(":")[2].split("-");
        expect(list.filter((country) => pair.every((code) => country.borders.includes(code)))).toEqual([list[question.correctIndex]]);
      }
      if (kind === "neighbor") expect(list.filter((country) => getCountryByCca3(question.factCca3!)!.borders.includes(country.cca3))).toEqual([list[question.correctIndex]]);
      if (kind === "island") expect(list.filter((country) => !country.borders.length)).toEqual([list[question.correctIndex]]);
      if (kind === "landlocked") expect(list.filter((country) => country.landlocked)).toEqual([list[question.correctIndex]]);
    }
    expect(checked).toBeGreaterThan(200);
  });

  it("gets harder and more valuable with every step", () => {
    const tier = (round: number) => { const all = Array.from({ length: 200 }, () => getCountryByCca3(generateQuestion(round, "de").factCca3!)!.difficulty as number); return all.reduce((sum, value) => sum + value, 0) / all.length; };
    expect(tier(0)).toBeLessThan(tier(5));
    expect(tier(5)).toBeLessThan(tier(12));
    expect([0, 1, 9].map((round) => generateQuestion(round, "en").points)).toEqual([100, 150, 550]);
  });

  it("finds missed questions again", () => {
    const questions = run("missed"), keys = new Set([questions[4].key, questions[7].key, questions[40].key]);
    expect(pickFromDeck(questionDeck("missed", "de"), keys).map((question) => question.key)).toEqual([questions[4].key, questions[7].key, questions[40].key]);
  });
});
