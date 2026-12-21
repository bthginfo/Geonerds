import { ogImage, OG_SIZE } from "@/lib/og-image";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "GeoNerds";

export default function Image() {
  return ogImage("Play your way around the world", "Free geography games: flags, maps, capitals and daily puzzles.");
}
