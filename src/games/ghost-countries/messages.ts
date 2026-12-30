import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const GHOST_COUNTRIES_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.ghost-countries.name": "Ghost Countries",
    "games.ghost-countries.short": "They no longer exist. Where do they haunt today?",
    "howto.ghost-countries": [
      "Countries that no longer exist are haunting the map. Each ghost tells you who it was and longs to go home. Tap the country that lies there today.",
      "Ghosts: Some fell apart into several countries. Find them one by one. The last ghost of a run is always a big one.",
      "Outlines: The ghosts wear the outlines of today’s countries, not the borders of their own time.",
      "Lantern: Every wrong tap costs a drop of oil. A ghost has three, the last one has five. When they are gone, the light goes out.",
      "Controls: Swipe to move the light, zoom with two fingers or plus and minus. On a keyboard, choose with the arrow keys and tap with Enter.",
      "Points: 100 per ghost, less for every wrong tap. Each country of a big ghost brings 20 more, a streak up to 50.",
      "Levels: On Easy the ghost floats close to its home, on Medium you see its outline, on Hard it hides under a sheet.",
    ].join("\n"),
    "ghostcountries.setupNote": "After a wrong tap, look the ghost in the eye: it glances towards its home.",
  },
  de: {
    "games.ghost-countries.name": "Geisterländer",
    "games.ghost-countries.short": "Es gibt sie nicht mehr. Wo spuken sie heute?",
    "howto.ghost-countries": [
      "Länder, die es nicht mehr gibt, spuken über der Karte. Jeder Geist sagt dir, wer er war, und will nach Hause. Tippe auf das Land, das heute dort liegt.",
      "Geister: Manche zerfielen in mehrere Länder. Finde eines nach dem anderen. Der letzte Geist ist immer ein großer.",
      "Umrisse: Die Geister tragen die Umrisse der Länder von heute, nicht die Grenzen von damals.",
      "Laterne: Jeder falsche Tipp kostet einen Tropfen Öl. Ein Geist hat drei, der letzte fünf. Sind sie weg, geht das Licht aus.",
      "Steuerung: Wische, um das Licht zu bewegen, zoome mit zwei Fingern oder Plus und Minus. Mit der Tastatur wählst du per Pfeiltasten und tippst mit Enter.",
      "Punkte: 100 pro Geist, weniger mit jedem falschen Tipp. Jedes Land eines großen Geistes bringt 20 mehr, eine Serie bis zu 50.",
      "Stufen: Auf Leicht schwebt der Geist nah an seinem Zuhause, auf Mittel siehst du seinen Umriss, auf Schwer steckt er unter einem Bettlaken.",
    ].join("\n"),
    "ghostcountries.setupNote": "Schau dem Geist nach einem falschen Tipp in die Augen: Er blickt in Richtung Heimat.",
  },
};
