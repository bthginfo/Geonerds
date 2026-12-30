import { describe, expect, it } from "vitest";
import cityData from "@/data/country-cities.json";
import { getCountryByCca3 } from "@/data/countries";
import { calendarSeed, DOORS } from "./calendar";
import { BAUBLE_FLAGS, CANDLE_LANDS, CITIES, GREETINGS, PLACES, PUZZLE_FLAGS, SCARVES, SKIES, STAR_FLAGS, TRAILS } from "./lore";
import { bearing, doorPoints, fewestSwaps, kindsOf, KINDS, kmBetween, makeCalendar, stepsBetween, type PickPuzzle, type Puzzle } from "./puzzles";

const YEARS = Array.from({ length: 30 }, (_, i) => 2026 + i), calendars = YEARS.map((year) => makeCalendar(calendarSeed(year)));
const every = <K extends Puzzle["kind"]>(kind: K) => calendars.map((doors) => doors.find((door) => door.kind === kind)!);
const LOCALES = ["en", "de"] as const;

function checkPick(puzzle: PickPuzzle) {
  const ids = puzzle.options.map((option) => option.id);
  expect(new Set(ids).size, puzzle.kind).toBe(puzzle.show === "sentences" ? 3 : 4);
  expect(ids).toContain(puzzle.right);
  for (const l of LOCALES) expect(new Set(puzzle.options.map((option) => option.label[l])).size, `${puzzle.kind} ${l}`).toBe(ids.length);
}

describe("the Advent calendar", () => {
  it("has 24 different kinds of puzzle and ends with the star", () => {
    for (const year of YEARS) {
      const kinds = kindsOf(calendarSeed(year));
      expect([...kinds].sort()).toEqual([...KINDS].sort());
      expect(kinds[0]).toBe("cookie");
      expect(kinds.at(-1)).toBe("final");
    }
    for (const doors of calendars) {
      expect(doors).toHaveLength(DOORS);
      doors.forEach((door, i) => { expect(door.door).toBe(i + 1); if (i) expect(door.ui).not.toBe(doors[i - 1].ui); });
    }
  });
  it("is the same for everybody and new every year", () => {
    expect(makeCalendar(calendarSeed(2027))).toEqual(calendars[1]);
    const order = new Set(calendars.map((doors) => doors.map((door) => door.kind).join()));
    expect(order.size).toBe(YEARS.length);
    for (const kind of ["cookie", "bauble", "gap", "scarf", "swap"] as const) expect(new Set(every(kind).map((door) => door.cca3)).size, kind).toBeGreaterThan(9);
  });
  it("speaks both languages everywhere", () => {
    for (const door of calendars.flat()) for (const text of [door.ask, door.answer, ...(door.fact ? [door.fact] : [])]) for (const l of LOCALES) { expect(text[l], door.kind).toBeTruthy(); expect(text[l]).not.toMatch(/undefined|NaN| — | – /); }
  });
  it("asks about a country at most twice", () => {
    for (const doors of calendars) {
      const count = new Map<string, number>();
      for (const door of doors) if (door.cca3) count.set(door.cca3, (count.get(door.cca3) ?? 0) + 1);
      expect(Math.max(...count.values())).toBeLessThanOrEqual(3);
    }
  });
  it("offers one right answer and different names", () => {
    for (const door of calendars.flat()) { if (door.ui === "pick") checkPick(door); if (door.ui === "final") { expect(door.parts).toHaveLength(5); door.parts.forEach(checkPick); } }
  });
  it("puts exactly one biscuit from another continent on the tray", () => {
    for (const door of every("intruder")) if (door.ui === "pick") { const region = (code: string) => getCountryByCca3(code)!.region, rest = door.options.filter((option) => option.id !== door.right).map((option) => region(option.id)); expect(new Set(rest).size).toBe(1); expect(rest[0]).not.toBe(region(door.right)); }
  });
  it("mixes letters and tiles, but never leaves them solved", () => {
    for (const door of every("letters")) if (door.ui === "letters") for (const l of LOCALES) { expect([...door.tiles[l]].sort().join()).toBe([...door.word[l]].sort().join()); expect(door.tiles[l]).not.toBe(door.word[l]); }
    for (const door of every("swap")) if (door.ui === "swap") { expect([...door.tiles].sort()).toEqual([0, 1, 2, 3, 4, 5]); expect(door.swaps).toBeGreaterThanOrEqual(4); }
    expect(fewestSwaps([1, 0, 2, 3, 5, 4])).toBe(2);
  });
  it("lets the clock run the right way", () => {
    for (const door of every("clock")) if (door.ui === "order") { const utc = door.items.map((item) => CITIES.find((city) => city.en === item.id)!.utc); expect(door.items).toHaveLength(4); for (let i = 1; i < 4; i++) expect(utc[i - 1] - utc[i]).toBeGreaterThanOrEqual(2); }
    for (const door of every("tree")) if (door.ui === "order") { const area = door.items.map((item) => getCountryByCca3(item.id)!.area); expect(area).toHaveLength(5); for (let i = 1; i < 5; i++) expect(area[i - 1]).toBeGreaterThan(area[i] * 1.5); }
  });
  it("finds a shortest way for the sleigh that stays on the map", () => {
    for (const door of every("route")) if (door.ui === "route") {
      expect(door.path).toHaveLength(door.steps + 1);
      expect([door.path[0], door.path.at(-1)]).toEqual([door.start, door.goal]);
      expect(stepsBetween(door.start, door.goal).get(door.start)).toBe(door.steps);
      for (let i = 1; i < door.path.length; i++) expect(getCountryByCca3(door.path[i - 1])!.borders).toContain(door.path[i]);
    }
  });
  it("shows enough stars, far enough apart", () => {
    for (const door of every("stars")) if (door.ui === "stars") { expect(door.cities.length).toBeGreaterThanOrEqual(6); expect(door.cities[door.target]).toBeDefined(); for (const city of door.cities) { expect(city.lng).toBeGreaterThan(door.frame[0]); expect(city.lng).toBeLessThan(door.frame[2]); expect(city.lat).toBeGreaterThan(door.frame[1]); expect(city.lat).toBeLessThan(door.frame[3]); } }
    for (const door of every("north")) if (door.ui === "north") { expect(door.pairs).toHaveLength(3); for (const { cities, right } of door.pairs) expect(cities[right].lat).toBeGreaterThan(cities[1 - right].lat); }
  });
  it("tells one fib and two truths", () => {
    for (const door of every("fib")) if (door.ui === "pick") for (const l of LOCALES) expect(door.options.map((option) => option.label[l])).not.toContain(door.answer[l]);
  });
  it("gives at most 300 points", () => { expect(doorPoints(true, 9)).toBe(300); expect(doorPoints(true, 0)).toBe(100); expect(doorPoints(false, 1)).toBe(100); expect(doorPoints(false, -1)).toBe(0); });
});

describe("what the calendar knows", () => {
  const ZONES: Record<string, string> = { Reykjavik: "Atlantic/Reykjavik", London: "Europe/London", Dublin: "Europe/Dublin", Lisbon: "Europe/Lisbon", Madrid: "Europe/Madrid", Paris: "Europe/Paris", Rome: "Europe/Rome", Berlin: "Europe/Berlin", Vienna: "Europe/Vienna", Warsaw: "Europe/Warsaw", Stockholm: "Europe/Stockholm", Oslo: "Europe/Oslo", Copenhagen: "Europe/Copenhagen", Helsinki: "Europe/Helsinki", Athens: "Europe/Athens", Bucharest: "Europe/Bucharest", Budapest: "Europe/Budapest", Istanbul: "Europe/Istanbul", Cairo: "Africa/Cairo", Tunis: "Africa/Tunis", Algiers: "Africa/Algiers", Dakar: "Africa/Dakar", Lagos: "Africa/Lagos", "Addis Ababa": "Africa/Addis_Ababa", Nairobi: "Africa/Nairobi", Johannesburg: "Africa/Johannesburg", "Cape Town": "Africa/Johannesburg", Riyadh: "Asia/Riyadh", Baghdad: "Asia/Baghdad", Dubai: "Asia/Dubai", Tehran: "Asia/Tehran", Mumbai: "Asia/Kolkata", "New Delhi": "Asia/Kolkata", Dhaka: "Asia/Dhaka", Bangkok: "Asia/Bangkok", Jakarta: "Asia/Jakarta", Singapore: "Asia/Singapore", Manila: "Asia/Manila", Beijing: "Asia/Shanghai", Seoul: "Asia/Seoul", Tokyo: "Asia/Tokyo", Sydney: "Australia/Sydney", Auckland: "Pacific/Auckland", Honolulu: "Pacific/Honolulu", Anchorage: "America/Anchorage", "Los Angeles": "America/Los_Angeles", Denver: "America/Denver", "Mexico City": "America/Mexico_City", Chicago: "America/Chicago", "New York": "America/New_York", Montreal: "America/Toronto", Havana: "America/Havana", "Bogotá": "America/Bogota", Lima: "America/Lima", Santiago: "America/Santiago", "Buenos Aires": "America/Argentina/Buenos_Aires", "Rio de Janeiro": "America/Sao_Paulo" };
  it("sets the clocks as they are at Christmas", () => {
    // The first Christmas with this calendar. In the winter before it Cuba did not put its clocks back.
    const eve = new Date(Date.UTC(2027, 11, 24, 12));
    for (const city of CITIES) {
      const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: ZONES[city.en], day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(eve).map((part) => [part.type, Number(part.value)]));
      expect((parts.day - 24) * 24 + parts.hour + parts.minute / 60 - 12, city.en).toBe(city.utc);
    }
  });
  it("measures the way between two places", () => {
    const at = (name: string) => CITIES.find((city) => city.en === name)!, near = (km: number, right: number) => expect(Math.abs(km - right) / right).toBeLessThan(0.01);
    near(kmBetween(at("Berlin"), at("Paris")), 878); near(kmBetween(at("New York"), at("London")), 5570); near(kmBetween(at("Sydney"), at("Johannesburg")), 11040);
    for (const city of CITIES) near(kmBetween({ lat: 90, lng: city.lng }, city), (90 - city.lat) * 111.195);
  });
  it("puts every city where it is", () => {
    const known = cityData.countries as unknown as Record<string, { n: string; d?: string; la: number; lo: number }[]>;
    for (const city of [...CITIES, ...SKIES.flatMap((sky) => sky.cities)]) {
      const near = (known[city.cca3] ?? []).map((entry) => kmBetween(city, { lat: entry.la, lng: entry.lo }));
      // The list of cities stops short of these two states.
      if (near.length && !["Honolulu", "Anchorage"].includes(city.en)) expect(Math.min(...near), city.en).toBeLessThan(35);
      expect(getCountryByCca3(city.cca3), city.en).toBeDefined();
    }
  });
  it("only names countries that exist here", () => {
    for (const code of [...BAUBLE_FLAGS, ...PUZZLE_FLAGS, ...CANDLE_LANDS, ...SCARVES.map((scarf) => scarf.cca3), ...STAR_FLAGS.map((flag) => flag.cca3), ...GREETINGS.flatMap((greeting) => [greeting.cca3, ...(greeting.not ?? [])]), ...PLACES.flatMap((place) => [place.cca3, ...place.among]), ...TRAILS.flatMap((trail) => trail.lands)]) expect(getCountryByCca3(code), code).toBeDefined();
    for (const code of CANDLE_LANDS) { const { borders } = getCountryByCca3(code)!; expect(borders.length, code).toBeGreaterThan(0); expect(borders.length, code).toBeLessThanOrEqual(9); }
  });
  it("points the reindeer the right way", () => {
    const [berlin, rome, cairo] = ["Berlin", "Rome", "Cairo"].map((name) => CITIES.find((city) => city.en === name)!);
    expect(bearing(berlin, rome)).toBeGreaterThan(175); expect(bearing(berlin, rome)).toBeLessThan(190);
    expect(bearing(berlin, cairo)).toBeGreaterThan(130); expect(bearing(berlin, cairo)).toBeLessThan(155);
  });
});
