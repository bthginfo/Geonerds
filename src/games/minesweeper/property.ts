import { currencyLabel } from "@/lib/currency";
import type { Country, Locale } from "@/lib/types";
import type { MineProperty } from "./generator";

/** What the player is looking for. On medium only the kind of property is known, on hard nothing. */
export function taskText(property: MineProperty, count: number, clue: "exact" | "family" | "none", locale: Locale): string {
  const de = locale === "de";
  if (clue === "none") return de ? `Finde ${count} Länder, die etwas gemeinsam haben` : `Find ${count} countries that have something in common`;
  if (clue === "family") {
    const topic = {
      terrain: de ? "den Zugang zum Meer" : "access to the sea",
      population: de ? "die Einwohnerzahl" : "population",
      area: de ? "die Fläche" : "area",
      borders: de ? "die Zahl der Nachbarn" : "the number of neighbours",
      latitude: de ? "die Lage nach Norden oder Süden" : "how far north or south they lie",
      currency: de ? "die Währung" : "currency",
    }[property.family];
    return de ? `Finde ${count} Länder: Es geht um ${topic}` : `Find ${count} countries: it is about ${topic}`;
  }
  const what = {
    landlocked: de ? "Binnenstaaten" : "landlocked countries",
    "population-under-10m": de ? "Länder mit weniger als 10 Mio. Einwohnern" : "countries with fewer than 10 million people",
    "population-under-25m": de ? "Länder mit weniger als 25 Mio. Einwohnern" : "countries with fewer than 25 million people",
    "area-under-150k": de ? "Länder mit weniger als 150.000 km²" : "countries smaller than 150,000 km²",
    "area-over-500k": de ? "Länder mit mehr als 500.000 km²" : "countries larger than 500,000 km²",
    "five-borders": de ? "Länder mit mindestens fünf Nachbarn" : "countries with five or more neighbours",
    "high-latitude": de ? "Länder jenseits des 45. Breitengrads" : "countries beyond the 45th parallel",
    euro: de ? "Länder, die mit Euro zahlen" : "countries that pay in euros",
  }[property.id];
  return de ? `Finde die ${count} ${what}` : `Find the ${count} ${what}`;
}

/** The solution in one sentence. */
export function sharedText(property: MineProperty, locale: Locale): string {
  const de = locale === "de";
  return {
    landlocked: de ? "Alle sind Binnenstaaten, ohne Zugang zum offenen Meer." : "All of them are landlocked, without access to the open sea.",
    "population-under-10m": de ? "Alle haben weniger als 10 Millionen Einwohner." : "All of them have fewer than 10 million people.",
    "population-under-25m": de ? "Alle haben weniger als 25 Millionen Einwohner." : "All of them have fewer than 25 million people.",
    "area-under-150k": de ? "Alle sind kleiner als 150.000 km²." : "All of them are smaller than 150,000 km².",
    "area-over-500k": de ? "Alle sind größer als 500.000 km²." : "All of them are larger than 500,000 km².",
    "five-borders": de ? "Alle haben mindestens fünf Nachbarländer." : "All of them have at least five neighbouring countries.",
    "high-latitude": de ? "Alle liegen jenseits des 45. Breitengrads." : "All of them lie beyond the 45th parallel.",
    euro: de ? "Alle zahlen mit dem Euro." : "All of them pay in euros.",
  }[property.id];
}

/** The figure behind it for one country, short enough for the map. */
export function propertyValue(country: Country, property: MineProperty, locale: Locale): string {
  const de = locale === "de";
  switch (property.family) {
    case "terrain": return country.landlocked ? (de ? "ohne Küste" : "no coast") : de ? "mit Küste" : "coast";
    case "population": {
      const million = country.population / 1e6;
      const text = new Intl.NumberFormat(locale, { maximumFractionDigits: million < 1 ? 2 : million < 100 ? 1 : 0 }).format(million);
      return de ? `${text} Mio.` : `${text}M`;
    }
    case "area": return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(country.area)} km²`;
    case "borders": return de ? `${country.borders.length} Nachbarn` : `${country.borders.length} neighbours`;
    case "latitude": {
      const degrees = Math.round(country.latlng?.[0] ?? 0);
      return `${Math.abs(degrees)}° ${degrees < 0 ? "S" : "N"}`;
    }
    case "currency": return currencyLabel(country.currencies[0] ?? "", locale);
  }
}
