import { gameOgImage, OG_SIZE } from "@/lib/og-image";

export const size = OG_SIZE;
export const contentType = "image/jpeg";
export const alt = "GeoNerds Daily Challenge";

export default function Image() {
  return gameOgImage("daily", "Daily Challenge", "The same questions for everyone, and new ones every day.");
}
