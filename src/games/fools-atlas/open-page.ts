import { loadCountries, type CountryFeature } from "@/lib/geo";
import type { Locale } from "@/lib/types";
import { fontOf, groundOf, paperOf, type Ground, type Size } from "./ground";
import type { Code, Spot } from "./pages";
import { wholeOf } from "./pranks";
import type { Round } from "./run";
import type { Scene } from "./scene";
import { sceneOf } from "./tidy";

export interface World { countries: readonly CountryFeature[]; capitals: ReadonlyMap<Code, Spot> }

interface Capital { code: string; lat: number; lng: number }

export async function loadWorld(): Promise<World> {
  const [countries, response] = await Promise.all([loadCountries("50m"), fetch("/geo/capitals.json")]);
  if (!response.ok) throw new Error("Capitals unavailable");
  const capitals: Capital[] = await response.json();
  return { countries, capitals: new Map(capitals.map(({ code, lat, lng }): [Code, Spot] => [code, [lng, lat]])) };
}

/** Projecting a page takes a moment, so the last few stay, and the next one can be drawn ahead of its turn. */
const drawn = new Map<string, Ground>();
const KEPT = 4;

export function openPage(round: Round, size: Size, locale: Locale, world: World): Scene {
  const key = `${round.key} ${size.width}x${size.height}`, whole = wholeOf(round.pranks);
  let ground = drawn.get(key);
  if (!ground) {
    ground = groundOf(round.page, size, world.countries, whole);
    drawn.set(key, ground);
    if (drawn.size > KEPT) drawn.delete(drawn.keys().next().value ?? key);
  }
  return sceneOf({ ground, font: fontOf(round.page, size), locale, layer: round.layer, pranks: round.pranks, capitals: world.capitals });
}

/** The largest map that fits into the room together with its paper and some air, never too flat and never too narrow. */
export function windowFor(room: Size, air: Size): Size {
  const fit = ({ head, rim }: { head: number; rim: number }): Size => {
    const width = Math.max(240, room.width - 2 * rim - air.width), height = Math.max(200, room.height - head - rim - air.height);
    return { width: Math.round(Math.min(width, height * 1.75)), height: Math.round(Math.min(height, width * 1.38)) };
  };
  // The paper depends on the map; a second look settles it, as less map never asks for more paper.
  return fit(paperOf(fit(paperOf(room))));
}
