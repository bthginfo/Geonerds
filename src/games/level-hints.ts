import type { Difficulty, GameId, Locale } from "@/lib/types";

type Hints = Readonly<Record<Difficulty, string>>;
const hints = (easy: string, medium: string, hard: string): Hints => ({ easy, medium, hard });

/**
 * What a level changes, one short line below the choice on the start page. Only for games in which
 * it is more than how well known the places are; the others share `difficulty.<level>.desc`.
 */
export const LEVEL_HINTS: Partial<Record<GameId, Readonly<Record<Locale, Hints>>>> = {
  jigsaw: {
    en: hints("You see the outlines of the missing countries", "You see only the whole gap", "Nothing is marked, and the pieces have no names"),
    de: hints("Du siehst die Umrisse der fehlenden Länder", "Du siehst nur die ganze Lücke", "Nichts ist markiert, die Teile haben keine Namen"),
  },
  connections: {
    en: hints("4 links with 3 answers each", "5 links with 4 answers each", "6 links with 5 answers each"),
    de: hints("4 Glieder mit je 3 Antworten", "5 Glieder mit je 4 Antworten", "6 Glieder mit je 5 Antworten"),
  },
  draw: {
    en: hints("You see the neighbours and the capital", "You see only the capital", "The sheet is blank"),
    de: hints("Du siehst Nachbarländer und Hauptstadt", "Du siehst nur die Hauptstadt", "Das Blatt ist leer"),
  },
  "border-chain": {
    en: hints("The map shows where neighbours are missing", "Gaps are shown, but wrong answers lie nearby", "The map doesn’t show what is still missing"),
    de: hints("Die Karte zeigt, wo noch Nachbarn fehlen", "Lücken sichtbar, falsche Länder aus der Nähe", "Die Karte zeigt nicht, was noch fehlt"),
  },
  grid: {
    en: hints("You have 4 lives", "You have 3 lives", "You have 2 lives"),
    de: hints("Du hast 4 Leben", "Du hast 3 Leben", "Du hast 2 Leben"),
  },
  minesweeper: {
    en: hints("3 lives, and you are told the property", "2 lives, and you are told only its topic", "1 life, and the property stays secret"),
    de: hints("3 Leben, und die Eigenschaft steht dabei", "2 Leben, und du kennst nur das Thema", "1 Leben, und die Eigenschaft bleibt geheim"),
  },
  ranking: {
    en: hints("3 countries with values far apart", "4 countries with closer values", "5 countries with very close values"),
    de: hints("3 Länder mit großem Abstand", "4 Länder mit kleinerem Abstand", "5 Länder mit ganz knappem Abstand"),
  },
  "atlas-match": {
    en: hints("Flags and countries, up to 4 pairs", "Flags and capitals, up to 6 pairs", "Flags and capitals, up to 10 pairs"),
    de: hints("Flaggen und Länder, bis zu 4 Paare", "Flaggen und Hauptstädte, bis zu 6 Paare", "Flaggen und Hauptstädte, bis zu 10 Paare"),
  },
  "flag-mosaic": {
    en: hints("You start with 4 open tiles", "You start with 3 open tiles", "You start with 2 open tiles"),
    de: hints("Am Anfang sind 4 Kacheln offen", "Am Anfang sind 3 Kacheln offen", "Am Anfang sind 2 Kacheln offen"),
  },
  "country-radar": {
    en: hints("8 guesses, and you know the continent", "6 guesses", "4 guesses"),
    de: hints("8 Tipps, und du kennst den Kontinent", "6 Tipps", "4 Tipps"),
  },
  "letter-atlas": {
    en: hints("Well-known countries and seven tries", "Less well-known ones too, and six tries", "The whole world and six tries"),
    de: hints("Bekannte Länder und sieben Versuche", "Auch weniger bekannte, und sechs Versuche", "Die ganze Welt und sechs Versuche"),
  },
  "sky-courier": {
    en: hints("An arrow and a trail of coins lead the way", "No arrow: you need to know where the city is", "Little-known cities too, and less fuel"),
    de: hints("Ein Pfeil und eine Münzspur führen dich hin", "Ohne Pfeil: Du musst wissen, wo die Stadt liegt", "Auch wenig bekannte Städte und weniger Sprit"),
  },
  "country-golf": {
    en: hints("The flag is up from the start", "The flag appears after your first stroke", "Only distance and direction until you are close"),
    de: hints("Die Fahne steht von Anfang an", "Die Fahne erscheint nach dem ersten Schlag", "Nur Entfernung und Richtung, bis du nah bist"),
  },
  "balloon-voyage": {
    en: hints("Wrong rings show countries far away", "Wrong rings show countries nearby", "Only the name or the flag, and more wind"),
    de: hints("Falsche Ringe zeigen weit entfernte Länder", "Falsche Ringe zeigen Länder aus der Nähe", "Nur der Name oder die Flagge, und mehr Wind"),
  },
  "world-empire": {
    en: hints("Cautious rivals and easier answers", "Bolder rivals and closer answers", "Aggressive rivals and very close answers"),
    de: hints("Vorsichtige Rivalen und leichtere Antworten", "Mutigere Rivalen und ähnlichere Antworten", "Angriffslustige Rivalen, sehr ähnliche Antworten"),
  },
  "atlas-blast": {
    en: hints("Well-known countries, fewer large pieces", "More countries and more large pieces", "Every shape, and four names to choose from"),
    de: hints("Bekannte Länder, weniger große Teile", "Mehr Länder und mehr große Teile", "Alle Formen, und vier Namen zur Auswahl"),
  },
  "sleigh-drop": {
    en: hints("Big countries, and the right one lights up", "Smaller countries too, and a little faster", "Faster still, small countries and no borders"),
    de: hints("Große Länder, und das richtige leuchtet auf", "Auch kleinere Länder und etwas schneller", "Noch schneller, kleine Länder, keine Grenzen"),
  },
  "midnight-chase": {
    en: hints("The golden band is always visible", "More cities, and no golden band to help you", "Cities only a few time zones apart"),
    de: hints("Das goldene Band ist immer zu sehen", "Mehr Städte, und kein goldenes Band hilft dir", "Nur wenige Zeitzonen zwischen den Städten"),
  },
  "flag-fireworks": {
    en: hints("The flag glows for 5 seconds", "The flag glows for 3 seconds", "The flag glows for only 1.8 seconds"),
    de: hints("Die Flagge leuchtet 5 Sekunden", "Die Flagge leuchtet 3 Sekunden", "Die Flagge leuchtet nur 1,8 Sekunden"),
  },
  "chick-parade": {
    en: hints("Well-known countries, and an arrow soon helps", "The arrow comes later, and a fox is about", "No arrow, and often just a capital or a flag"),
    de: hints("Bekannte Länder, und bald hilft ein Pfeil", "Der Pfeil kommt später, und ein Fuchs lauert", "Ohne Pfeil, oft nur Hauptstadt oder Flagge"),
  },
  "sunset-lanterns": {
    en: hints("Lanterns with names stand on the globe", "You need to know where the cities are", "Cities close together, and no borders"),
    de: hints("Laternen mit Namen stehen auf dem Globus", "Du musst wissen, wo die Städte liegen", "Städte dicht beieinander, ohne Ländergrenzen"),
  },
  "journey-home": {
    en: hints("All cities and homes are named on the map", "Only the big junctions are named", "Only cities you have been to are named"),
    de: hints("Alle Städte und Ziele stehen auf der Karte", "Nur die großen Knotenpunkte haben Namen", "Namen haben nur Städte, in denen du schon warst"),
  },
  "halfway-hearts": {
    en: hints("You see both cities", "You see only one of the two cities", "Longer ways, no cities and no borders"),
    de: hints("Du siehst beide Städte", "Du siehst nur eine der beiden Städte", "Weitere Wege, keine Städte und keine Grenzen"),
  },
  "powder-planet": {
    en: hints("Big countries, and you know the continent", "After a miss you learn the direction", "Small countries, no help, 45 seconds a bowl"),
    de: hints("Große Länder, und du kennst den Kontinent", "Nach einem Fehlwurf erfährst du die Richtung", "Kleine Länder, keine Hilfe, 45 Sekunden je Schale"),
  },
  "fools-atlas": {
    en: hints("Bold pranks and three tries", "Trickier pranks and two tries", "Subtle pranks, sometimes two on one page"),
    de: hints("Freche Streiche und drei Versuche", "Kniffligere Streiche und zwei Versuche", "Feine Streiche, manchmal zwei auf einer Seite"),
  },
  "midsummer-sun": {
    en: hints("A globe shows you day and night", "A globe shows you only the city", "No globe, and one city in December"),
    de: hints("Eine Weltkugel zeigt dir Tag und Nacht", "Eine Weltkugel zeigt dir nur die Stadt", "Ohne Weltkugel, und eine Stadt im Dezember"),
  },
  "sea-of-lights": {
    en: hints("Small maps, one to three taps are enough", "Bigger maps, up to five taps", "Large maps, up to seven taps"),
    de: hints("Kleine Karten, ein bis drei Züge genügen", "Größere Karten, bis zu fünf Züge", "Große Karten, bis zu sieben Züge"),
  },
  "ghost-countries": {
    en: hints("The ghost floats close to its home", "You see only the ghost’s outline", "The ghost hides under a bed sheet"),
    de: hints("Der Geist schwebt nah an seinem Zuhause", "Du siehst nur den Umriss des Geists", "Der Geist steckt unter einem Bettlaken"),
  },
};
