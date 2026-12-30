/** What has happened on the page that is open. */
export interface PageState {
  /** Wrong taps so far. */
  wrong: number;
  /** Things that were tapped and found to be as they should. */
  checked: readonly string[];
  /** For every prank found: its number and how many wrong taps came before. */
  caught: readonly { prank: number; wrong: number }[];
  /** Pranks that have sprung back. */
  solved: readonly number[];
  /** The prank springing back now, and those that follow. */
  busy: number | null;
  queue: readonly number[];
  /** The solution was shown because the tries were used up or the player asked for it. */
  given: boolean;
  /** The thing tapped last if it was right, and whether it had been ticked before. */
  last: { id: string; again: boolean } | null;
}

export type PageAction = { type: "hit"; prank: number } | { type: "miss"; id: string; tries: number; pranks: number } | { type: "give"; pranks: number } | { type: "sprung" } | { type: "turn" };

export const FRESH: PageState = { wrong: 0, checked: [], caught: [], solved: [], busy: null, queue: [], given: false, last: null };

const open = (state: PageState, pranks: number) => Array.from({ length: pranks }, (_, i) => i).filter((i) => !state.solved.includes(i));
const reveal = (state: PageState, pranks: number): PageState => { const [busy, ...queue] = open(state, pranks); return { ...state, busy: busy ?? null, queue, given: true }; };

export function turnPage(state: PageState, action: PageAction): PageState {
  if (action.type === "turn") return FRESH;
  if (action.type === "sprung") {
    if (state.busy === null) return state;
    const [next, ...queue] = state.queue;
    return { ...state, solved: [...state.solved, state.busy], busy: next ?? null, queue };
  }
  // While something springs back, and once the page is settled, taps do nothing.
  if (state.busy !== null || state.given) return state;
  if (action.type === "give") return reveal(state, action.pranks);
  if (action.type === "hit") return state.solved.includes(action.prank) ? state : { ...state, busy: action.prank, caught: [...state.caught, { prank: action.prank, wrong: state.wrong }], last: null };
  if (state.caught.length >= action.pranks) return state;
  if (state.checked.includes(action.id)) return { ...state, last: { id: action.id, again: true } };
  const next: PageState = { ...state, wrong: state.wrong + 1, checked: [...state.checked, action.id], last: { id: action.id, again: false } };
  return next.wrong >= action.tries ? reveal(next, action.pranks) : next;
}

/** All pranks are back in place and nothing moves any more. */
export const settled = (state: PageState, pranks: number) => state.solved.length >= pranks && state.busy === null;
