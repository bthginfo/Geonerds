import { gameOgImage, OG_SIZE } from "@/lib/og-image";

export const size = OG_SIZE;
export const contentType = "image/jpeg";
export const alt = "GeoNerds Weekly Challenge";

export default function Image() {
  return gameOgImage("weekly", "Weekly Challenge", "Twenty tougher questions for everyone, and a new set each Monday.");
}
