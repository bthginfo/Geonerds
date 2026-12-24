import { getCountryByCca3 } from "@/data/countries";
import { specialBorder } from "@/games/border-chain/chain";
import type { Country, Difficulty } from "@/lib/types";

export type GridConstraintKind =
  | "region" | "subregion" | "border" | "coast" | "hemisphere"
  | "population" | "area" | "borders" | "language" | "currency";

export interface GridConstraint {
  id: string;
  kind: GridConstraintKind;
  value: string;
}

export interface GridCell {
  row: number;
  column: number;
  candidates: string[];
}

export interface GridPuzzle {
  seed: number;
  difficulty: Difficulty;
  rows: GridConstraint[];
  columns: GridConstraint[];
  cells: GridCell[];
  witness: string[];
  fallback: boolean;
}

const MIN_CANDIDATES: Record<Difficulty, number> = { easy: 4, medium: 2, hard: 1 };
/** Cells where one of the two clues says nothing new ("borders Lithuania" and "Northern Hemisphere"). */
const MAX_IDLE: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 1 };
const MAX_OF_A_KIND = 2;
const RETRIES = 400;

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Countries on two continents, or counted among both: an entry must not cost a life because of the atlas used. */
const ALSO_REGION: Record<string, string> = { TUR: "Europe", RUS: "Asia", KAZ: "Europe", GEO: "Europe", AZE: "Europe", ARM: "Europe", CYP: "Asia", EGY: "Asia" };
/** The equator runs through these. */
const ON_EQUATOR = new Set(["ECU", "COL", "BRA", "STP", "GAB", "COG", "COD", "UGA", "KEN", "SOM", "MDV", "IDN", "KIR"]);
/** Figures differ between sources and years; this close to a limit both sides count. */
const MARGIN = 0.015;

function inBand(value: number, band: string, low: number, high: number): boolean {
  const over = (limit: number) => value >= limit * (1 - MARGIN), under = (limit: number) => value < limit * (1 + MARGIN);
  return band === "small" ? under(low) : band === "large" ? over(high) : over(low) && under(high);
}
const countBand = (count: number) => (count <= 2 ? "few" : count >= 5 ? "many" : "medium");

export function matchesGridConstraint(country: Country, constraint: GridConstraint): boolean {
  const { value } = constraint;
  switch (constraint.kind) {
    case "region": return country.region === value || ALSO_REGION[country.cca3] === value;
    case "subregion": return country.subregion === value;
    // Brazil does border France, by way of French Guiana.
    case "border": return country.borders.includes(value) || !!specialBorder(country.cca3, value);
    case "coast": return value === "landlocked" ? country.landlocked : !country.landlocked;
    case "hemisphere": return !!country.latlng && (ON_EQUATOR.has(country.cca3) || (value === "north" ? country.latlng[0] >= 0 : country.latlng[0] < 0));
    case "population": return inBand(country.population, value, 10_000_000, 50_000_000);
    case "area": return inBand(country.area, value, 100_000, 500_000);
    // Kosovo and Western Sahara are borders for some and not for others.
    case "borders": return countBand(country.borders.length) === value || countBand(country.borders.filter((code) => getCountryByCca3(code)).length) === value;
    case "language": return country.languages.includes(value);
    // Zimbabwe lists nine currencies.
    case "currency": return country.currencies.length < 4 && country.currencies.includes(value);
  }
}

export function countryFitsCell(country: Country, puzzle: Pick<GridPuzzle, "rows" | "columns">, row: number, column: number): boolean {
  return matchesGridConstraint(country, puzzle.rows[row]) && matchesGridConstraint(country, puzzle.columns[column]);
}

function constraintsFor(countries: Country[], difficulty: Difficulty): GridConstraint[] {
  const base: GridConstraint[] = [
    ...["Africa", "Americas", "Asia", "Europe", "Oceania"].map((value) => ({ id: `region:${value}`, kind: "region" as const, value })),
    { id: "coast:coastal", kind: "coast", value: "coastal" },
    { id: "coast:landlocked", kind: "coast", value: "landlocked" },
    { id: "hemisphere:north", kind: "hemisphere", value: "north" },
    { id: "hemisphere:south", kind: "hemisphere", value: "south" },
    ...["small", "medium", "large"].map((value) => ({ id: `population:${value}`, kind: "population" as const, value })),
    ...["small", "medium", "large"].map((value) => ({ id: `area:${value}`, kind: "area" as const, value })),
    ...["few", "medium", "many"].map((value) => ({ id: `borders:${value}`, kind: "borders" as const, value })),
  ];
  if (difficulty !== "easy") {
    for (const value of ["English", "French", "Spanish", "Arabic", "Portuguese"]) base.push({ id: `language:${value}`, kind: "language", value });
    for (const value of ["Euro", "United States dollar", "West African CFA franc", "Central African CFA franc"]) base.push({ id: `currency:${value}`, kind: "currency", value });
  }
  if (difficulty === "hard") {
    const subregions = ["Western Europe", "Eastern Europe", "Western Asia", "Southern Asia", "South America", "Northern Africa", "Western Africa", "Eastern Africa"]
      .filter((value) => countries.some((country) => country.subregion === value));
    for (const value of subregions) base.push({ id: `subregion:${value}`, kind: "subregion", value });
    for (const country of countries.filter((c) => c.borders.length >= 4)) base.push({ id: `border:${country.cca3}`, kind: "border", value: country.cca3 });
  }
  return base;
}

function perfectMatching(candidateCodes: string[][], random: (() => number) | null): string[] | null {
  const order = candidateCodes.map((_, index) => index).sort((a, b) => candidateCodes[a].length - candidateCodes[b].length);
  const answer = Array<string>(candidateCodes.length);
  const owner = new Map<string, number>();
  const options = random ? candidateCodes.map((codes) => shuffle(codes, random)) : candidateCodes;
  function augment(cell: number, seen: Set<string>): boolean {
    for (const code of options[cell]) {
      if (seen.has(code)) continue;
      seen.add(code);
      const previous = owner.get(code);
      if (previous === undefined || augment(previous, seen)) {
        owner.set(code, cell);
        answer[cell] = code;
        return true;
      }
    }
    return false;
  }
  for (const cell of order) if (!augment(cell, new Set())) return null;
  return answer;
}

/** Two clues that cannot share a cell: nobody lives in a country with both 10 to 50 million and more than 50 million people. */
function clash(a: GridConstraint, b: GridConstraint): boolean {
  if (a.kind === b.kind) return a.kind !== "language" && a.kind !== "border";
  return (a.kind === "region" && b.kind === "subregion") || (a.kind === "subregion" && b.kind === "region");
}

const kindsAreMixed = (clues: readonly GridConstraint[]) => clues.every((clue) => clues.filter((other) => other.kind === clue.kind).length <= MAX_OF_A_KIND);

function tryBoard(countries: Country[], difficulty: Difficulty, rows: GridConstraint[], columns: GridConstraint[], random: () => number, seed: number, fallback: boolean): GridPuzzle | null {
  const floor = MIN_CANDIDATES[difficulty];
  const cells: GridCell[] = [];
  for (let row = 0; row < 3; row++) for (let column = 0; column < 3; column++) {
    const fitting = countries.filter((country) => matchesGridConstraint(country, rows[row]) && matchesGridConstraint(country, columns[column]));
    if (fitting.length < floor) return null;
    // On easy nobody should need Nauru or Comoros to go on.
    if (difficulty === "easy" && !fallback && (!fitting.some((country) => country.difficulty === 1) || fitting.filter((country) => country.difficulty <= 2).length < 3)) return null;
    cells.push({ row, column, candidates: fitting.map((country) => country.cca3) });
  }
  const witness = perfectMatching(cells.map((cell) => cell.candidates), random);
  return witness ? { seed, difficulty, rows, columns, cells, witness, fallback } : null;
}

const FALLBACKS: Record<Difficulty, { rows: [GridConstraint, GridConstraint, GridConstraint]; columns: [GridConstraint, GridConstraint, GridConstraint] }> = {
  easy: {
    rows: ["Africa", "Asia", "Europe"].map((value) => ({ id: `region:${value}`, kind: "region", value })) as [GridConstraint, GridConstraint, GridConstraint],
    columns: ["small", "medium", "large"].map((value) => ({ id: `population:${value}`, kind: "population", value })) as [GridConstraint, GridConstraint, GridConstraint],
  },
  medium: {
    rows: ["Africa", "Americas", "Europe"].map((value) => ({ id: `region:${value}`, kind: "region", value })) as [GridConstraint, GridConstraint, GridConstraint],
    columns: ["small", "medium", "large"].map((value) => ({ id: `area:${value}`, kind: "area", value })) as [GridConstraint, GridConstraint, GridConstraint],
  },
  hard: {
    rows: ["Africa", "Americas", "Asia"].map((value) => ({ id: `region:${value}`, kind: "region", value })) as [GridConstraint, GridConstraint, GridConstraint],
    columns: ["small", "medium", "large"].map((value) => ({ id: `area:${value}`, kind: "area", value })) as [GridConstraint, GridConstraint, GridConstraint],
  },
};

export function generateGrid(countries: Country[], difficulty: Difficulty, seed: number): GridPuzzle {
  const clean = countries.filter((country) => country.independent && country.cca3 && country.latlng);
  const random = seededRandom(seed);
  const pool = constraintsFor(clean, difficulty);
  const memberships = new Map(pool.map((constraint) => [constraint.id,
    new Set(clean.filter((country) => matchesGridConstraint(country, constraint)).map((country) => country.cca3)),
  ]));
  const floor = MIN_CANDIDATES[difficulty];
  // Construct compatible columns instead of gambling on six unrelated clues.
  // Sparse hard-mode border clues used to force almost every seed into the
  // same fallback. Each row must have enough distinct countries for 3 cells.
  const rowPool = pool.filter((constraint) => memberships.get(constraint.id)!.size >= floor * 3);
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    const rows = shuffle(rowPool, random).slice(0, 3);
    if (rows.length !== 3 || !kindsAreMixed(rows)) continue;
    const rowIds = new Set(rows.map((constraint) => constraint.id));
    const idle = new Map<string, number>();
    const compatible = shuffle(pool.filter((column) => !rowIds.has(column.id) && rows.every((row) => {
      if (clash(row, column)) return false;
      const rowCodes = memberships.get(row.id)!, columnCodes = memberships.get(column.id)!;
      let overlap = 0;
      for (const code of rowCodes) if (columnCodes.has(code)) overlap++;
      if (overlap === rowCodes.size || overlap === columnCodes.size) idle.set(column.id, (idle.get(column.id) ?? 0) + 1);
      return overlap >= floor && (idle.get(column.id) ?? 0) <= MAX_IDLE[difficulty];
    })), random);
    if (compatible.length < 3) continue;
    // A few different column triples handle overlap without unbounded search.
    for (let start = 0; start < Math.min(compatible.length - 2, 6); start++) {
      const columns = compatible.slice(start, start + 3);
      if (!kindsAreMixed([...rows, ...columns]) || columns.reduce((sum, column) => sum + (idle.get(column.id) ?? 0), 0) > MAX_IDLE[difficulty]) continue;
      const puzzle = tryBoard(clean, difficulty, rows, columns, random, seed >>> 0, false);
      if (puzzle) return puzzle;
    }
  }
  const puzzle = generateFallbackGrid(clean, difficulty, seed, random);
  if (!puzzle) throw new Error(`Geo Grid fallback is invalid for ${difficulty}`);
  return puzzle;
}

export function generateFallbackGrid(countries: Country[], difficulty: Difficulty, seed: number, random = seededRandom(seed)): GridPuzzle | null {
  const clean = countries.filter((country) => country.independent && country.cca3 && country.latlng);
  const fallback = FALLBACKS[difficulty];
  return tryBoard(clean, difficulty, fallback.rows, fallback.columns, random, seed >>> 0, true);
}

export function validateGridEntry(puzzle: GridPuzzle, countries: Country[], row: number, column: number, cca3: string, used: ReadonlySet<string>, filledCells: ReadonlySet<number> = new Set()): "valid" | "duplicate" | "mismatch" | "deadEnd" {
  if (used.has(cca3)) return "duplicate";
  const country = countries.find((item) => item.cca3 === cca3);
  if (!country || !countryFitsCell(country, puzzle, row, column)) return "mismatch";
  const occupied = new Set([...used, cca3]);
  const chosenIndex = row * 3 + column;
  const remaining = puzzle.cells.filter((_, index) => index !== chosenIndex && !filledCells.has(index))
    .map((cell) => cell.candidates.filter((code) => !occupied.has(code)));
  if (remaining.some((options) => options.length === 0) || !perfectMatching(remaining, seededRandom(puzzle.seed ^ chosenIndex))) return "deadEnd";
  return "valid";
}

/** One possible country for every open cell, the best-known ones first. Shown when the lives are gone. */
export function exampleSolution(puzzle: GridPuzzle, countries: Country[], answers: Readonly<Record<number, string>>): Record<number, string> {
  const used = new Set(Object.values(answers)), open = puzzle.cells.flatMap((_, index) => (answers[index] ? [] : [index]));
  const known = new Map(countries.map((country) => [country.cca3, country.difficulty * 1e4 - Math.sqrt(country.population)]));
  const options = open.map((index) => puzzle.cells[index].candidates.filter((code) => !used.has(code)).sort((a, b) => (known.get(a) ?? 0) - (known.get(b) ?? 0)));
  const match = perfectMatching(options, null);
  return Object.fromEntries(open.flatMap((index, i) => (match?.[i] ? [[index, match[i]]] : [])));
}
