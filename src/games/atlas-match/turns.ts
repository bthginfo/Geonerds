import type { Country } from "@/lib/types";
import { isAtlasMatch, type AtlasMatchBoard } from "./generator";

/** One board in play. Only cards that have been shown before can be forgotten. */
export interface BoardState {
  /** Up to two cards lying open; two stay only after a miss. */
  open: readonly string[];
  /** Countries whose pair has been found. */
  solved: readonly string[];
  /** Cards shown in an earlier turn. */
  seen: ReadonlySet<string>;
  /** Turns wasted although the player could have known better, by country. */
  slips: Readonly<Record<string, number>>;
  moves: number;
}

export const newBoardState = (): BoardState => ({ open: [], solved: [], seen: new Set(), slips: {}, moves: 0 });

export type Outcome =
  | { kind: "ignored" }
  | { kind: "closed" }
  | { kind: "opened" }
  | { kind: "match"; country: Country }
  /**
   * `slip` is the country that loses points because one of the cards was known:
   * the partner of the first one, or the second one itself. Exploring costs nothing.
   */
  | { kind: "miss"; slip?: Country; known?: "partner" | "second" };

/** Turns a missed pair back over. Both cards have been seen from now on. */
export function closeOpen(state: BoardState): BoardState {
  return state.open.length ? { ...state, open: [], seen: new Set([...state.seen, ...state.open]) } : state;
}

/** One look at everything: from now on the player could know every card. */
export function peek(board: AtlasMatchBoard, state: BoardState): BoardState {
  return { ...closeOpen(state), seen: new Set(board.cards.map((card) => card.id)) };
}

export function turnCard(board: AtlasMatchBoard, state: BoardState, id: string): [BoardState, Outcome] {
  const card = board.cards.find((entry) => entry.id === id);
  if (!card || state.solved.includes(card.country.cca3)) return [state, { kind: "ignored" }];
  if (state.open.length === 2) {
    const cleared = closeOpen(state);
    return state.open.includes(id) ? [cleared, { kind: "closed" }] : [{ ...cleared, open: [id] }, { kind: "opened" }];
  }
  if (!state.open.length) return [{ ...state, open: [id] }, { kind: "opened" }];
  const first = board.cards.find((entry) => entry.id === state.open[0])!;
  if (first.id === id) return [state, { kind: "ignored" }];
  const moves = state.moves + 1;
  if (isAtlasMatch(first, card)) return [{ ...state, moves, open: [], solved: [...state.solved, card.country.cca3] }, { kind: "match", country: card.country }];
  const partner = board.cards.find((entry) => entry.country.cca3 === first.country.cca3 && entry.id !== first.id)!;
  const known = state.seen.has(partner.id) ? "partner" as const : state.seen.has(id) ? "second" as const : undefined;
  const slip = known && first.country;
  return [
    { ...state, moves, open: [first.id, id], slips: slip ? { ...state.slips, [slip.cca3]: (state.slips[slip.cca3] ?? 0) + 1 } : state.slips },
    { kind: "miss", slip, known },
  ];
}

/**
 * Columns and card size that fill the room best. A card stays between a slim
 * playing card and a postcard, and a grid without holes is worth smaller cards.
 */
export function bestGrid(cards: number, width: number, height: number, gap: number): { columns: number; width: number; height: number } {
  let best = { columns: 2, width: 0, height: 0 }, most = -1;
  for (let columns = 1; columns <= cards; columns++) {
    const rows = Math.ceil(cards / columns);
    const roomX = (width - gap * (columns - 1)) / columns, roomY = (height - gap * (rows - 1)) / rows;
    const w = Math.floor(Math.min(roomX, roomY * 1.4, 230)), h = Math.floor(Math.min(roomY, w * 1.45, 250));
    if (w <= 0 || h <= 0) continue;
    const cover = w * h * (columns * rows === cards ? 1 : 0.6);
    if (cover > most) { most = cover; best = { columns, width: w, height: h }; }
  }
  return best;
}

/** Width of a word in the display face, in letters of ordinary width. */
const letters = (word: string) => [...word].reduce((sum, letter) => sum + (/[iljtfrI'’.-]/.test(letter) ? 0.62 : /[mwMW]/.test(letter) ? 1.5 : /\p{Lu}/u.test(letter) ? 1.15 : 1), 0);

/** Largest type size at which the words of a label fit on the card without breaking one. */
export function labelSize(text: string, width: number, height: number): number {
  const words = text.split(/\s+|(?<=-)/).map(letters);
  for (let size = 34; size > 11; size -= 0.5) {
    const perLine = width / (size * 0.495);
    if (words.some((word) => word > perLine)) continue;
    let lines = 1, used = 0;
    for (const word of words) {
      if (used && used + 0.6 + word > perLine) { lines++; used = word; } else used += word + (used ? 0.6 : 0);
    }
    if (lines * size * 1.08 <= height) return size;
  }
  return 11;
}
