import { ogImage, OG_SIZE } from "@/lib/og-image";
import { translate } from "@/i18n/messages";
import { getGame } from "@/games/registry";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "GeoNerds";

export default async function Image({ params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  if (!getGame(game)) return ogImage("GeoNerds", "");
  return ogImage(translate("de", `games.${game}.name`), translate("de", `games.${game}.short`));
}
