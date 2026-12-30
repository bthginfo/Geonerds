import { readFileSync } from "node:fs";
import { indexWorld } from "@/games/jigsaw/region";
import { parseCountries } from "@/lib/geo";

/** The world map the game loads, for tests. */
export const WORLD = indexWorld(parseCountries(JSON.parse(readFileSync("public/geo/countries-50m.json", "utf8"))));
