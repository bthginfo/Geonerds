import { homeOgImage, OG_SIZE } from "@/lib/og-image";

export const size = OG_SIZE;
export const contentType = "image/jpeg";
export const alt = "GeoNerds";

export default function Image() {
  return homeOgImage("Die Welt spielend kennen", "Kostenlose Geografie-Spiele: Flaggen, Karten, Hauptstädte und tägliche Rätsel.");
}
