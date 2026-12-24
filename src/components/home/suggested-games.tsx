"use client";

import { getGame } from "@/games/registry";
import type { GameId } from "@/lib/types";
import { GameTile } from "./game-tile";

const SUGGESTED: GameId[] = ["flags", "sky-courier", "letter-atlas", "map-click"];

/** A few good places to go when a page has nothing to show. */
export function SuggestedGames() {
  return (
    <div className="mx-auto mt-8 grid w-full max-w-3xl grid-cols-2 gap-3 text-left sm:grid-cols-4">
      {SUGGESTED.map((id) => { const game = getGame(id); return game ? <GameTile key={id} game={game} sizes="(min-width: 640px) 180px, 46vw" /> : null; })}
    </div>
  );
}
