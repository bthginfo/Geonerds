import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const POWDER_PLANET_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.powder-planet.name": "Powder Planet",
    "games.powder-planet.short": "Throw coloured powder at the right countries.",
    "howto.powder-planet": "Three bowls, three countries: pick one, turn the white Earth and throw the powder right at that country. Whatever you hit keeps its colour.\nControls: Drag the globe and tap the country. You can also pull the powder from the bowl to the spot. On a keyboard, 1 to 3 pick a bowl, the arrow keys turn, plus and minus zoom, Enter throws.\nBowls: Each holds powder for two throws. If you hit the country of another open bowl, that one counts.\nPoints: 100 for a hit with the first throw, 50 with the second, 20 for a near miss. All of it times the level.\nBonus: Every further hit without turning the globe brings 25 points more than the last, up to 100 extra. So look for two countries in one view.\nLevels: Easy asks for large countries, names the continent and tells you the way after a miss. Medium only tells you the direction. Hard asks for small countries without help, and after 45 seconds a bowl has run out.",
    "powderplanet.setupNote": "Read all three names before you turn: two of the countries are often close together.",
  },
  de: {
    "games.powder-planet.name": "Farbrausch",
    "games.powder-planet.short": "Wirf Farbpulver auf die gesuchten Länder.",
    "howto.powder-planet": "Drei Schalen, drei Länder: Such dir eins aus, dreh die weiße Erde und wirf das Pulver genau auf dieses Land. Was du triffst, behält seine Farbe.\nSteuerung: Zieh am Globus und tippe auf das Land. Du kannst das Pulver auch aus der Schale an die Stelle ziehen. Auf der Tastatur wählst du mit 1 bis 3 eine Schale, drehst mit den Pfeiltasten, zoomst mit Plus und Minus und wirfst mit Enter.\nSchalen: In jeder ist Pulver für zwei Würfe. Triffst du das Land einer anderen offenen Schale, zählt der Treffer für sie.\nPunkte: 100 für einen Treffer mit dem ersten Wurf, 50 mit dem zweiten, 20 für knapp daneben. Alles mal Stufe.\nBonus: Jeder weitere Treffer, ohne die Erde zu drehen, bringt 25 Punkte mehr als der letzte, höchstens 100 extra. Such also Länder, die du gleichzeitig im Blick hast.\nStufen: Auf Leicht sind große Länder gefragt, der Kontinent steht dabei, und nach einem Fehlwurf erfährst du den Weg. Auf Mittel erfährst du nur die Richtung. Auf Schwer sind es kleine Länder ohne Hilfe, und nach 45 Sekunden ist eine Schale leer.",
    "powderplanet.setupNote": "Lies erst alle drei Namen, bevor du drehst: Oft liegen zwei der Länder nah beieinander.",
  },
};
