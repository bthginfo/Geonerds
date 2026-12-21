import { ogImage, OG_SIZE } from "@/lib/og-image";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "GeoNerds";

export default function Image() {
  return ogImage("Die Welt spielend kennen", "Kostenlose Geografie-Spiele: Flaggen, Karten, Hauptstädte und tägliche Rätsel.");
}
