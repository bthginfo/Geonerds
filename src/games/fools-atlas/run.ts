import type { Difficulty } from "@/lib/types";
import { createSeededRandom } from "@/lib/random";
import { PAGES, type AtlasPage } from "./pages";
import { PLACES } from "./places";
import { readPrank, type Kind, type Layer, type Prank } from "./pranks";

export const ROUNDS = 10;

/** One page of a run with its pranks: one, on the hardest maps sometimes two. */
export interface Round { page: AtlasPage; layer: Layer; pranks: readonly Prank[]; texts: readonly string[]; key: string }

type Level = "easy" | "medium" | "hard";
const LEVELS: Record<Difficulty, readonly Level[]> = {
  easy: ["easy", "easy", "easy", "easy", "easy", "easy", "easy", "easy", "easy", "easy"],
  medium: ["easy", "medium", "medium", "easy", "medium", "medium", "medium", "easy", "medium", "medium"],
  hard: ["medium", "hard", "hard", "hard", "medium", "hard", "hard", "hard", "medium", "hard"],
};
/** Pages with a second prank in a hard run. */
export const DOUBLES = 3;
/** Kinds of prank in every run, at least. */
export const VARIETY = 8;

/** How often a kind may come up in one run; the ones that change the shape of the land are the best. */
const SHARE: Record<Kind, number> = { names: 2, flipped: 1, size: 2, missing: 2, twin: 1, moved: 1, island: 1, capital: 2, flags: 2, seas: 1, line: 1, compass: 1, title: 1 };
/** Kinds a run may open with: everybody sees at once what this game is about. */
const OPENERS: readonly Kind[] = ["flipped", "missing", "size", "moved", "names"];

export const roundKey = (page: AtlasPage, texts: readonly string[]) => `${page.id}/${texts.join("+")}`;
export const kindOf = (text: string): Kind => {
  const key = text.split(":")[0];
  return key === "mirrored" || key === "turned" ? "flipped" : key === "capitals" || key === "strayed" || key === "city" ? "capital" : key === "shifted" || key === "renamed" || key === "swapped" ? "line" : key as Kind;
};
/** Countries, seas and lines a prank is about. */
const touches = (text: string) => { const [key, what] = text.split(":"); return key === "city" ? [readPrank(text, {})].map((prank) => (prank.kind === "capital" && prank.how === "city" ? prank.code : "")) : what.split(/[-*>@](?=[^@]*$)/); };
const SHAPED: readonly Kind[] = ["flipped", "size", "missing", "twin", "moved", "island"];

/** Two pranks go together on a page if they are of different sorts, at different places, and both can be drawn. */
export function goTogether(one: string, other: string): boolean {
  const kinds = [kindOf(one), kindOf(other)];
  if (kinds[0] === kinds[1] || kinds.every((kind) => SHAPED.includes(kind))) return false;
  if (kinds.includes("capital") && kinds.includes("flags")) return false;
  const first = touches(one);
  return !touches(other).some((name) => first.includes(name));
}

function layerFor(texts: readonly string[], level: Level, random: () => number): Layer {
  const kinds = texts.map(kindOf);
  if (kinds.includes("capital")) return "capitals";
  if (kinds.includes("flags")) return "flags";
  const dice = random();
  // A flag would lie right on the shape that has to be judged.
  if (kinds.includes("flipped") || kinds.includes("size")) return dice < 0.35 ? "plain" : "capitals";
  return level === "easy" ? (dice < 0.3 ? "plain" : dice < 0.65 ? "capitals" : "flags") : dice < 0.55 ? "capitals" : "flags";
}

/**
 * Ten different pages. No kind of prank comes twice in a row, none more often than its
 * share, and what the player has seen lately waits until everything else has had its turn.
 */
export function makeRun(seed: string, difficulty: Difficulty, seen: readonly string[] = []): Round[] {
  const random = createSeededRandom(`fools-atlas:${difficulty}:${seed}`), pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const age = new Map(seen.flatMap((key, index) => { const [id, texts] = key.split("/"); return (texts ?? "").split("+").map((text) => [`${id}/${text}`, index] as const); }));
  const left = new Set(Object.keys(PAGES)), used = new Map<Kind, number>(), rounds: Round[] = [];
  const places: number[] = Array.from({ length: ROUNDS - 2 }, (_, i) => i + 2), double = new Set<number>();
  while (difficulty === "hard" && double.size < DOUBLES) { const at = pick(places); if (!double.has(at - 1) && !double.has(at + 1)) double.add(at); }
  let last: readonly Kind[] = [];
  const free = (kind: Kind) => !last.includes(kind) && (used.get(kind) ?? 0) < SHARE[kind];
  const partners = (page: AtlasPage, text: string) => [...page.hard, ...page.medium].filter((other) => goTogether(text, other) && free(kindOf(other)));
  LEVELS[difficulty].forEach((level, i) => {
    const kinds = (Object.keys(SHARE) as Kind[]).filter((kind) => free(kind) && (i > 0 || OPENERS.includes(kind)));
    const options = [...left].flatMap((id) => PAGES[id][level].filter((text) => kinds.includes(kindOf(text)) && (!double.has(i) || partners(PAGES[id], text).length)).map((text) => ({ id, text, kind: kindOf(text), age: age.get(`${id}/${text}`) ?? -1 })));
    // Kinds first, so that a kind with many entries does not crowd out the others; then the page, then the prank.
    const fresh = options.some((option) => option.age < 0) ? options.filter((option) => option.age < 0) : options.filter((option) => option.age === Math.min(...options.map((one) => one.age)));
    const untried = kinds.filter((kind) => !used.has(kind) && fresh.some((option) => option.kind === kind)), known = kinds.filter((kind) => used.has(kind) && fresh.some((option) => option.kind === kind));
    const kind = pick(untried.length && (!known.length || used.size + ROUNDS - i <= VARIETY || random() < 0.75) ? untried : known), ofKind = fresh.filter((option) => option.kind === kind);
    const id = pick([...new Set(ofKind.map((option) => option.id))]), { text } = pick(ofKind.filter((option) => option.id === id)), page = PAGES[id];
    const texts = double.has(i) ? [text, pick(partners(page, text))] : [text];
    for (const one of texts) used.set(kindOf(one), (used.get(kindOf(one)) ?? 0) + 1);
    last = texts.map(kindOf);
    left.delete(id);
    rounds.push({ page, texts, pranks: texts.map((one) => readPrank(one, PLACES[id].spots)), layer: layerFor(texts, level, random), key: roundKey(page, texts) });
  });
  return rounds;
}
