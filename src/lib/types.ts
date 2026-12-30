export type Locale = "en" | "de";

export interface Country {
  cca2: string;
  cca3: string;
  ccn3: string | null;
  flag: string; // flag-icons 2-letter code (lowercase)
  name: { en: string; de: string };
  official: { en: string; de: string };
  capital: string | null;
  region: string;
  subregion: string;
  latlng: [number, number] | null;
  area: number;
  population: number;
  gdp: number | null;
  landlocked: boolean;
  borders: string[];
  languages: string[];
  currencies: string[];
  independent: boolean;
  unMember: boolean;
  difficulty: 1 | 2 | 3 | 4;
}

export type GameId =
  | "daily"
  | "weekly"
  | "flags"
  | "capitals"
  | "outline"
  | "trivia"
  | "higher-lower"
  | "map-click"
  | "draw"
  | "border-chain"
  | "grid"
  | "minesweeper"
  | "ranking"
  | "languages"
  | "pin"
  | "route"
  | "waters"
  | "neighbors"
  | "trace"
  | "origin"
  | "nameall"
  | "mountains"
  | "colorflag"
  | "millionaire"
  | "expedition"
  | "jigsaw"
  | "connections"
  | "flag-pie"
  | "city-compass"
  | "flag-mosaic"
  | "country-radar"
  | "adastra"
  | "atlas-match"
  | "geo-balance"
  | "atlas-relay"
  | "world-circuit"
  | "latitude-lab"
  | "coastline-case"
  | "climate-passport"
  | "geo-groups"
  | "letter-atlas"
  | "place-trails"
  | "geo-brackets"
  | "atlas-blast"
  | "rare-finds"
  | "city-finder"
  | "flag-scratch"
  | "five-pins"
  | "sky-courier"
  | "size-up"
  | "country-golf"
  | "balloon-voyage"
  | "world-empire"
  | "speed-duel"
  | "sleigh-drop"
  | "advent-doors"
  | "midnight-chase"
  | "flag-fireworks"
  | "chick-parade"
  | "sunset-lanterns"
  | "journey-home"
  | "halfway-hearts"
  | "powder-planet"
  | "fools-atlas"
  | "midsummer-sun"
  | "sea-of-lights"
  | "ghost-countries"
  | "advent-calendar";

export type Difficulty = "easy" | "medium" | "hard";

export type AnswerMode = "choice" | "type";

export interface RunResult {
  gameId: GameId;
  difficulty: Difficulty;
  mode?: AnswerMode | string;
  score: number;
  correct: number;
  total: number;
  bestStreak: number;
  durationMs: number;
  createdAt: number;
}
