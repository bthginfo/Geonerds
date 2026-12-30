import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const FOOLS_ATLAS_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.fools-atlas.name": "Fool’s Atlas",
    "games.fools-atlas.short": "Every map hides a prank. Can you spot it?",
    "howto.fools-atlas": "Somebody got at the atlas last night and played a prank on every page. Find what is wrong and tap it: a swapped name, a missing country, a flag in the wrong place.\nTries: You get three on Easy, two on higher levels. Tapping something that is right costs one. After the last try you see the mistake.\nPoints: 100 for the first tap, 60 for the second, 30 for the third, multiplied on higher levels. Every page in a row adds 10, up to 50.\nLevels: Hard has subtler pranks. Some pages hide two of them, and there you get an extra try.\nKeyboard: Arrow keys take you from one thing to the next, Enter taps it.",
    "foolsatlas.setupNote": "Check everything: names, shapes, flags, seas, even the compass.",
  },
  de: {
    "games.fools-atlas.name": "Atlas-Streiche",
    "games.fools-atlas.short": "Auf jeder Karte steckt ein Streich. Findest du ihn?",
    "howto.fools-atlas": "Letzte Nacht hat jemand auf jeder Seite im Atlas einen Streich gespielt. Finde den Fehler und tippe ihn an: ein vertauschter Name, ein fehlendes Land, eine Flagge am falschen Platz.\nVersuche: Auf Leicht hast du drei, sonst zwei. Tippst du auf etwas, das stimmt, ist einer weg. Nach dem letzten siehst du den Fehler.\nPunkte: 100 beim ersten Tipp, 60 beim zweiten, 30 beim dritten, auf höheren Stufen vervielfacht. Jede Seite in Folge bringt 10 dazu, höchstens 50.\nStufen: Auf Schwer sind die Streiche feiner. Auf manchen Seiten stecken zwei, dort hast du einen Versuch mehr.\nTastatur: Mit den Pfeiltasten gehst du von einer Sache zur nächsten, mit Enter tippst du sie an.",
    "foolsatlas.setupNote": "Schau alles an: Namen, Formen, Flaggen, Meere, sogar die Windrose.",
  },
};
