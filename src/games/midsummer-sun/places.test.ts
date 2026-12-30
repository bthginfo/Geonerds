import { existsSync, readFileSync } from "node:fs";
import { geoContains } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { describe, expect, it } from "vitest";
import cities from "@/data/country-cities.json";
import { getCountryByCca3 } from "@/data/countries";
import { haversineKm } from "@/lib/utils";
import { flagOf, PLACES, placeById, regionName, whereIn, type Zone } from "./places";
import { minutesAt } from "./rounds";
import { DECLINATION, FULL_DAY, noonHeight, noonSide, REFERENCE_YEAR, RISING_HEIGHT, sunAt } from "./sun";

const june = (id: string) => Math.round(minutesAt(placeById(id))), december = (id: string) => Math.round(minutesAt(placeById(id), "december"));
const kilometres = (a: string, b: string) => haversineKm([placeById(a).lng, placeById(a).lat], [placeById(b).lng, placeById(b).lat]);

describe("the places", () => {
  it("are complete in both languages, with a flag that exists", () => {
    expect(PLACES.length).toBeGreaterThanOrEqual(80);
    expect(new Set(PLACES.map((place) => place.id)).size).toBe(PLACES.length);
    for (const place of PLACES) {
      for (const locale of ["en", "de"] as const) {
        expect(place.name[locale].length, place.id).toBeGreaterThan(1);
        expect(regionName(place, locale).length, place.id).toBeGreaterThan(2);
        expect(whereIn(place, locale)).toMatch(/^(in|at|am|an) /);
      }
      if (place.cca3) expect(existsSync(`public/flags-true/${flagOf(place)}.svg`), `${place.id} ${flagOf(place)}`).toBe(true);
      else expect(["Antarctica", "Greenland"]).toContain(regionName(place, "en"));
    }
    expect(PLACES.filter((place) => ["Africa", "Asia", "Americas"].includes(getCountryByCca3(place.cca3 ?? "")?.region ?? "")).length).toBeGreaterThan(45);
  });

  it("lie in their country and where the city dataset has them", () => {
    const topology = JSON.parse(readFileSync("public/geo/countries-10m.json", "utf8")) as Topology<{ countries: GeometryCollection }>;
    const shapes = feature(topology, topology.objects.countries).features;
    const rows = cities.countries as Record<string, { n: string; la: number; lo: number }[]>;
    let known = 0;
    for (const place of PLACES) {
      if (!place.cca3) { expect(place.zone === "polar" ? place.lat < -60 : place.lat > 60, place.id).toBe(true); continue; }
      const own = shapes.find((shape) => Number(shape.id) === Number(getCountryByCca3(place.cca3!)?.ccn3));
      expect(own, place.id).toBeTruthy();
      const around = [0, 0.1, 0.3].flatMap((far) => Array.from({ length: far ? 8 : 1 }, (_, i) => [place.lng + far * Math.cos((i * Math.PI) / 4), place.lat + far * Math.sin((i * Math.PI) / 4)] as [number, number]));
      expect(around.some((point) => geoContains(own!, point)), place.id).toBe(true);
      const city = (rows[place.cca3] ?? []).find((row) => row.n === place.name.en);
      if (!city) continue;
      known++;
      expect(haversineKm([city.lo, city.la], [place.lng, place.lat]), place.id).toBeLessThan(20);
    }
    expect(known).toBeGreaterThan(55);
  });

  it("belong to the zone they are asked for", () => {
    const rules: Record<Zone, (lat: number, minutes: number) => boolean> = {
      midnight: (lat, minutes) => lat > 67.2 && minutes === FULL_DAY, north: (lat, minutes) => lat > 59 && lat < 65.1 && minutes > 1100 && minutes < 1330,
      temperate: (lat) => lat > 40 && lat < 57, warm: (lat) => lat > 23.44 && lat < 40, tropics: (lat) => Math.abs(lat) < 23.44, south: (lat, minutes) => lat < -23.44 && minutes > 400, polar: (lat, minutes) => lat < -67.5 && minutes === 0,
    };
    for (const place of PLACES) expect(rules[place.zone](place.lat, minutesAt(place)), place.id).toBe(true);
  });

  it("are written plainly", () => {
    for (const place of PLACES) for (const text of [place.why.en, place.why.de]) {
      expect(text.length, `${place.id}: ${text}`).toBeLessThanOrEqual(132);
      expect(text).toMatch(/[.!]$/);
      expect(text).not.toMatch(/ [–—-] |·|\b(today|now|heute|jetzt)\b/);
    }
  });
});

/** Every number in a sentence, computed. */
describe("the sentences", () => {
  const apart = (a: string, b: string) => Math.abs(june(a) - june(b));
  it("about the same length are right", () => {
    for (const [a, b, most] of [["algiers", "tunis", 0], ["tehran", "tokyo", 0], ["capetown", "sydney", 0], ["doha", "dubai", 1], ["casablanca", "damascus", 2], ["casablanca", "baghdad", 2], ["damascus", "baghdad", 2], ["moscow", "copenhagen", 2], ["sanaa", "khartoum", 1]] as const) expect(apart(a, b), `${a} ${b}`).toBeLessThanOrEqual(most);
    for (const id of ["istanbul", "madrid", "newyork", "beijing"]) expect(Math.abs(june(id) - 900)).toBeLessThanOrEqual(10);
    for (const id of ["oslo", "helsinki", "petersburg"]) { expect(june(id)).toBeLessThan(19 * 60); expect(june(id)).toBeGreaterThan(19 * 60 - 15); }
    expect(june("beijing")).toBe(900);
    expect(june("dakar")).toBe(780);
    expect(june("antananarivo")).toBe(660);
  });

  it("about differences are right", () => {
    const facts: readonly (readonly [string, number, number, number])[] = [
      ["Nuuk and Reykjavík: two minutes", apart("nuuk", "reykjavik"), 2, 0], ["Anchorage over Oslo: half an hour", june("anchorage") - june("oslo"), 30, 5], ["Edinburgh and Moscow: three minutes", june("edinburgh") - june("moscow"), 3, 0],
      ["Paris over Montreal: half an hour", june("paris") - june("montreal"), 30, 3], ["Vienna and Paris: six minutes", june("paris") - june("vienna"), 6, 0], ["Rome under Berlin: an hour and a half", june("berlin") - june("rome"), 90, 8],
      ["Madrid and New York: two minutes", june("newyork") - june("madrid"), 2, 0], ["Vancouver over Paris: four minutes", june("vancouver") - june("paris"), 4, 0], ["Tripoli over Dubai: a good half hour", june("tripoli") - june("dubai"), 35, 4],
      ["Cairo over Nairobi: two hours", june("cairo") - june("nairobi"), 120, 4], ["Beirut in winter: four and a half hours", june("beirut") - december("beirut"), 270, 5], ["Damascus and Beirut: two minutes", june("beirut") - june("damascus"), 2, 0],
      ["Amman over Perth: four hours", june("amman") - june("perth"), 240, 12], ["Kuwait and Cairo: three minutes", june("cairo") - june("kuwait"), 3, 0], ["Dubai's shortest day", december("dubai"), 630, 6], ["Athens under Berlin: two hours", june("berlin") - june("athens"), 120, 4],
      ["Athens over Berlin in winter: almost two hours", december("athens") - december("berlin"), 112, 6], ["New Delhi under Beijing: an hour", june("beijing") - june("newdelhi"), 60, 3], ["Kathmandu under Cairo: eleven minutes", june("cairo") - june("kathmandu"), 11, 0],
      ["Khartoum under Cairo: an hour", june("cairo") - june("khartoum"), 60, 3], ["Mogadishu through the year", june("mogadishu") - december("mogadishu"), 15, 2], ["Mumbai under New Delhi: 40 minutes", june("newdelhi") - june("mumbai"), 40, 2],
      ["New York over Mexico City: nearly two hours", june("newyork") - june("mexicocity"), 108, 4], ["Bogotá over twelve hours", june("bogota") - 720, 24, 0], ["Quito over twelve hours", june("quito") - 720, 7, 0], ["Lima under twelve hours", 720 - june("lima"), 35, 0],
      ["Johannesburg over Cape Town: a good half hour", june("johannesburg") - june("capetown"), 36, 3], ["Sydney at Christmas", december("sydney") - june("sydney"), 270, 4], ["Buenos Aires under Berlin: seven hours", june("berlin") - june("buenosaires"), 420, 0],
      ["Casablanca over Santiago: four and a half hours", june("casablanca") - june("santiago"), 270, 5], ["Queenstown under Auckland: almost an hour", june("auckland") - june("queenstown"), 53, 3], ["Berlin's shortest day", december("berlin"), 459, 0],
      ["Dublin over Punta Arenas: nine and a half hours", Math.round(minutesAt({ ...placeById("london"), lat: 53.35, lng: -6.26 })) - june("puntaarenas"), 570, 5],
      ["Nights: Helsinki five hours", FULL_DAY - june("helsinki"), 300, 6], ["Yakutsk little more than four hours", FULL_DAY - june("yakutsk"), 252, 8], ["Oulu just two hours", FULL_DAY - june("oulu"), 118, 4], ["Ulaanbaatar 16 hours", june("ulaanbaatar"), 960, 3],
      ["Lagos half an hour over twelve", june("lagos") - 720, 30, 1],
    ];
    for (const [fact, actual, expected, slack] of facts) expect(Math.abs(actual - expected), `${fact}: ${actual}`).toBeLessThanOrEqual(slack);
    expect(FULL_DAY - june("reykjavik")).toBeLessThan(180);
    expect(FULL_DAY - june("trondheim")).toBeLessThan(210);
    expect(june("marrakesh") - june("khartoum")).toBeGreaterThan(60);
    expect(june("tunis")).toBeGreaterThan(june("tokyo"));
    expect(june("djibouti") - december("djibouti")).toBeLessThan(90);
    expect(june("djibouti") - december("djibouti")).toBeGreaterThan(75);
    expect(Math.abs(june("libreville") - december("libreville"))).toBeLessThanOrEqual(3);
    expect(december("manaus") - june("manaus")).toBeGreaterThanOrEqual(20);
    expect(december("manaus") - june("manaus")).toBeLessThan(25);
    expect(june("bangkok")).toBeLessThan(780);
    expect(june("nouakchott")).toBeGreaterThan(780);
    expect(june("nouakchott")).toBeLessThan(800);
    for (const day of [june("nairobi"), december("nairobi")]) { expect(day).toBeGreaterThan(720); expect(day).toBeLessThan(735); }
    expect(june("kinshasa")).toBeLessThan(720);
    expect(december("jakarta") - june("jakarta")).toBeLessThan(45);
    expect(Math.abs(june("singapore") - december("singapore"))).toBeLessThan(12);
  });

  it("about distances and latitudes are right", () => {
    const circle = 90 - DECLINATION.june, degree = 111.4;
    expect((circle - placeById("trondheim").lat) * degree).toBeCloseTo(350, -1);
    expect((circle - placeById("oulu").lat) * degree).toBeCloseTo(170, -1);
    expect(kilometres("vienna", "paris")).toBeGreaterThan(960);
    expect(kilometres("vienna", "paris")).toBeLessThan(1050);
    expect(kilometres("baghdad", "casablanca")).toBeGreaterThan(4700);
    expect(kilometres("baghdad", "casablanca")).toBeLessThan(5000);
    expect(placeById("singapore").lat * 110.6).toBeCloseTo(150, -1);
    // The northernmost point of the United States outside Alaska lies at 49.4 degrees.
    expect(placeById("london").lat).toBeGreaterThan(49.4);
    expect(Math.abs(placeById("amman").lat + placeById("perth").lat)).toBeLessThan(0.1);
    expect(Math.abs(placeById("casablanca").lat + placeById("santiago").lat)).toBeLessThan(0.3);
  });

  it("about the noon sun are right", () => {
    for (const id of ["muscat", "havana", "riyadh"]) expect(noonHeight(placeById(id).lat), id).toBeGreaterThan(88.5);
    expect(noonSide(placeById("jeddah").lat)).toBe("north");
    expect(noonSide(placeById("bangkok").lat)).toBe("north");
    expect(noonSide(placeById("riyadh").lat)).toBe("south");
  });

  it("about the long day and the long night are right", () => {
    /** Days in a row around the solstice on which the sun stays up (or down). */
    const run = (id: string, up: boolean) => {
      const { lat, lng } = placeById(id), start = Date.UTC(REFERENCE_YEAR, 5, 21) / 864e5 - 10957.5;
      const holds = (offset: number) => {
        const { declination } = sunAt(start + offset + 0.5 - lng / 360);
        return up ? Math.abs(lat + declination) - 90 > RISING_HEIGHT : 90 - Math.abs(lat - declination) < RISING_HEIGHT;
      };
      let from = 0, to = 0;
      while (holds(from - 1)) from--;
      while (holds(to + 1)) to++;
      const date = (offset: number) => new Date(Date.UTC(REFERENCE_YEAR, 5, 21 + offset));
      return { days: to - from + 1, first: date(from), last: date(to) };
    };
    const tromso = run("tromso", true), svalbard = run("longyearbyen", true), mcmurdo = run("mcmurdo", false);
    expect([tromso.first.getUTCMonth(), tromso.last.getUTCMonth()]).toEqual([4, 6]);
    expect(tromso.first.getUTCDate()).toBeGreaterThanOrEqual(14);
    expect(tromso.last.getUTCDate()).toBeGreaterThanOrEqual(21);
    expect([svalbard.first.getUTCMonth(), svalbard.last.getUTCMonth()]).toEqual([3, 7]);
    expect(svalbard.days / 30.4).toBeCloseTo(4, 0);
    expect([mcmurdo.first.getUTCMonth(), mcmurdo.last.getUTCMonth()]).toEqual([3, 7]);
    expect(mcmurdo.first.getUTCDate()).toBeGreaterThan(20);
    for (const [id, days, slack] of [["murmansk", 61, 4], ["hammerfest", 77, 4], ["kiruna", 49, 3], ["utqiagvik", 83, 2], ["ilulissat", 62, 5]] as const) expect(Math.abs(run(id, true).days - days), `${id} ${run(id, true).days}`).toBeLessThanOrEqual(slack);
    for (const [id, days, slack] of [["neumayer", 63, 4], ["concordia", 92, 7], ["belgrano", 118, 5]] as const) expect(Math.abs(run(id, false).days - days), `${id} ${run(id, false).days}`).toBeLessThanOrEqual(slack);
    // The cold record of 21 July 1983 fell into the polar night of Vostok.
    const vostok = run("vostok", false);
    expect(vostok.last.getTime()).toBeGreaterThan(Date.UTC(REFERENCE_YEAR, 6, 21));
    // At the pole the sun comes back in September.
    expect(run("southpole", false).last.getUTCMonth()).toBe(8);
  });
});
