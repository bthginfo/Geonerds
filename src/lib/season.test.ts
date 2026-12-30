import { describe, expect, it } from "vitest";
import { daysToEaster, daysToFeast, easterOf, feastOf, festivalsAt, lastDayOf, lunarNewYearOf, midsummerOf, MOON_YEARS, newYearOf, previewSeason, ramadans, SEASONS, seasonAt, seasonScript, type Season } from "./season";

const at = (year: number, month: number, day: number, hour = 12) => new Date(year, month - 1, day, hour);
const text = (date: Date | null) => date && `${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}`;
const script = seasonScript(2026);

function runScript(now: Date, search = "", saved: string | null = null, source = script) {
  const dataset: Record<string, string> = {};
  class FixedDate extends Date { constructor() { super(now.getTime()); } }
  new Function("document", "location", "localStorage", "Date", source)({ documentElement: { dataset } }, { search }, { getItem: () => saved }, FixedDate);
  return dataset;
}

/** The looks of a year as "first day to last day name". */
function looks(year: number) {
  const list: [string, string, string][] = [];
  for (let date = at(year, 1, 1); date.getFullYear() === year; date = at(year, date.getMonth() + 1, date.getDate() + 1)) {
    const season = seasonAt(date), day = `${date.getDate()}.${date.getMonth() + 1}.`;
    if (!season) { list.push(["", "", ""]); continue; }
    if (list.at(-1)?.[2] === season) list.at(-1)![1] = day; else list.push([day, day, season]);
  }
  return list.filter(([, , season]) => season).map(([first, last, season]) => `${first} to ${last} ${season}`);
}

describe("season calendar", () => {
  it.each([
    [at(2026, 12, 19, 23), "advent"], [at(2026, 12, 20, 0), "holiday"], [at(2026, 12, 23), "holiday"], [at(2026, 12, 30, 23), "holiday"],
    [at(2026, 12, 31, 0), "newyear"], [at(2027, 1, 1), "newyear"], [at(2027, 1, 2, 23), "newyear"], [at(2027, 1, 3, 0), null], [at(2027, 7, 1), null],
    // Easter Sunday is 28 March 2027 and 16 April 2028.
    [at(2027, 3, 19, 23), null], [at(2027, 3, 20, 0), "easter"], [at(2027, 3, 28), "easter"], [at(2027, 3, 29, 23), "easter"], [at(2027, 3, 30, 0), null],
    [at(2028, 3, 28), null], [at(2028, 4, 7, 23), null], [at(2028, 4, 8, 0), "easter"], [at(2028, 4, 17, 23), "easter"], [at(2028, 4, 18, 0), null],
  ])("%s is %s", (date, season) => expect(seasonAt(date)).toBe(season));

  it("wears one look at a time, and on the day of a feast its own", () => {
    expect(looks(2027)).toEqual([
      "1.1. to 2.1. newyear", "3.2. to 7.2. lunar", "8.2. to 13.2. ramadan", "14.2. to 14.2. valentine", "15.2. to 11.3. ramadan",
      "20.3. to 20.3. easter", "21.3. to 23.3. holi", "24.3. to 29.3. easter", "1.4. to 1.4. april", "19.6. to 27.6. midsummer",
      "25.10. to 26.10. halloween", "27.10. to 30.10. diwali", "31.10. to 31.10. halloween", "1.12. to 19.12. advent", "20.12. to 30.12. holiday", "31.12. to 31.12. newyear",
    ]);
    // Holi one day before Easter Sunday; Easter Sunday on 1 April.
    expect([at(2032, 3, 26), at(2032, 3, 27), at(2032, 3, 28), at(2029, 4, 1)].map(seasonAt)).toEqual(["holi", "holi", "easter", "easter"]);
    // Ramadan over Christmas and New Year.
    expect([25, 26, 30, 31].map((day) => seasonAt(at(2030, 12, day)))).toEqual(["holiday", "ramadan", "ramadan", "newyear"]);
    // Ramadan from the end of November until two days before Christmas Eve: each gets its share.
    expect([[11, 23], [11, 30], [12, 1], [12, 19], [12, 20], [12, 23], [12, 24]].map(([month, day]) => seasonAt(at(2033, month, day)))).toEqual(["ramadan", "ramadan", "advent", "advent", "ramadan", "ramadan", "holiday"]);
  });

  it("lists the games of all festivals that are on, the one with the look first", () => {
    expect(festivalsAt(at(2027, 2, 1))).toEqual(["lunar"]);
    expect(festivalsAt(at(2027, 2, 10))).toEqual(["ramadan", "lunar", "valentine"]);
    expect(festivalsAt(at(2027, 2, 14))).toEqual(["valentine", "ramadan", "lunar"]);
    expect(festivalsAt(at(2027, 12, 22))).toEqual(["holiday", "advent"]);
    expect(festivalsAt(at(2027, 8, 1))).toEqual([]);
    for (let day = 0; day < 366 * 12; day++) {
      const date = at(2027, 1, 1 + day), look = seasonAt(date), list = festivalsAt(date);
      if (look) expect(list[0], date.toDateString()).toBe(look);
      expect(new Set(list).size).toBe(list.length);
    }
  });

  it("knows the date of Easter", () => {
    const days = { 2024: "3/31", 2025: "4/20", 2026: "4/5", 2027: "3/28", 2028: "4/16", 2029: "4/1", 2030: "4/21", 2038: "4/25", 2285: "3/22" };
    for (const [year, day] of Object.entries(days)) { const date = easterOf(Number(year)); expect(`${date.getMonth() + 1}/${date.getDate()}`, year).toBe(day); }
    for (let year = 2020; year < 2200; year++) expect(easterOf(year).getDay(), String(year)).toBe(0);
    expect([at(2027, 3, 20), at(2027, 3, 28, 23), at(2027, 3, 29, 1)].map(daysToEaster)).toEqual([8, 0, -1]);
  });

  it("knows the date of Midsummer Eve", () => {
    expect([2026, 2027, 2028, 2032].map((year) => text(midsummerOf(year)))).toEqual(["19.6.2026", "25.6.2027", "23.6.2028", "25.6.2032"]);
    for (let year = 2020; year < 2120; year++) { const date = midsummerOf(year); expect(date.getDay()).toBe(5); expect(date.getDate()).toBeGreaterThanOrEqual(19); expect(date.getDate()).toBeLessThanOrEqual(25); }
  });

  it("agrees with the calendars of Node about Ramadan, Eid and Lunar New Year", () => {
    const parts = (calendar: string, date: Date) => Object.fromEntries(new Intl.DateTimeFormat(`en-u-ca-${calendar}`, { timeZone: "UTC", month: "numeric", day: "numeric" }).formatToParts(new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12))).map((part) => [part.type, part.value]));
    expect(ramadans[0]).toEqual({ start: at(2027, 2, 8, 0), eid: at(2027, 3, 9, 0) });
    for (const { start, eid } of ramadans) {
      expect(parts("islamic-umalqura", start), text(start)!).toMatchObject({ month: "9", day: "1" });
      expect(parts("islamic-umalqura", eid), text(eid)!).toMatchObject({ month: "10", day: "1" });
    }
    for (let year = MOON_YEARS.first; year <= MOON_YEARS.last; year++) {
      // New moon at four minutes to midnight in 2027 and seven minutes past it in 2030: Node's calendar is off by a day there.
      if (year !== 2027 && year !== 2030) expect(parts("chinese", lunarNewYearOf(year)!), String(year)).toMatchObject({ month: "1", day: "1" });
    }
    expect([2027, 2030].map((year) => text(lunarNewYearOf(year)))).toEqual(["6.2.2027", "3.2.2030"]);
  });

  it("still knows the moon for at least ten years", () => expect(MOON_YEARS.last - new Date().getFullYear()).toBeGreaterThanOrEqual(10));

  it("brings every season back each year", () => {
    for (let year = 2027; year < 2050; year++) {
      const seen = new Set<Season>(), listed = new Set<Season>();
      for (let day = 0; day < 366; day++) { const date = at(year, 1, 1 + day), season = seasonAt(date); if (season) seen.add(season); for (const entry of festivalsAt(date)) listed.add(entry); }
      expect([...listed].sort(), String(year)).toEqual([...SEASONS].sort());
      // The trick of 1 April makes room for Easter.
      expect([...seen].sort(), String(year)).toEqual(SEASONS.filter((season) => season !== "april" || year !== 2029 && year !== 2040).sort());
    }
  });

  it("says when a festival is and until when its games stay", () => {
    const now = at(2026, 12, 30);
    const table = Object.fromEntries(SEASONS.map((season) => [season, [text(feastOf(season, now)[0]), text(lastDayOf(season, now))]]));
    expect(table).toEqual({
      holiday: ["24.12.2026", "30.12.2026"], newyear: ["31.12.2026", "2.1.2027"], lunar: ["5.2.2027", "20.2.2027"], ramadan: ["8.2.2027", "11.3.2027"], valentine: ["14.2.2027", "15.2.2027"],
      holi: ["22.3.2027", "25.3.2027"], easter: ["28.3.2027", "29.3.2027"], april: ["1.4.2027", "4.4.2027"], midsummer: ["25.6.2027", "27.6.2027"],
      diwali: ["29.10.2027", "1.11.2027"], halloween: ["31.10.2027", "1.11.2027"], advent: ["1.12.2026", "30.12.2026"],
    });
    expect(text(lastDayOf("newyear", at(2027, 1, 2)))).toBe("2.1.2027");
    expect(text(lastDayOf("newyear", at(2027, 1, 3)))).toBe("2.1.2028");
    expect([at(2027, 2, 3), at(2027, 2, 5), at(2027, 2, 9)].map((date) => daysToFeast("lunar", date))).toEqual([2, 0, -4]);
    // Beyond the tables nothing breaks.
    for (const season of SEASONS) expect(lastDayOf(season, at(2070, 6, 1))).toBeInstanceOf(Date);
  });

  it("decides the same in the script that runs before the first paint", () => {
    for (let day = 0; day < 365 * 5; day++) {
      const date = at(2026, 1, 1 + day);
      expect(runScript(date).season ?? null, date.toDateString()).toBe(seasonAt(date));
    }
    for (const search of [...SEASONS.map((season) => `?season=${season}`), "?a=1&season=newyear", "?season=off", "?season=summer", ""]) {
      const preview = previewSeason(search), date = at(2026, 12, 25);
      expect(runScript(date, search).season ?? null, search).toBe(preview === undefined ? "holiday" : preview);
    }
  });

  it("covers the year in which it was built and the four after it, and stays small", () => {
    for (const built of [2026, 2031, 2040]) for (const year of [built, built + 1, built + 4]) {
      expect(runScript(at(year, 12, 25), "", null, seasonScript(built)).season, `${built} ${year}`).toBe(seasonAt(at(year, 12, 25)));
      expect(runScript(easterOf(year), "", null, seasonScript(built)).season, `${built} ${year}`).toBe("easter");
    }
    expect(script.length).toBeLessThan(2800);
  });

  it("leaves the look out when the decoration is off", () => {
    expect(runScript(at(2026, 12, 25), "", '{"state":{"festive":false}}')).toEqual({});
    expect(runScript(at(2026, 12, 25), "", "broken")).toEqual({ season: "holiday" });
  });

  it("names the year being celebrated", () => {
    expect(newYearOf(at(2026, 12, 31))).toBe(2027);
    expect(newYearOf(at(2027, 1, 1))).toBe(2027);
  });
});
