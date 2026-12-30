import { describe, expect, it } from "vitest";
import { daysToEaster, easterOf, newYearOf, previewSeason, SEASONS, seasonAt, seasonScript } from "./season";

const at = (year: number, month: number, day: number, hour = 12) => new Date(year, month - 1, day, hour);
const script = seasonScript(2026);

function runScript(now: Date, search = "", saved: string | null = null, source = script) {
  const dataset: Record<string, string> = {};
  class FixedDate extends Date { constructor() { super(now.getTime()); } }
  new Function("document", "location", "localStorage", "Date", source)({ documentElement: { dataset } }, { search }, { getItem: () => saved }, FixedDate);
  return dataset;
}

describe("season calendar", () => {
  it.each([
    [at(2026, 12, 19, 23), null], [at(2026, 12, 20, 0), "holiday"], [at(2026, 12, 23), "holiday"], [at(2026, 12, 30, 23), "holiday"],
    [at(2026, 12, 31, 0), "newyear"], [at(2027, 1, 1), "newyear"], [at(2027, 1, 2, 23), "newyear"], [at(2027, 1, 3, 0), null], [at(2027, 7, 1), null],
    // Easter Sunday is 28 March 2027 and 16 April 2028.
    [at(2027, 3, 19, 23), null], [at(2027, 3, 20, 0), "easter"], [at(2027, 3, 28), "easter"], [at(2027, 3, 29, 23), "easter"], [at(2027, 3, 30, 0), null],
    [at(2028, 3, 28), null], [at(2028, 4, 7, 23), null], [at(2028, 4, 8, 0), "easter"], [at(2028, 4, 17, 23), "easter"], [at(2028, 4, 18, 0), null],
  ])("%s is %s", (date, season) => expect(seasonAt(date)).toBe(season));

  it("knows the date of Easter", () => {
    const days = { 2024: "3/31", 2025: "4/20", 2026: "4/5", 2027: "3/28", 2028: "4/16", 2029: "4/1", 2030: "4/21", 2038: "4/25", 2285: "3/22" };
    for (const [year, day] of Object.entries(days)) { const date = easterOf(Number(year)); expect(`${date.getMonth() + 1}/${date.getDate()}`, year).toBe(day); }
    for (let year = 2020; year < 2200; year++) expect(easterOf(year).getDay(), String(year)).toBe(0);
    expect([at(2027, 3, 20), at(2027, 3, 28, 23), at(2027, 3, 29, 1)].map(daysToEaster)).toEqual([8, 0, -1]);
  });

  it("brings every season back each year, once and in one piece", () => {
    for (let year = 2027; year < 2047; year++) {
      const seen: (string | null)[] = [];
      for (let day = 0; day < 365; day++) { const season = seasonAt(at(year, 1, 5 + day)); if (season !== seen.at(-1)) seen.push(season); }
      const visits = seen.filter((season) => season !== null);
      expect([...visits].sort(), String(year)).toEqual([...SEASONS].sort());
    }
  });

  it("decides the same in the script that runs before the first paint", () => {
    for (let day = 0; day < 366 * 8; day++) {
      const date = at(2026, 1, 1 + day);
      expect(runScript(date).season ?? null, date.toDateString()).toBe(seasonAt(date));
    }
    for (const search of ["?season=holiday", "?a=1&season=newyear", "?season=easter", "?season=off", "?season=summer", ""]) {
      const preview = previewSeason(search), date = at(2026, 12, 25);
      expect(runScript(date, search).season ?? null, search).toBe(preview === undefined ? "holiday" : preview);
    }
  });

  it("covers the year in which it was built and the ten after it", () => {
    for (const built of [2026, 2031, 2040]) for (const year of [built, built + 1, built + 10]) {
      expect(runScript(at(year, 1, 1), "", null, seasonScript(built)).season, `${built} ${year}`).toBe("newyear");
      expect(runScript(easterOf(year), "", null, seasonScript(built)).season, `${built} ${year}`).toBe("easter");
    }
  });

  it("keeps the calendar when only the decoration is off", () => {
    expect(runScript(at(2026, 12, 25), "", '{"state":{"festive":false}}')).toEqual({ season: "holiday", deco: "off" });
    expect(runScript(at(2026, 12, 25), "", "broken")).toEqual({ season: "holiday" });
  });

  it("names the year being celebrated", () => {
    expect(newYearOf(at(2026, 12, 31))).toBe(2027);
    expect(newYearOf(at(2027, 1, 1))).toBe(2027);
  });
});
