import { gameOgImage } from "@/lib/game-og-image";
import { OG_SIZE } from "@/lib/og-image";
import { translate } from "@/i18n/messages";
import { GAMES } from "@/games/registry";

export const size = OG_SIZE;
export const contentType = "image/jpeg";
export const alt = "GeoNerds";

/** One picture per game, all of them made while building. */
export const dynamicParams = false;
export function generateStaticParams() {
  return GAMES.map((game) => ({ game: game.id }));
}

export default async function Image({ params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  return gameOgImage(game, translate("de", `games.${game}.name`), translate("de", `games.${game}.short`));
}
