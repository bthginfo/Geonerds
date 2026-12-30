import { Flag, Shapes, Network, Globe2, Egg, PartyPopper, Puzzle, Snowflake, Sparkles, type LucideIcon } from "lucide-react";
import type { GameId, Locale } from "@/lib/types";
import { GAMES, type GameConfig } from "./registry";
import { isFeaturedGame } from "./featured";
import type { Season } from "@/lib/season";

export interface GameCategory {
  id: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  icon: LucideIcon;
  games: GameId[];
}

/** Editorial ordering is deliberately independent of registry insertion order. */
export const GAME_CATEGORIES: GameCategory[] = [
  {
    id: "flags",
    name: { de: "Flaggen & Farben", en: "Flags & colours" },
    description: { de: "Erkenne die Welt an ihren Farben, Mustern und Symbolen.", en: "Read the world through its colours, patterns and symbols." },
    icon: Flag,
    games: ["flags", "flag-scratch", "colorflag", "flag-pie", "flag-mosaic", "atlas-match"],
  },
  {
    id: "puzzles",
    name: { de: "Rätsel & Wortspiele", en: "Puzzles & words" },
    description: { de: "Jeden Tag ein neues Brett: gruppieren, buchstabieren, entschlüsseln.", en: "A fresh board every day: group, spell and decode the world." },
    icon: Puzzle,
    games: ["geo-groups", "letter-atlas", "place-trails", "geo-brackets", "rare-finds"],
  },
  {
    id: "maps",
    name: { de: "Karten & Formen", en: "Maps & shapes" },
    description: { de: "Vom Umriss zum Ort: Schärfe deinen Blick für Geografie.", en: "From silhouette to location: sharpen your geographic eye." },
    icon: Shapes,
    games: ["map-click", "country-golf", "balloon-voyage", "five-pins", "sky-courier", "city-finder", "size-up", "outline", "country-radar", "pin", "jigsaw", "draw", "atlas-blast", "waters", "adastra"],
  },
  {
    id: "logic",
    name: { de: "Logik & Verbindungen", en: "Logic & connections" },
    description: { de: "Kombiniere Hinweise, finde Zusammenhänge und denke um die Ecke.", en: "Connect the clues, uncover relationships and think a step ahead." },
    icon: Network,
    games: ["grid", "minesweeper", "border-chain", "connections", "neighbors", "route", "world-empire"],
  },
  {
    id: "knowledge",
    name: { de: "Weltwissen", en: "World knowledge" },
    description: { de: "Städte, Zahlen und Kultur: Wie gut kennst du unseren Planeten?", en: "Cities, numbers and culture: how well do you know our planet?" },
    icon: Globe2,
    games: ["capitals", "speed-duel", "higher-lower", "ranking", "origin", "nameall", "millionaire"],
  },
];

/** Each seasonal shelf also says until when it stays. */
export const SEASON_CATEGORIES: Record<Season, GameCategory & { until: Record<Locale, string> }> = {
  holiday: {
    id: "season",
    name: { de: "Feiertagsspiele", en: "Holiday games" },
    description: { de: "Geschenke, Türchen und Bräuche aus aller Welt. Nur bis zum 30. Dezember.", en: "Presents, doors and customs from around the world. Only until 30 December." },
    icon: Snowflake,
    games: ["sleigh-drop", "advent-doors"],
    until: { de: "Bis 30. Dezember", en: "Until 30 December" },
  },
  newyear: {
    id: "season",
    name: { de: "Silvesterspiele", en: "New Year games" },
    description: { de: "Mitternacht, Zeitzonen und Feuerwerk. Nur bis zum 2. Januar.", en: "Midnight, time zones and fireworks. Only until 2 January." },
    icon: PartyPopper,
    games: ["midnight-chase", "flag-fireworks"],
    until: { de: "Bis 2. Januar", en: "Until 2 January" },
  },
  easter: {
    id: "season",
    name: { de: "Osterspiel", en: "Easter game" },
    description: { de: "Elf Länder, elf Küken und ein goldenes Ei auf der Osterinsel. Nur bis Ostermontag.", en: "Eleven countries, eleven chicks and a golden egg on Easter Island. Only until Easter Monday." },
    icon: Egg,
    games: ["chick-parade"],
    until: { de: "Bis Ostermontag", en: "Until Easter Monday" },
  },
};

/** The theme a game belongs to, seasonal or not. */
export function categoryOf(id: string): GameCategory | undefined {
  return [...GAME_CATEGORIES, ...Object.values(SEASON_CATEGORIES)].find((group) => group.games.some((entry) => entry === id));
}

/** Every game keeps a permanent category; a live feature temporarily takes its place. */
export function getGameCategories(now: number | null, registry: readonly Pick<GameConfig, "id" | "featuredSince">[] = GAMES, season: Season | null = null): GameCategory[] {
  const catalogued = new Set(GAME_CATEGORIES.flatMap((group) => group.games));
  // The latest day first; games of one day stay in the order of the registry.
  const day = (game: Pick<GameConfig, "featuredSince">) => (game.featuredSince ?? "").slice(0, 10);
  const live = registry.filter((game) => catalogued.has(game.id) && isFeaturedGame(game, now)).sort((a, b) => day(b).localeCompare(day(a)));
  const featured = [...new Set(live.map((game) => game.id))];
  const featuredIds = new Set(featured);
  const regular = GAME_CATEGORIES.map((group) => ({ ...group, games: group.games.filter((id) => !featuredIds.has(id)) })).filter((group) => group.games.length > 0);
  const themed = season ? [SEASON_CATEGORIES[season]] : [];
  return featured.length ? [...themed, {
    id: "new",
    name: { de: "Neue Spiele", en: "New games" },
    description: { de: "Frische Perspektiven, inspiriert von unserer Community.", en: "Fresh perspectives, inspired by our community." },
    icon: Sparkles,
    games: featured,
  }, ...regular] : [...themed, ...regular];
}
