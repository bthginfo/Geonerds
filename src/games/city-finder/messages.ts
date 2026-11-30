import type { Locale } from "@/lib/types";

export const CITY_FINDER_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.city-finder.name": "City Finder",
    "games.city-finder.short": "Pick a country, then find its cities on the map.",
    "howto.city-finder": "Pick a country, then find its cities on the map.",
    "cityfinder.setupNote": "You choose the country after Start. Easy uses its 10 best-known cities, Hard up to 40.",
  },
  de: {
    "games.city-finder.name": "Städte-Finder",
    "games.city-finder.short": "Wähle ein Land und finde seine Städte auf der Karte.",
    "howto.city-finder": "Wähle ein Land und finde seine Städte auf der Karte.",
    "cityfinder.setupNote": "Das Land wählst du nach dem Start. Leicht nutzt die 10 bekanntesten Städte, Schwer bis zu 40.",
  },
};
