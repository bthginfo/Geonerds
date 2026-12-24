import { isRetiredGame } from "@/games/retired";

/** True where a game has the screen to itself. The page of a retired game is an ordinary page with header and footer. */
export function isGameScreen(path: string): boolean {
  return path.startsWith("/play/") && !isRetiredGame(path.slice("/play/".length));
}
