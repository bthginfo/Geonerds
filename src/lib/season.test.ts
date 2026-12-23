import { describe, expect, it } from "vitest";
import { newYearOf, previewSeason, SEASON_SCRIPT, seasonAt } from "./season";

const at = (year: number, month: number, day: number, hour = 12) => new Date(year, month - 1, day, hour);

function runScript(now: Date, search = "", saved: string | null = null) {
  const dataset: Record<string, string> = {};
  class FixedDate extends Date { constructor() { super(now.getTime()); } }
  new Function("document", "location", "localStorage", "Date", SEASON_SCRIPT)({ documentElement: { dataset } }, { search }, { getItem: () => saved }, FixedDate);
  return dataset;
}

describe("season calendar", () => {
  it.each([
    [at(2026, 12, 19, 23), null], [at(2026, 12, 20, 0), "holiday"], [at(2026, 12, 23), "holiday"], [at(2026, 12, 30, 23), "holiday"],
    [at(2026, 12, 31, 0), "newyear"], [at(2027, 1, 1), "newyear"], [at(2027, 1, 2, 23), "newyear"], [at(2027, 1, 3, 0), null], [at(2027, 7, 1), null],
  ])("%s is %s", (date, season) => expect(seasonAt(date)).toBe(season));

  it("decides the same in the script that runs before the first paint", () => {
    for (let day = 0; day < 366; day++) {
      const date = at(2027, 1, 1 + day);
      expect(runScript(date).season ?? null, date.toDateString()).toBe(seasonAt(date));
    }
    for (const search of ["?season=holiday", "?a=1&season=newyear", "?season=off", "?season=summer", ""]) {
      const preview = previewSeason(search), date = at(2026, 12, 25);
      expect(runScript(date, search).season ?? null, search).toBe(preview === undefined ? "holiday" : preview);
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
