import type { ReactNode } from "react";
import type { PlayHandlers } from "@/components/game/game-shell";
import type { Difficulty, GameId } from "@/lib/types";

/** The start screen now says when today's puzzle is done, so nothing stands between it and the game. */
export function DailyGate({ handlers, children }: { gameId: GameId; difficulty?: Difficulty; handlers: PlayHandlers; children: (handlers: PlayHandlers) => ReactNode }) {
  return children(handlers);
}
