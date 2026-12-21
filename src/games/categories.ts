import { Flag, Shapes, Network, Globe2, Puzzle, Sparkles, type LucideIcon } from "lucide-react";
import type { GameId, Locale } from "@/lib/types";
import { GAMES, type GameConfig } from "./registry";
import { isFeaturedGame } from "./featured";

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
    name: { de: "Flaggen & Farben", en: "Flags & colors" },
    description: { de: "Erkenne die Welt an ihren Farben, Mustern und Symbolen.", en: "Read the world through its colors, patterns and symbols." },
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
    games: ["map-click", "five-pins", "sky-courier", "city-finder", "size-up", "outline", "country-radar", "pin", "jigsaw", "draw", "atlas-blast", "waters", "adastra"],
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

/** Every game keeps a permanent category; a live feature temporarily takes its place. */
export function getGameCategories(now: number | null, registry: readonly Pick<GameConfig, "id" | "featuredSince">[] = GAMES): GameCategory[] {
  const catalogued = new Set(GAME_CATEGORIES.flatMap((group) => group.games));
  const featured = [...new Set(registry.filter((game) => catalogued.has(game.id) && isFeaturedGame(game, now)).map((game) => game.id))];
  const featuredIds = new Set(featured);
  const regular = GAME_CATEGORIES.map((group) => ({ ...group, games: group.games.filter((id) => !featuredIds.has(id)) })).filter((group) => group.games.length > 0);
  return featured.length ? [{
    id: "new",
    name: { de: "Neue Spiele", en: "New games" },
    description: { de: "Frische Perspektiven, inspiriert von unserer Community.", en: "Fresh perspectives, inspired by our community." },
    icon: Sparkles,
    games: featured,
  }, ...regular] : regular;
}
