import { createSeededRandom, seededShuffle } from "@/lib/random";

export const DOORS = 24;

/** The calendar people can open on a day: this year's in December, otherwise the one of last December. */
export const calendarYear = (now: Date) => (now.getMonth() === 11 ? now.getFullYear() : now.getFullYear() - 1);

/** One more door each day of December, and all of them once Christmas Eve has come. */
export const unlockedDoors = (now: Date) => (now.getMonth() === 11 ? Math.min(DOORS, now.getDate()) : DOORS);

/** The same puzzles for everybody, and new ones every year. */
export const calendarSeed = (year: number) => `advent-calendar:${year}`;

// ── What has been opened ──────────────────────────────────────────────

export interface Opened { good: boolean; points: number }
export type OpenedDoors = Readonly<Record<number, Opened>>;

const KEY = "geonerds-advent";

function readAll(): Record<string, Record<string, Opened>> {
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? "{}") as unknown;
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved as Record<string, Record<string, Opened>> : {};
  } catch { return {}; }
}

export function readOpened(year: number): OpenedDoors {
  const doors: Record<number, Opened> = {};
  for (const [door, opened] of Object.entries(readAll()[year] ?? {})) {
    const number = Number(door);
    if (Number.isInteger(number) && number >= 1 && number <= DOORS && opened && typeof opened.points === "number") doors[number] = { good: Boolean(opened.good), points: opened.points };
  }
  return doors;
}

/** The first opening counts. Calendars older than last year's are thrown away. */
export function saveOpened(year: number, door: number, opened: Opened) {
  const all = readAll(), mine = all[year] ?? {};
  if (mine[door]) return;
  try { localStorage.setItem(KEY, JSON.stringify({ ...(all[year - 1] ? { [year - 1]: all[year - 1] } : {}), [year]: { ...mine, [door]: opened } })); } catch { /* Playing matters more than remembering. */ }
}

// ── Where the numbers are ─────────────────────────────────────────────

/** Two tall houses side by side on a phone, four lower ones on a wide screen. */
export type Street = "tall" | "wide";
export const STREETS: Record<Street, { houses: number; floors: number }> = { tall: { houses: 2, floors: 5 }, wide: { houses: 4, floors: 2 } };

export interface Slot { door: number; house: number; place: "gable" | "floor" | "gate"; /** Floors from the top. */ floor: number; /** 0 left, 1 right. */ side: number }

/** Every house has a window in the gable, two on each floor and a gate. The numbers are scattered; the great days have the gates. */
export function streetSlots(street: Street, seed: string): Slot[] {
  const { houses, floors } = STREETS[street];
  const gates = street === "tall" ? [6, 24] : [6, 12, 24, 18];
  const others = seededShuffle(Array.from({ length: DOORS }, (_, i) => i + 1).filter((door) => !gates.includes(door)), `${seed}:street:${street}`);
  let next = 0;
  return Array.from({ length: houses }, (_, house) => [
    { door: others[next++], house, place: "gable" as const, floor: -1, side: 0 },
    ...Array.from({ length: floors * 2 }, (_, i) => ({ door: others[next++], house, place: "floor" as const, floor: Math.floor(i / 2), side: i % 2 })),
    { door: gates[house], house, place: "gate" as const, floor: floors, side: 0 },
  ]).flat();
}

/** The doors of a duel: six of the 24, without the last one. */
export const duelDoors = (seed: string): number[] => seededShuffle(Array.from({ length: DOORS - 1 }, (_, i) => i + 1), `${seed}:duel`).slice(0, 6).sort((a, b) => a - b);

export const dice = (seed: string) => createSeededRandom(seed);
