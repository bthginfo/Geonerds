import type { Season } from "@/lib/season";
import { categoryOf, festiveCategory, isListed } from "./categories";
import { PERMANENT_GAMES, getGame, type GameConfig } from "./registry";

/**
 * Three games to go on with: two from the same theme and one from elsewhere, so that people discover more.
 * A small theme is filled up from elsewhere. While festivals run, their games count as one theme.
 */
export function upNext(gameId: string, turn: number, festivals: readonly Season[]): GameConfig[] {
  const own = categoryOf(gameId), festive = own?.id === "season" ? festiveCategory(festivals)?.games ?? [] : [];
  const same = [...new Set<string>([...(own?.games ?? []), ...festive])].filter((id) => { const game = getGame(id); return id !== gameId && game && isListed(game, festivals); });
  const others = PERMANENT_GAMES.map((game) => game.id as string).filter((id) => id !== gameId && !same.includes(id) && !own?.games.some((other) => other === id));
  const picks = new Set<string>();
  for (let i = 0; i < Math.min(2, same.length); i++) picks.add(same[(turn + i) % same.length]);
  for (let i = 0; picks.size < 3 && i < others.length; i++) picks.add(others[(turn * 7 + i * 11) % others.length]);
  return [...picks].map((id) => getGame(id)).filter((game): game is GameConfig => Boolean(game));
}
