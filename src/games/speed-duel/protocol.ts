import type { DuelAnswer, DuelKind, DuelPrompt, Winner } from "./engine";

/** Bump when old pages can no longer follow a live match; the server turns them away and they play GeoBot. */
export const PROTOCOL = 2;

/** One question of a live match. `answer` follows only once this player has answered or time is up. */
export interface AskedQuestion { kind: DuelKind; options: string[]; answer?: string }

/** Wire format of /api/speed-duel, shared by the route and the browser. */
export interface DuelPlayer { name: string; guest: boolean }

export interface DuelView {
  id: string;
  status: "waiting" | "active" | "done";
  /** Counts up with every rematch in the same match. */
  game: number;
  code?: string;
  me: DuelPlayer;
  rival: DuelPlayer | null;
  /** Questions 0 to q. The seed stays on the server: it would give all answers away. */
  asked?: AskedQuestion[];
  /** Picture or text of question q, left out if the browser says it already has it. */
  prompt?: DuelPrompt;
  q?: number;
  /** Server time at which question q opens. */
  qAt?: number;
  mine?: DuelAnswer[];
  /** The rival's answers; the current question stays hidden until the viewer has answered it. */
  theirs?: DuelAnswer[];
  rivalAnswered?: boolean;
  outcome?: "win" | "loss" | "draw";
  rivalLeft?: boolean;
  again?: { me: boolean; rival: boolean };
}

export interface DuelGhost { id: string; name: string; guest: boolean; answers: DuelAnswer[] }

export type DuelReply =
  | { ok: true; now: number; match: DuelView; token?: string }
  /** Nobody was waiting: play this seed against a recording, or against GeoBot if there is none. */
  | { ok: true; now: number; solo: { id: string; seed: string; ghost: DuelGhost | null }; token?: string }
  | { ok: true; now: number; saved: string | null }
  | { ok: true; now: number; gone: true }
  | { ok: false; configured: boolean; error?: string };

export type DuelAction =
  | { action: "find" | "create"; v: number; name: string }
  | { action: "join"; v: number; name: string; code: string }
  /** `have` names the question whose prompt has arrived, see promptKey(). */
  | { action: "poll" | "again" | "leave"; id: string; token: string; have?: number }
  | { action: "solo"; id: string; token: string; skip: string[] }
  | { action: "answer"; id: string; token: string; game: number; q: number; choice: number; ms: number; have?: number }
  | { action: "finish"; id: string; token: string; answers: DuelAnswer[] };

export const promptKey = (game: number, q: number) => game * 100 + q;

/** Winner as seen by one side. */
export function outcomeFor(winner: Winner, side: "a" | "b"): "win" | "loss" | "draw" {
  return winner === "draw" ? "draw" : winner === side ? "win" : "loss";
}
