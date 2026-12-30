import { homeOgImage, OG_SIZE } from "@/lib/og-image";

export const size = OG_SIZE;
export const contentType = "image/jpeg";
export const alt = "GeoNerds";

export default function Image() {
  return homeOgImage("Play your way around the world", "Free geography games: flags, maps, capitals and daily puzzles.");
}
