import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const POWDER_PLANET_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.powder-planet.name": "Powder Planet",
    "games.powder-planet.short": "Throw coloured powder at the countries on call.",
    "howto.powder-planet": "To be written.\nPoints: To be written.",
    "powderplanet.setupNote": "To be written.",
  },
  de: {
    "games.powder-planet.name": "Farbrausch",
    "games.powder-planet.short": "Wirf Farbpulver auf die gesuchten Länder.",
    "howto.powder-planet": "Folgt.\nPunkte: Folgt.",
    "powderplanet.setupNote": "Folgt.",
  },
};
