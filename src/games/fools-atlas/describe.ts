import { getCountryByCca3 } from "@/data/countries";
import type { Locale } from "@/lib/types";
import { FLAG_SIGNS } from "./facts";
import { LAKES, LINES, SEAS, placeName } from "./names";
import { areaDistance, ringArea, type Point, type Ring } from "./plane";
import { now, type Scene } from "./scene";
import type { Thing } from "./touch";

/** Labels for the keyboard and for screen readers. They say what is drawn, right or wrong, and never whether it is right. */

const PLACES: Record<Locale, readonly string[]> = {
  en: ["top left", "top", "top right", "left", "middle", "right", "bottom left", "bottom", "bottom right"],
  de: ["oben links", "oben", "oben rechts", "links", "in der Mitte", "rechts", "unten links", "unten", "unten rechts"],
};
const SIDES: Record<Locale, readonly string[]> = {
  en: ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"],
  de: ["Norden", "Nordosten", "Osten", "Südosten", "Süden", "Südwesten", "Westen", "Nordwesten"],
};
const eighth = (dx: number, dy: number) => (Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) + 8) % 8;

/** Which way a shape runs and which of its ends is the broad one; null when it is about as wide as it is long. */
export function runOf(ring: Ring): { from: number; to: number; broad: number | null } | null {
  let area = 0, x = 0, y = 0;
  const steps = ring.map((p, i) => { const q = ring[(i + 1) % ring.length], cross = p[0] * q[1] - q[0] * p[1]; area += cross / 2; x += (p[0] + q[0]) * cross / 6; y += (p[1] + q[1]) * cross / 6; return [p, q] as const; });
  if (Math.abs(area) < 1) return null;
  x /= area; y /= area;
  let xx = 0, yy = 0, xy = 0;
  for (const [p, q] of steps) {
    const [ax, ay, bx, by] = [p[0] - x, p[1] - y, q[0] - x, q[1] - y], cross = (ax * by - bx * ay) / area;
    xx += cross * (ax * ax + ax * bx + bx * bx) / 12; yy += cross * (ay * ay + ay * by + by * by) / 12; xy += cross * (ax * by + 2 * ax * ay + 2 * bx * by + bx * ay) / 24;
  }
  const spread = Math.hypot(xx - yy, 2 * xy), long = (xx + yy + spread) / 2, short = (xx + yy - spread) / 2;
  if (long < 2.2 * short) return null;
  const angle = Math.atan2(2 * xy, xx - yy) / 2, dx = Math.cos(angle), dy = Math.sin(angle);
  // The centre of the area lies nearer to the broad end than to the pointed one.
  const reach = ring.map((point) => (point[0] - x) * dx + (point[1] - y) * dy), ahead = Math.max(...reach), behind = -Math.min(...reach);
  const forward = eighth(dx, dy), back = (forward + 4) % 8, [from, to] = forward < back ? [forward, back] : [back, forward];
  return { from, to, broad: Math.abs(ahead / behind - 1) < 0.16 ? null : ahead < behind ? forward : back };
}

export interface Describer { labelOf: (thing: Thing) => string; }

export function describer(scene: Scene, things: readonly Thing[], solved: ReadonlySet<number>, locale: Locale): Describer {
  const en = locale === "en", { ground } = scene, { width, height } = ground.size;
  const spot = ([x, y]: Point) => PLACES[locale][Math.min(2, Math.max(0, Math.floor((3 * x) / width))) + 3 * Math.min(2, Math.max(0, Math.floor((3 * y) / height)))];
  const lands = things.filter((thing) => thing.kind === "land");
  /** The name that stands on a country, right or wrong. */
  const written = (thing: Thing): string | null => {
    const mark = scene.names.find((name) => now(name.shown, name.by, solved) && thing.marks[0] && Math.hypot(now(name.at, name.by, solved)[0] - thing.at[0], now(name.at, name.by, solved)[1] - thing.at[1]) < 1);
    return mark ? placeName(mark.code, locale) : null;
  };
  const names = new Map(lands.map((thing) => [thing.id, written(thing)] as const));
  const sizes = new Map(lands.map((thing) => [thing.id, Math.abs(thing.areas[0].reduce((sum, ring) => sum + ringArea(ring), 0))] as const));
  const list = (words: readonly string[]) => words.slice(0, 4).join(", ");
  const near = (point: Point, but?: string) => lands.filter((thing) => thing.id !== but && names.get(thing.id)).map((thing) => ({ name: names.get(thing.id) ?? "", gap: areaDistance(thing.areas[0], point) })).sort((a, b) => a.gap - b.gap).slice(0, 2).map(({ name }) => name);
  const sizeOf = (thing: Thing): string => {
    const own = sizes.get(thing.id) ?? 0, others = lands.filter((one) => one.id !== thing.id && names.get(one.id) && names.get(one.id) !== names.get(thing.id)).map((one) => ({ name: names.get(one.id) ?? "", ratio: own / (sizes.get(one.id) ?? 1) }));
    if (!others.length) return "";
    const twin = others.reduce((best, one) => (Math.abs(Math.log(one.ratio)) < Math.abs(Math.log(best.ratio)) ? one : best));
    if (Math.abs(Math.log(twin.ratio)) < 0.22) return en ? `about as large as ${twin.name}` : `etwa so groß wie ${twin.name}`;
    return twin.ratio > 1 ? (en ? `larger than ${twin.name}` : `größer als ${twin.name}`) : (en ? `smaller than ${twin.name}` : `kleiner als ${twin.name}`);
  };
  const landLabel = (thing: Thing): string => {
    const name = names.get(thing.id) ?? (en ? "Country without a name" : "Land ohne Namen"), adrift = thing.id.startsWith("copy") || scene.actors.some((actor) => !actor.copy && actor.land.code === thing.code && !solved.has(actor.by) && scene.pranks[actor.by].kind === "moved");
    const borders = adrift ? [] : (getCountryByCca3(thing.code)?.borders ?? []).flatMap((code) => names.get(`land:${code}`) ?? []);
    const where = borders.length ? `${en ? "borders" : "grenzt an"} ${list(borders)}` : `${en ? "near" : "nahe"} ${list(near(thing.at, thing.id))}`;
    const run = runOf(thing.areas[0].reduce((best, ring) => (Math.abs(ringArea(ring)) > Math.abs(ringArea(best)) ? ring : best)));
    const shape = run ? (en ? `runs from ${SIDES.en[run.from]} to ${SIDES.en[run.to]}${run.broad === null ? "" : `, broader in the ${SIDES.en[run.broad]}`}` : `zieht sich von ${SIDES.de[run.from]} nach ${SIDES.de[run.to]}${run.broad === null ? "" : `, breiter im ${SIDES.de[run.broad]}`}`) : "";
    return [name, spot(thing.at), where, sizeOf(thing), shape].filter(Boolean).join(", ");
  };
  const under = (point: Point) => { const land = lands.find((thing) => areaDistance(thing.areas[0], point) < 3); return land ? (names.get(land.id) ?? (en ? "a country without a name" : "einem Land ohne Namen")) : null; };
  const labelOf = (thing: Thing): string => {
    switch (thing.kind) {
      case "land": return landLabel(thing);
      case "gap": case "water": return `${en ? "Open water" : "Offenes Wasser"}, ${spot(thing.at)}, ${en ? "near" : "nahe"} ${list(near(thing.at))}`;
      case "capital": { const mark = scene.capitals.find((one) => one.code === thing.code), land = under(thing.at); return `${en ? "Capital" : "Hauptstadt"} ${mark ? now(mark.lines, mark.by, solved)[0] : ""}, ${land ? `in ${land}` : spot(thing.at)}`; }
      case "flag": return `${en ? "Flag beside" : "Flagge neben"} ${list(near(thing.at).slice(0, 1))}: ${FLAG_SIGNS[thing.code][locale].replace("=", "")}`;
      case "sea": return `${en ? "Sea" : "Meer"}: ${SEAS[thing.code].print[locale].replace(/-\n/g, "").replace("\n", " ")}, ${spot(thing.at)}, ${en ? "near" : "nahe"} ${list(near(thing.at))}`;
      case "line": { const mark = scene.lines.find((one) => one.id === thing.code), crossed = [...new Set((thing.line ?? []).filter(([x, y]) => x > 0 && x < width && y > 0 && y < height).flatMap((point) => under(point) ?? []))]; return `${en ? "Line" : "Linie"}: ${mark ? now(mark.lines, mark.by, solved)[0] : LINES[thing.code as "equator"].name[locale]}${crossed.length ? `, ${en ? "through" : "durch"} ${list(crossed)}` : `, ${en ? "across the sea" : "durchs Meer"}`}`; }
      case "compass": { const { angle, letters, by } = scene.compass, turn = now(angle, by, solved), at = (i: number) => (en ? ["at the top", "on the right", "at the bottom", "on the left"] : ["oben", "rechts", "unten", "links"])[(i + Math.round(turn / 90) + 4) % 4], shown = now(letters, by, solved); return `${en ? "Compass" : "Windrose"}: ${shown.map((letter, i) => `${letter} ${at(i)}`).join(", ")}`; }
      case "title": return `${en ? "Heading" : "Überschrift"}: ${now(scene.title.text, scene.title.by, solved)}`;
      case "island": { const mark = scene.islands.find((one) => one.id === thing.code); return `${mark?.name.join(" ") ?? ""}, ${en ? "island" : "Insel"}, ${spot(thing.at)}, ${en ? "near" : "nahe"} ${list(near(thing.at))}`; }
      case "lake": return `${en ? "Lake" : "See"}: ${LAKES[thing.code][locale].replace(/^(der|das|the) /, "")}`;
    }
  };
  return { labelOf };
}
