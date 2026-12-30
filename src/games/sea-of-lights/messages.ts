import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const SEA_OF_LIGHTS_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.sea-of-lights.name": "Sea of Lights",
    "games.sea-of-lights.short": "Every lamp switches its neighbours too.",
    "howto.sea-of-lights": "To be written.\nPoints: To be written.",
    "seaoflights.setupNote": "To be written.",
  },
  de: {
    "games.sea-of-lights.name": "Lichtermeer",
    "games.sea-of-lights.short": "Jede Lampe schaltet auch ihre Nachbarländer um.",
    "howto.sea-of-lights": "Folgt.\nPunkte: Folgt.",
    "seaoflights.setupNote": "Folgt.",
  },
};
