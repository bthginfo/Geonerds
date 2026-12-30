import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const SEA_OF_LIGHTS_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.sea-of-lights.name": "Sea of Lights",
    "games.sea-of-lights.short": "Every lamp switches its neighbours too.",
    "howto.sea-of-lights": "There is a clay lamp in every country. Tap one and it changes, together with the lamps of all its neighbours: dark ones light up, burning ones go out. The map is done when every lamp burns.\nTaps: The fewer, the better. Their order makes no difference. Undo takes back the last one, Restart all of them.\nHint: Shows you a good next country for 60 points.\nPoints: 300 for the shortest way, 30 less for every extra tap, but at least 60 for each map. All of it times the level.\nLevels: On Easy you see which lamps belong together while you press a country. The harder the level, the bigger the maps and the longer the way.\nKeyboard: Arrow keys and Enter. U for undo, R for restart, H for a hint.",
    "seaoflights.setupNote": "Look for a country with just one neighbour. If its lamp is out, exactly one of the two needs a tap.",
  },
  de: {
    "games.sea-of-lights.name": "Lichtermeer",
    "games.sea-of-lights.short": "Jede Lampe schaltet auch ihre Nachbarländer um.",
    "howto.sea-of-lights": "In jedem Land steht eine Tonlampe. Tippst du auf ein Land, wechselt seine Lampe und die aller Nachbarn: Was aus ist, geht an, was brennt, geht aus. Bring alle zum Leuchten.\nZüge: Je weniger, desto besser. Die Reihenfolge ist egal. „Zurück“ nimmt den letzten Zug zurück, „Von vorn“ alle.\nTipp: Zeigt dir für 60 Punkte ein gutes nächstes Land.\nPunkte: 300 für den kürzesten Weg, 30 weniger für jeden Zug mehr, mindestens aber 60 pro Karte. Alles mal Stufe.\nStufen: Auf Leicht siehst du beim Drücken, welche Lampen zusammengehören. Je schwerer, desto größer die Karten und desto länger der Weg.\nTastatur: Pfeiltasten und Enter. U für zurück, R für von vorn, H für einen Tipp.",
    "seaoflights.setupNote": "Such ein Land mit nur einem Nachbarn. Ist seine Lampe aus, musst du genau eins der beiden antippen.",
  },
};
