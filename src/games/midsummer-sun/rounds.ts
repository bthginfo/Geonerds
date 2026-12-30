import { pickFresh, type Recent } from "@/games/recent";
import { createSeededRandom } from "@/lib/random";
import type { Difficulty } from "@/lib/types";
import { pickOne, shuffle } from "@/lib/utils";
import { PLACES, placeById, type Place, type Zone } from "./places";
import { dayLength, FULL_DAY, type SolsticeDay } from "./sun";

/**
 * The questions of a run. Every run crosses the whole globe, from the midnight
 * sun to the polar night, because only the contrast shows the rule. Seven times
 * the player turns the wreath; twice the wreath asks them: once it is split
 * between two cities, once it shows a day and looks for its city. On hard one
 * of the cities comes back in December.
 */

export type Round =
  | { kind: "wreath"; key: string; place: Place; day: SolsticeDay; minutes: number }
  | { kind: "duel"; key: string; places: readonly [Place, Place]; minutes: readonly [number, number]; /** The place with more light. */ longer: 0 | 1 }
  | { kind: "find"; key: string; place: Place; minutes: number; options: readonly Place[] };

/** Rounds in a run. */
export const roundCount = (difficulty: Difficulty) => (difficulty === "hard" ? 10 : 9);
const known = new WeakMap<Place, Partial<Record<SolsticeDay, number>>>();
/** Length of the day at a place in minutes; every run asks for it hundreds of times. */
export function minutesAt(place: Place, day: SolsticeDay = "june"): number {
  const days = known.get(place) ?? {};
  known.set(place, days);
  return (days[day] ??= dayLength(place, day));
}
export const roundKey = (round: Round) => round.key;

const LEVELS: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 3 };
/** Most players of this site live in Arab countries: at least one city of every run lies there. */
const ARAB_COUNTRIES = new Set(["DZA", "TUN", "LBY", "MAR", "MRT", "EGY", "SDN", "DJI", "SOM", "LBN", "SYR", "JOR", "IRQ", "KWT", "SAU", "ARE", "QAT", "OMN", "YEM"]);
export const isArab = (place: Place) => !!place.cca3 && ARAB_COUNTRIES.has(place.cca3);

/** By how many minutes the two cities of a split wreath differ. */
export const DUEL_GAP: Record<Difficulty, readonly [number, number]> = { easy: [80, 420], medium: [35, 160], hard: [14, 60] };
/** Two cities whose order is worth thinking about. Which one has more light is computed, never written down. */
const DUELS: readonly (readonly [string, string])[] = [
  // Easy: another zone, sometimes another season
  ["cairo", "stockholm"], ["sydney", "dubai"], ["berlin", "nairobi"], ["riyadh", "london"], ["casablanca", "rio"], ["newyork", "singapore"], ["oslo", "rome"], ["capetown", "bangkok"],
  ["moscow", "newdelhi"], ["tokyo", "jakarta"], ["reykjavik", "istanbul"], ["buenosaires", "madrid"], ["paris", "havana"], ["helsinki", "athens"], ["mexicocity", "copenhagen"], ["tunis", "khartoum"],
  // Medium: the map in the head is often wrong
  ["london", "newyork"], ["paris", "montreal"], ["cairo", "algiers"], ["berlin", "vancouver"], ["istanbul", "dubai"], ["tokyo", "vienna"], ["marrakesh", "dakar"], ["beijing", "kathmandu"], ["damascus", "jeddah"],
  ["madrid", "edinburgh"], ["rome", "vienna"], ["muscat", "tehran"], ["perth", "ushuaia"], ["johannesburg", "kinshasa"], ["moscow", "rome"], ["amman", "mumbai"], ["baghdad", "sanaa"], ["stockholm", "copenhagen"], ["auckland", "lima"], ["riga", "berlin"],
  // Hard: only a few degrees apart
  ["tunis", "cairo"], ["beirut", "amman"], ["riyadh", "havana"], ["mexicocity", "khartoum"], ["athens", "casablanca"], ["oslo", "stockholm"], ["anchorage", "helsinki"], ["yakutsk", "petersburg"], ["paris", "ulaanbaatar"], ["newyork", "tokyo"],
  ["capetown", "auckland"], ["antananarivo", "lima"], ["riga", "copenhagen"], ["kuwait", "doha"], ["nouakchott", "bangkok"], ["lagos", "djibouti"], ["trondheim", "yakutsk"], ["johannesburg", "sydney"], ["montreal", "istanbul"], ["quito", "jakarta"],
];
const duelKey = ([a, b]: readonly [string, string]) => `duel:${a}-${b}`;

/** Which day belongs to the wreath: the options lie at least so far apart, and so close that nobody can rule them out at once. */
export const FIND_GAP: Record<Difficulty, number> = { easy: 70, medium: 40, hard: 22 };
const FIND_SPAN: Record<Difficulty, number> = { easy: 330, medium: 200, hard: 110 };
const TILES = 4;

const ZONES: readonly Zone[] = ["midnight", "north", "temperate", "warm", "tropics", "south", "polar"];
const isPolar = (round: Round) => round.kind === "wreath" && (round.minutes === 0 || round.minutes === FULL_DAY);

function duelRound(difficulty: Difficulty, random: () => number, recent?: Recent): Round {
  const [least, most] = DUEL_GAP[difficulty];
  const gap = ([a, b]: readonly [string, string]) => Math.abs(minutesAt(placeById(a)) - minutesAt(placeById(b)));
  const familiar = (pair: readonly [string, string]) => pair.every((id) => placeById(id).level <= LEVELS[difficulty]);
  const [pair] = pickFresh(DUELS.filter((pair) => familiar(pair) && gap(pair) >= least && gap(pair) <= most), duelKey, 1, random, recent);
  const places = (random() < 0.5 ? pair : [pair[1], pair[0]]).map(placeById) as [Place, Place], minutes: [number, number] = [minutesAt(places[0]), minutesAt(places[1])];
  return { kind: "duel", key: duelKey(pair), places, minutes, longer: minutes[0] > minutes[1] ? 0 : 1 };
}

/** Three other cities around the right one, all of them clearly apart from each other. */
export function findOptions(target: Place, pool: readonly Place[], difficulty: Difficulty, random: () => number): Place[] | null {
  const minutes = minutesAt(target), chosen = [target];
  const near = shuffle(pool.filter((place) => place.id !== target.id && Math.abs(minutesAt(place) - minutes) <= FIND_SPAN[difficulty]), random);
  for (const place of near) {
    if (chosen.length === TILES) break;
    if (chosen.every((other) => Math.abs(minutesAt(other) - minutesAt(place)) >= FIND_GAP[difficulty])) chosen.push(place);
  }
  return chosen.length === TILES ? shuffle(chosen, random) : null;
}

function findRound(difficulty: Difficulty, taken: ReadonlySet<string>, random: () => number, recent?: Recent): Round {
  const pool = PLACES.filter((place) => place.level <= LEVELS[difficulty] && !taken.has(place.id) && minutesAt(place) > 0 && minutesAt(place) < FULL_DAY);
  const order = pickFresh(pool, (place) => `find:${place.id}`, pool.length, random, recent);
  for (const place of order) {
    const options = findOptions(place, pool, difficulty, random);
    if (options) return { kind: "find", key: `find:${place.id}`, place, minutes: minutesAt(place), options };
  }
  throw new Error("No city left to look for");
}

const wreathRound = (place: Place, day: SolsticeDay = "june"): Round => ({ kind: "wreath", key: `${day}:${place.id}`, place, day, minutes: minutesAt(place, day) });

/** One place from every zone of the globe. */
function wreathRounds(difficulty: Difficulty, taken: ReadonlySet<string>, random: () => number, recent?: Recent): Round[] {
  const pool = PLACES.filter((place) => place.level <= LEVELS[difficulty] && !taken.has(place.id));
  const pick = (zone: Zone, wanted: (place: Place) => boolean = () => true) => pickFresh(pool.filter((place) => place.zone === zone && wanted(place)), (place) => `june:${place.id}`, 1, random, recent)[0];
  const places = ZONES.map((zone) => pick(zone));
  if (!places.some(isArab)) {
    // The two questions with buttons may have used up the few known ones in the tropics.
    const zone: Zone = random() < 0.25 && pool.some((place) => place.zone === "tropics" && isArab(place)) ? "tropics" : "warm";
    places[ZONES.indexOf(zone)] = pick(zone, isArab);
  }
  return places.map((place) => wreathRound(place));
}

/** Starts with a day like most people know it. The night that never ends and the day that never ends do not follow each other. */
function inOrder(wreaths: readonly Round[], random: () => number): Round[] {
  const middle = (round: Round) => round.kind === "wreath" && (round.place.zone === "temperate" || round.place.zone === "warm");
  for (;;) {
    const order = shuffle(wreaths, random), extremes = order.flatMap((round, index) => (isPolar(round) ? [index] : []));
    if (middle(order[0]) && extremes[0] >= 2 && extremes[1] - extremes[0] >= 2) return order;
  }
}

export function makeRounds(seed: string, difficulty: Difficulty, recent?: Recent): Round[] {
  const random = createSeededRandom(`midsummer-sun:${difficulty}:${seed}`);
  const duel = duelRound(difficulty, random, recent), taken = new Set(duel.kind === "duel" ? duel.places.map((place) => place.id) : []);
  const find = findRound(difficulty, taken, random, recent);
  if (find.kind === "find") for (const place of find.options) taken.add(place.id);
  const rounds = inOrder(wreathRounds(difficulty, taken, random, recent), random);
  // Two of the first rounds teach enough for a comparison, a few more for the search.
  rounds.splice(pickOne([2, 3], random), 0, duel);
  rounds.splice(pickOne([5, 6, 7], random), 0, find);
  if (difficulty !== "hard") return rounds;
  // In December everything is turned round. Best with a place the player has just learned, but not directly before.
  const back = rounds.slice(0, 7).filter((round) => round.kind === "wreath" && !isPolar(round) && ["north", "temperate", "south", "warm"].includes(round.place.zone));
  const city = pickOne(back, random);
  if (city.kind === "wreath") rounds.splice(pickOne([9, 10], random), 0, wreathRound(city.place, "december"));
  return rounds;
}
