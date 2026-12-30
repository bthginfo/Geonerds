import type { GameId } from "./types";

/** Where the runs of this browser are kept (see leaderboard/local.ts). */
const SCORES = "geonerds-scores";

/** Whether this browser has a finished run of the game. */
export function playedBefore(gameId: GameId): boolean {
  try { return (localStorage.getItem(SCORES) ?? "").includes(`"gameId":"${gameId}"`); } catch { return false; }
}

/** The start screen is sent with an introduction. Whoever knows the game
 * does not get to see it, not even for a moment (see [data-known] in globals.css). */
export const KNOWN_GAME_SCRIPT = `(function(){try{var m=/\\/play\\/([a-z0-9-]+)/.exec(location.pathname);if(m&&(localStorage.getItem("${SCORES}")||"").indexOf('"gameId":"'+m[1]+'"')>-1)document.documentElement.dataset.known=""}catch(e){}})()`;
