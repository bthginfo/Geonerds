import { CalendarDays, Egg, Fish, Flag, Ghost, Globe2, Heart, Lightbulb, MoonStar, Network, Palette, PartyPopper, Puzzle, Shapes, Snowflake, Sparkles, Sun, TrainFront, type LucideIcon } from "lucide-react";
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

/** One shelf per festival. Until when it stays comes from the calendar (src/components/season/festival-words.ts). */
export const SEASON_CATEGORIES: Record<Season, GameCategory> = {
  holiday: {
    id: "season", name: { de: "Feiertagsspiele", en: "Holiday games" }, icon: Snowflake, games: ["sleigh-drop", "advent-doors"],
    description: { de: "Geschenke, Türchen und Bräuche aus aller Welt.", en: "Presents, doors and customs from around the world." },
  },
  newyear: {
    id: "season", name: { de: "Silvesterspiele", en: "New Year games" }, icon: PartyPopper, games: ["midnight-chase", "flag-fireworks"],
    description: { de: "Mitternacht, Zeitzonen und Feuerwerk.", en: "Midnight, time zones and fireworks." },
  },
  lunar: {
    id: "season", name: { de: "Mondneujahr", en: "Lunar New Year" }, icon: TrainFront, games: ["journey-home"],
    description: { de: "Zum größten Reisefest der Welt mit dem Zug quer durch China.", en: "Across China by train for the greatest homecoming in the world." },
  },
  ramadan: {
    id: "season", name: { de: "Ramadan", en: "Ramadan" }, icon: MoonStar, games: ["sunset-lanterns"],
    description: { de: "Der Sonnenuntergang wandert um die Erde, und überall gehen die Laternen an.", en: "Sunset travels around the Earth, and the lanterns come on everywhere." },
  },
  valentine: {
    id: "season", name: { de: "Valentinstag", en: "Valentine’s Day" }, icon: Heart, games: ["halfway-hearts"],
    description: { de: "Zwei Städte, ein Treffpunkt genau in der Mitte.", en: "Two cities, one meeting point exactly in the middle." },
  },
  holi: {
    id: "season", name: { de: "Holi", en: "Holi" }, icon: Palette, games: ["powder-planet"],
    description: { de: "Farbpulver für die ganze Weltkugel.", en: "Coloured powder for the whole globe." },
  },
  easter: {
    id: "season", name: { de: "Osterspiel", en: "Easter game" }, icon: Egg, games: ["chick-parade"],
    description: { de: "Elf Länder, elf Küken und ein goldenes Ei auf der Osterinsel.", en: "Eleven countries, eleven chicks and a golden egg on Easter Island." },
  },
  april: {
    id: "season", name: { de: "Zum 1. April", en: "April Fools’ Day" }, icon: Fish, games: ["fools-atlas"],
    description: { de: "Diesen Karten solltest du nicht trauen.", en: "Don’t trust these maps." },
  },
  midsummer: {
    id: "season", name: { de: "Mittsommer", en: "Midsummer" }, icon: Sun, games: ["midsummer-sun"],
    description: { de: "Der längste Tag des Jahres, oder der kürzeste: Es kommt darauf an, wo du bist.", en: "The longest day of the year, or the shortest: it depends on where you are." },
  },
  diwali: {
    id: "season", name: { de: "Diwali", en: "Diwali" }, icon: Lightbulb, games: ["sea-of-lights"],
    description: { de: "Ein Lichterrätsel an echten Grenzen.", en: "A puzzle of lights along real borders." },
  },
  halloween: {
    id: "season", name: { de: "Halloween", en: "Halloween" }, icon: Ghost, games: ["ghost-countries"],
    description: { de: "Verschwundene Länder spuken über die Karte.", en: "Vanished countries haunt the map." },
  },
  advent: {
    id: "season", name: { de: "Advent", en: "Advent" }, icon: CalendarDays, games: ["advent-calendar"],
    description: { de: "24 Türchen, jeden Tag eins, und für alle dieselben.", en: "24 doors, one a day, and the same for everyone." },
  },
};

/** The shelf of the festivals that are on; several share one. */
export function festiveCategory(seasons: readonly Season[]): GameCategory | null {
  if (seasons.length < 2) return seasons.length ? SEASON_CATEGORIES[seasons[0]] : null;
  const all = seasons.map((season) => SEASON_CATEGORIES[season]);
  const list = (locale: Locale) => new Intl.ListFormat(locale === "de" ? "de-DE" : "en-GB").format(all.map((group) => group.name[locale]));
  return { id: "season", name: { de: "Festspiele", en: "Festive games" }, description: { de: `${list("de")}.`, en: `${list("en")}.` }, icon: all[0].icon, games: all.flatMap((group) => group.games) };
}

/** Festive games are listed only while their festival is on. */
export const isListed = (game: Pick<GameConfig, "season">, seasons: readonly Season[]) => !game.season || seasons.includes(game.season);

/** The theme a game belongs to, seasonal or not. */
export function categoryOf(id: string): GameCategory | undefined {
  return [...GAME_CATEGORIES, ...Object.values(SEASON_CATEGORIES)].find((group) => group.games.some((entry) => entry === id));
}

/** Every game keeps a permanent category; a live feature temporarily takes its place. */
export function getGameCategories(now: number | null, registry: readonly Pick<GameConfig, "id" | "featuredSince">[] = GAMES, seasons: readonly Season[] = []): GameCategory[] {
  const catalogued = new Set(GAME_CATEGORIES.flatMap((group) => group.games));
  // The latest day first; games of one day stay in the order of the registry.
  const day = (game: Pick<GameConfig, "featuredSince">) => (game.featuredSince ?? "").slice(0, 10);
  const live = registry.filter((game) => catalogued.has(game.id) && isFeaturedGame(game, now)).sort((a, b) => day(b).localeCompare(day(a)));
  const featured = [...new Set(live.map((game) => game.id))];
  const featuredIds = new Set(featured);
  const regular = GAME_CATEGORIES.map((group) => ({ ...group, games: group.games.filter((id) => !featuredIds.has(id)) })).filter((group) => group.games.length > 0);
  const festive = festiveCategory(seasons), themed = festive ? [festive] : [];
  return featured.length ? [...themed, {
    id: "new",
    name: { de: "Neue Spiele", en: "New games" },
    description: { de: "Frische Perspektiven, inspiriert von unserer Community.", en: "Fresh perspectives, inspired by our community." },
    icon: Sparkles,
    games: featured,
  }, ...regular] : [...themed, ...regular];
}
