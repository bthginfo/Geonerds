import { describe, expect, it } from "vitest";
import { distanceKm, type LatLng } from "@/components/globe/math";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import type { Locale } from "@/lib/types";
import { COUPLES } from "./couples";
import { explain, fellForTheMap, flatMiddle, goalOf, homeOf, howClose, judgeRound, namesOf, roundWith } from "./explain";
import { citiesOf, coupleKey, createRounds, POLES, wayOfCouple, type Round } from "./logic";
import { HALFWAY_HEARTS_MESSAGES } from "./messages";
import { reachOf } from "./scoring";
import { roughKm, TEXTS } from "./texts";

const LOCALES: Locale[] = ["en", "de"];
/** Every couple as a question. */
const ROUNDS: Round[] = COUPLES.map((couple) => {
  const [a, b] = citiesOf(couple), way = wayOfCouple(couple);
  return { key: coupleKey(couple), couple, a, b, ...way, reach: reachOf(way.km), marked: [true, true], view: { at: a } };
});
const poles = createRounds("easy", "poles").at(-1)!;
const north = ({ lat, lng }: LatLng, km: number): LatLng => ({ lat: lat + (lat > 40 ? -km : km) / 111.2, lng });
const told = (round: Round, heart: LatLng, locale: Locale) => explain(roundWith(round, heart), heart, judgeRound(round, heart), locale);

describe("the explanation", () => {
  it("is complete, short and clean for every couple in both languages, right or wrong", () => {
    for (const round of ROUNDS) for (const locale of LOCALES) for (const share of [0, 0.7, 2.4]) {
      const { title, answer, lines } = told(round, north(round.middle, round.reach * share), locale);
      expect(lines.length, round.key).toBeGreaterThanOrEqual(1);
      expect(lines.length, round.key).toBeLessThanOrEqual(2);
      expect(title.length, round.key).toBeLessThanOrEqual(28);
      expect(answer.length, round.key).toBeLessThanOrEqual(92);
      for (const text of [title, answer, ...lines]) {
        expect(text, round.key).not.toMatch(/undefined|NaN|\s\s|\s[.,]|,,|\.\.|\s[-–—]\s/);
        expect(text.length, round.key).toBeLessThanOrEqual(150);
      }
      for (const text of [answer, ...lines]) expect(text, round.key).toMatch(/[.“”]$/);
    }
  });

  it("says how far the known place is, as it was measured", () => {
    for (const round of ROUNDS) {
      const { near } = round.couple!, { answer } = told(round, round.middle, "en"), km = near && distanceKm(round.middle, near);
      if (km === undefined) expect(answer, round.key).toBe(TEXTS.en.they(round.couple!.meet.en));
      else if (km < 30) expect(answer, round.key).toContain("close to");
      else expect(answer, round.key).toContain(`${roughKm(km)}\u00a0km from ${near!.en}`);
    }
  });

  it("tells hearts that fit a flat map what went wrong, and only those", () => {
    const los = ROUNDS.find((round) => [round.couple!.a, round.couple!.b].sort().join() === "berlin,los-angeles")!, flat = flatMiddle(los.a, los.b);
    expect(flat.lat).toBeLessThan(los.middle.lat - 15);
    expect(told(los, flat, "en").lines[0]).toMatch(/flat map.*north/);
    expect(told(los, flat, "de").lines[0]).toMatch(/flachen Karte.*Norden/);
    expect(told(los, los.middle, "en").lines).toHaveLength(1);
    for (const round of ROUNDS) {
      expect(fellForTheMap(round, round.middle, judgeRound(round, round.middle)), round.key).toBe(false);
      if (round.km < 1500) expect(fellForTheMap(round, flatMiddle(round.a, round.b), judgeRound(round, flatMiddle(round.a, round.b))), round.key).toBe(false);
      // South of the equator the ways bend the other way.
      const at = flatMiddle(round.a, round.b), verdict = judgeRound(round, at);
      if (fellForTheMap(round, at, verdict) && at.lat < -20) expect(told(round, at, "en").lines[0], round.key).toMatch(/south/);
    }
  });

  it("lets the bear and the penguin meet where the heart points to, anywhere on the equator", () => {
    for (let lng = -180; lng < 180; lng += 7) for (const locale of LOCALES) {
      const heart = { lat: 3, lng }, round = roundWith(poles, heart), { title, answer, lines } = told(poles, heart, locale);
      expect(round.middle).toEqual({ lat: 0, lng });
      expect(judgeRound(poles, heart).good).toBe(true);
      expect(title).toBe(TEXTS[locale].equatorRight(TEXTS[locale].km(3 * 111.195)));
      expect(answer).not.toMatch(/undefined|\s\s/);
      expect(lines).toEqual([TEXTS[locale].equator, TEXTS[locale].never]);
    }
    // A heart far from the equator stays visible: the birds meet beside it, but it is still measured straight down.
    const lost = { lat: 30, lng: 170 };
    expect(roundWith(poles, lost).middle).toEqual({ lat: 0, lng: -158 });
    expect(distanceKm(lost, goalOf(poles, lost))).toBeCloseTo(judgeRound(poles, lost).km, 3);
    expect(told(poles, { lat: 0.2, lng: 10 }, "en").title).toBe(TEXTS.en.equatorSpot);
    expect(told(poles, { lat: 30, lng: 10 }, "en").title).toBe(TEXTS.en.equatorWrong(TEXTS.en.km(30 * 111.195)));
  });
});

it("the list of answers says the same as the panel", () => {
  for (const locale of LOCALES) {
    const x = TEXTS[locale];
    for (const round of ROUNDS) for (const share of [0, 0.7, 2.4]) {
      const heart = north(round.middle, round.reach * share), verdict = judgeRound(round, heart), note = howClose(round, verdict, locale);
      expect(note, round.key).toBe(told(round, heart, locale).title === x.spot ? x.exact : x.off(x.km(verdict.km)));
    }
    for (const lat of [0, 0.5, -1, 1.5, 4, -30]) {
      const heart = { lat, lng: 10 }, verdict = judgeRound(poles, heart), { title } = told(poles, heart, locale);
      expect(howClose(poles, verdict, locale)).toBe(title === x.equatorSpot ? x.onEquator : x.equatorWrong(x.km(verdict.km)));
      if (title !== x.equatorSpot) expect(title).toContain(x.km(verdict.km));
    }
  }
});

it("a number and its unit always stay on one line", () => {
  const torn = /\d\.? (?:km\b|kilomet|met(?:re|er)|degree|grad\b|million|point|punkt|jahrhundert)/i;
  for (const locale of LOCALES) {
    const said = [poles, ...ROUNDS].flatMap((round) => [0, 0.7, 2.4].flatMap((share) => {
      const heart = north(round.middle, round.reach * share), { title, answer, lines } = told(round, heart, locale);
      return [title, answer, ...lines, howClose(round, judgeRound(round, heart), locale)];
    }));
    for (const text of [...said, ...Object.values(HALFWAY_HEARTS_MESSAGES[locale])]) expect(text).not.toMatch(torn);
  }
});

describe("names", () => {
  it("stand on both sides of every question and are short enough for a phone", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const round of createRounds(difficulty, "names")) for (const locale of LOCALES) {
      const names = namesOf(round, locale);
      expect(names.every(Boolean)).toBe(true);
      if (round.key === POLES) expect(names).toEqual([TEXTS[locale].bear, TEXTS[locale].penguin]);
    }
    for (const round of ROUNDS) for (const locale of LOCALES) for (const city of citiesOf(round.couple!)) {
      expect(city[locale].length, city.en).toBeLessThanOrEqual(18);
      expect(homeOf(city, locale).length, city.en).toBeLessThanOrEqual(24);
    }
  });
});

it("both languages have the same words", () => {
  expect(Object.keys(TEXTS.de)).toEqual(Object.keys(TEXTS.en));
  expect(TEXTS.en.km(1234)).toBe("1,230\u00a0km");
  expect(TEXTS.de.km(1234)).toBe("1.230\u00a0km");
  expect(TEXTS.en.km(47.4)).toBe("47\u00a0km");
});
