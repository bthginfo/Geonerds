import type { Country } from "@/lib/types";
import { COUNTRIES } from "@/data/countries";
import anchors from "@/data/world-empire-anchors.json";

export type MapId = "europe" | "africa" | "asia" | "americas" | "pacific" | "world";
export const MAP_IDS: MapId[] = ["europe", "africa", "americas", "asia", "pacific", "world"];

export interface EmpireMap {
  id: MapId;
  countries: string[];
  /** Neighbours by land or curated sea link, restricted to this map and symmetric. */
  links: Record<string, string[]>;
  rivals: number;
  /** Conquests a player may attempt per turn. */
  orders: number;
  /** Share of the map that wins (for the player) or loses (for a rival) the campaign. */
  goal: number;
  /** Balances how often rivals challenge the player on maps of different size. */
  pressure: number;
}

/** Palestine and Taiwan stay on the map as neutral land and are never asked about. */
const EXCLUDED = new Set(["PSE", "TWN"]);
export const PLAYABLE: Country[] = COUNTRIES.filter((c) => c.independent && !EXCLUDED.has(c.cca3));
const BY_CODE = new Map(PLAYABLE.map((c) => [c.cca3, c]));

export function countryOf(cca3: string): Country {
  const country = BY_CODE.get(cca3);
  if (!country) throw new Error(`Unknown country ${cca3}`);
  return country;
}

/** [longitude, latitude] of the marker for a country. */
export function anchorOf(cca3: string): [number, number] {
  return (anchors as unknown as Record<string, [number, number]>)[cca3];
}

/**
 * Short crossings between coasts that face each other (or, for remote island
 * states, the nearest neighbours). They keep every map in one piece.
 */
export const SEA_LINKS: readonly (readonly [string, string])[] = [
  // North Atlantic, North Sea and Baltic
  ["ISL", "GBR"], ["ISL", "NOR"], ["ISL", "IRL"], ["GBR", "FRA"], ["GBR", "BEL"], ["GBR", "NLD"], ["GBR", "NOR"],
  ["DNK", "SWE"], ["DNK", "NOR"], ["FIN", "EST"], ["SWE", "LVA"],
  // Mediterranean
  ["ITA", "HRV"], ["ITA", "ALB"], ["ITA", "GRC"], ["MLT", "ITA"], ["CYP", "GRC"],
  ["CYP", "TUR"], ["CYP", "LBN"], ["CYP", "EGY"], ["MLT", "TUN"], ["MLT", "LBY"], ["ITA", "TUN"], ["PRT", "MAR"],
  // Red Sea and Persian Gulf
  ["EGY", "SAU"], ["SDN", "SAU"], ["ERI", "YEM"], ["DJI", "YEM"], ["BHR", "SAU"], ["BHR", "QAT"], ["IRN", "OMN"], ["IRN", "ARE"], ["QAT", "ARE"],
  // Around Africa and the Indian Ocean
  ["CPV", "SEN"], ["CPV", "MRT"], ["STP", "GAB"], ["STP", "GNQ"], ["COM", "MOZ"], ["COM", "TZA"], ["COM", "MDG"], ["MDG", "MOZ"],
  ["MUS", "MDG"], ["SYC", "MDG"], ["SYC", "KEN"], ["MUS", "SYC"], ["SYC", "MDV"], ["MDV", "LKA"], ["MDV", "IND"], ["LKA", "IND"],
  // Caribbean and Atlantic crossings
  ["USA", "CUB"], ["USA", "BHS"], ["BHS", "CUB"], ["BHS", "HTI"], ["CUB", "MEX"], ["CUB", "HTI"], ["CUB", "JAM"], ["JAM", "HTI"], ["JAM", "HND"],
  ["DOM", "KNA"], ["DOM", "VEN"], ["KNA", "ATG"], ["ATG", "DMA"], ["DMA", "LCA"], ["LCA", "VCT"], ["LCA", "BRB"], ["VCT", "BRB"], ["VCT", "GRD"],
  ["GRD", "TTO"], ["TTO", "VEN"], ["TTO", "GUY"], ["CAN", "ISL"], ["BRA", "SEN"], ["USA", "RUS"],
  // East and South-East Asia
  ["JPN", "KOR"], ["JPN", "CHN"], ["JPN", "RUS"], ["KOR", "CHN"], ["PHL", "MYS"], ["PHL", "IDN"], ["PHL", "BRN"], ["PHL", "VNM"], ["PHL", "JPN"],
  ["SGP", "MYS"], ["SGP", "IDN"],
  // Oceania
  ["AUS", "IDN"], ["AUS", "TLS"], ["AUS", "PNG"], ["AUS", "NZL"], ["PLW", "PHL"], ["PLW", "IDN"], ["PLW", "FSM"], ["FSM", "PNG"], ["FSM", "MHL"],
  ["MHL", "KIR"], ["KIR", "NRU"], ["KIR", "TUV"], ["NRU", "SLB"], ["PNG", "SLB"], ["SLB", "VUT"], ["VUT", "FJI"], ["FJI", "TUV"], ["FJI", "TON"],
  ["FJI", "WSM"], ["TON", "WSM"], ["TON", "NZL"], ["TUV", "WSM"],
];
const SEA = new Set(SEA_LINKS.flatMap(([a, b]) => [`${a}-${b}`, `${b}-${a}`]));
export function isSeaLink(a: string, b: string): boolean {
  return SEA.has(`${a}-${b}`);
}

/** Symmetric land borders; one-sided entries in the snapshot are data errors. */
export function landNeighbours(cca3: string): string[] {
  return countryOf(cca3).borders.filter((code) => BY_CODE.get(code)?.borders.includes(cca3));
}

/** Island and coastal states of South-East Asia that join Oceania on the Pacific map. */
const PACIFIC_EXTRA = ["PHL", "IDN", "TLS", "MYS", "BRN", "SGP"];
const MEMBERS: Record<MapId, (c: Country) => boolean> = {
  europe: (c) => c.region === "Europe",
  africa: (c) => c.region === "Africa",
  asia: (c) => c.region === "Asia",
  americas: (c) => c.region === "Americas",
  pacific: (c) => c.region === "Oceania" || PACIFIC_EXTRA.includes(c.cca3),
  world: () => true,
};
const SETTINGS: Record<MapId, Pick<EmpireMap, "rivals" | "orders" | "goal" | "pressure">> = {
  europe: { rivals: 3, orders: 2, goal: 0.6, pressure: 1 },
  africa: { rivals: 3, orders: 2, goal: 0.6, pressure: 1 },
  asia: { rivals: 3, orders: 2, goal: 0.6, pressure: 1.7 },
  americas: { rivals: 2, orders: 2, goal: 0.7, pressure: 2.5 },
  pacific: { rivals: 3, orders: 2, goal: 0.75, pressure: 2.7 },
  world: { rivals: 4, orders: 3, goal: 0.5, pressure: 1.42 },
};

const cache = new Map<MapId, EmpireMap>();
export function empireMap(id: MapId): EmpireMap {
  const cached = cache.get(id);
  if (cached) return cached;
  const countries = PLAYABLE.filter(MEMBERS[id]).map((c) => c.cca3).sort();
  const inside = new Set(countries);
  const links: Record<string, string[]> = {};
  for (const code of countries) {
    const sea = SEA_LINKS.flatMap(([a, b]) => (a === code ? [b] : b === code ? [a] : []));
    links[code] = [...new Set([...landNeighbours(code), ...sea])].filter((other) => inside.has(other)).sort();
  }
  const map = { id, countries, links, ...SETTINGS[id] };
  cache.set(id, map);
  return map;
}

/** Answers in a row an unfortified neutral country asks for, by population. */
export function tierOf(cca3: string): 1 | 2 | 3 {
  const { population } = countryOf(cca3);
  return population >= 60_000_000 ? 3 : population >= 10_000_000 ? 2 : 1;
}
/** Gold per turn. */
export function incomeOf(cca3: string): number {
  return [0, 2, 4, 7][tierOf(cca3)];
}
