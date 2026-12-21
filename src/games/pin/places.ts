import { EXTRA_PEAKS } from "@/games/pin/peaks";
import { HERITAGE_CITIES } from "@/data/heritage-cities";
import type { Difficulty } from "@/lib/types";

export interface Place {
  en: string;
  de: string;
  lat: number;
  lng: number;
  /** Present for new city entries, also shared with City Compass. */
  cca3?: string;
  tier?: 1 | 2 | 3;
}

/** Famous cities and landmarks for Pin the Place (coords as [lat, lng]).
 *  Capitals come from a separate dataset (public/geo/capitals.json). */
export const LEGACY_PLACES: Place[] = [
  // ── Major cities (non-capital or iconic) ──
  { en: "New York City", de: "New York", lat: 40.71, lng: -74.01 },
  { en: "Los Angeles", de: "Los Angeles", lat: 34.05, lng: -118.24 },
  { en: "Chicago", de: "Chicago", lat: 41.88, lng: -87.63 },
  { en: "Houston", de: "Houston", lat: 29.76, lng: -95.37 },
  { en: "Miami", de: "Miami", lat: 25.76, lng: -80.19 },
  { en: "San Francisco", de: "San Francisco", lat: 37.77, lng: -122.42 },
  { en: "Seattle", de: "Seattle", lat: 47.61, lng: -122.33 },
  { en: "Boston", de: "Boston", lat: 42.36, lng: -71.06 },
  { en: "Toronto", de: "Toronto", lat: 43.65, lng: -79.38 },
  { en: "Vancouver", de: "Vancouver", lat: 49.28, lng: -123.12 },
  { en: "Montreal", de: "Montreal", lat: 45.5, lng: -73.57 },
  { en: "Guadalajara", de: "Guadalajara", lat: 20.66, lng: -103.35 },
  { en: "Monterrey", de: "Monterrey", lat: 25.69, lng: -100.32 },
  { en: "Rio de Janeiro", de: "Rio de Janeiro", lat: -22.91, lng: -43.17 },
  { en: "São Paulo", de: "São Paulo", lat: -23.55, lng: -46.63 },
  { en: "Medellín", de: "Medellín", lat: 6.24, lng: -75.57 },
  { en: "Guayaquil", de: "Guayaquil", lat: -2.17, lng: -79.92 },
  { en: "Mumbai", de: "Mumbai", lat: 19.08, lng: 72.88 },
  { en: "Bengaluru", de: "Bengaluru", lat: 12.97, lng: 77.59 },
  { en: "Kolkata", de: "Kolkata", lat: 22.57, lng: 88.36 },
  { en: "Karachi", de: "Karatschi", lat: 24.86, lng: 67.0 },
  { en: "Istanbul", de: "Istanbul", lat: 41.01, lng: 28.98 },
  { en: "Dubai", de: "Dubai", lat: 25.2, lng: 55.27 },
  { en: "Shanghai", de: "Shanghai", lat: 31.23, lng: 121.47 },
  { en: "Guangzhou", de: "Guangzhou", lat: 23.13, lng: 113.26 },
  { en: "Hong Kong", de: "Hongkong", lat: 22.32, lng: 114.17 },
  { en: "Osaka", de: "Osaka", lat: 34.69, lng: 135.5 },
  { en: "Busan", de: "Busan", lat: 35.18, lng: 129.08 },
  { en: "Ho Chi Minh City", de: "Ho-Chi-Minh-Stadt", lat: 10.82, lng: 106.63 },
  { en: "Tel Aviv", de: "Tel Aviv", lat: 32.08, lng: 34.78 },
  { en: "Isfahan", de: "Isfahan", lat: 32.65, lng: 51.67 },
  { en: "Casablanca", de: "Casablanca", lat: 33.57, lng: -7.59 },
  { en: "Alexandria", de: "Alexandria", lat: 31.2, lng: 29.92 },
  { en: "Lagos", de: "Lagos", lat: 6.52, lng: 3.38 },
  { en: "Cape Town", de: "Kapstadt", lat: -33.92, lng: 18.42 },
  { en: "Johannesburg", de: "Johannesburg", lat: -26.2, lng: 28.05 },
  { en: "Sydney", de: "Sydney", lat: -33.87, lng: 151.21 },
  { en: "Melbourne", de: "Melbourne", lat: -37.81, lng: 144.96 },
  { en: "Perth", de: "Perth", lat: -31.95, lng: 115.86 },
  { en: "Auckland", de: "Auckland", lat: -36.85, lng: 174.76 },
  { en: "Barcelona", de: "Barcelona", lat: 41.39, lng: 2.17 },
  { en: "Munich", de: "München", lat: 48.14, lng: 11.58 },
  { en: "Milan", de: "Mailand", lat: 45.46, lng: 9.19 },
  { en: "Hamburg", de: "Hamburg", lat: 53.55, lng: 9.99 },
  { en: "Naples", de: "Neapel", lat: 40.85, lng: 14.27 },
  { en: "Marseille", de: "Marseille", lat: 43.3, lng: 5.37 },
  { en: "Zurich", de: "Zürich", lat: 47.37, lng: 8.54 },
  { en: "Porto", de: "Porto", lat: 41.16, lng: -8.62 },
  { en: "Seville", de: "Sevilla", lat: 37.39, lng: -5.99 },
  { en: "Kraków", de: "Krakau", lat: 50.06, lng: 19.94 },
  { en: "Saint Petersburg", de: "Sankt Petersburg", lat: 59.93, lng: 30.34 },
  { en: "Vladivostok", de: "Wladiwostok", lat: 43.12, lng: 131.89 },
  { en: "Honolulu", de: "Honolulu", lat: 21.31, lng: -157.86 },

  // ── Landmarks & natural wonders ──
  { en: "Mount Everest", de: "Mount Everest", lat: 27.99, lng: 86.93 },
  { en: "Mount Kilimanjaro", de: "Kilimandscharo", lat: -3.07, lng: 37.35 },
  { en: "Mount Fuji", de: "Fuji", lat: 35.36, lng: 138.73 },
  { en: "Mont Blanc", de: "Montblanc", lat: 45.83, lng: 6.86 },
  { en: "Matterhorn", de: "Matterhorn", lat: 45.98, lng: 7.66 },
  { en: "Mount Vesuvius", de: "Vesuv", lat: 40.82, lng: 14.43 },
  { en: "Mount Etna", de: "Ätna", lat: 37.75, lng: 14.99 },
  { en: "Sahara Desert", de: "Sahara", lat: 23.42, lng: 25.66 },
  { en: "Gobi Desert", de: "Wüste Gobi", lat: 42.5, lng: 103.0 },
  { en: "Amazon Rainforest", de: "Amazonas-Regenwald", lat: -3.47, lng: -62.22 },
  { en: "Serengeti", de: "Serengeti", lat: -2.33, lng: 34.83 },
  { en: "Grand Canyon", de: "Grand Canyon", lat: 36.1, lng: -112.11 },
  { en: "Yellowstone", de: "Yellowstone", lat: 44.43, lng: -110.59 },
  { en: "Niagara Falls", de: "Niagarafälle", lat: 43.08, lng: -79.07 },
  { en: "Iguazú Falls", de: "Iguazú-Wasserfälle", lat: -25.69, lng: -54.44 },
  { en: "Angel Falls", de: "Angel Falls", lat: 5.97, lng: -62.54 },
  { en: "Victoria Falls", de: "Victoriafälle", lat: -17.92, lng: 25.86 },
  { en: "Great Barrier Reef", de: "Great Barrier Reef", lat: -18.29, lng: 147.7 },
  { en: "Uluru (Ayers Rock)", de: "Uluru (Ayers Rock)", lat: -25.34, lng: 131.04 },
  { en: "Table Mountain", de: "Tafelberg", lat: -33.96, lng: 18.41 },
  { en: "Machu Picchu", de: "Machu Picchu", lat: -13.16, lng: -72.55 },
  { en: "Salar de Uyuni", de: "Salar de Uyuni", lat: -20.13, lng: -67.49 },
  { en: "Lake Titicaca", de: "Titicacasee", lat: -15.92, lng: -69.33 },
  { en: "Christ the Redeemer", de: "Christusstatue", lat: -22.95, lng: -43.21 },
  { en: "Pyramids of Giza", de: "Pyramiden von Gizeh", lat: 29.98, lng: 31.13 },
  { en: "Great Wall of China", de: "Chinesische Mauer", lat: 40.36, lng: 116.02 },
  { en: "Taj Mahal", de: "Taj Mahal", lat: 27.17, lng: 78.04 },
  { en: "Angkor Wat", de: "Angkor Wat", lat: 13.41, lng: 103.87 },
  { en: "Petra", de: "Petra", lat: 30.33, lng: 35.44 },
  { en: "Mecca", de: "Mekka", lat: 21.42, lng: 39.83 },
  { en: "Cappadocia", de: "Kappadokien", lat: 38.64, lng: 34.83 },
  { en: "Hạ Long Bay", de: "Hạ-Long-Bucht", lat: 20.91, lng: 107.18 },
  { en: "Mount Sinai", de: "Berg Sinai", lat: 28.54, lng: 33.97 },
  { en: "Stonehenge", de: "Stonehenge", lat: 51.18, lng: -1.83 },
  { en: "Eiffel Tower", de: "Eiffelturm", lat: 48.86, lng: 2.29 },
  { en: "Colosseum", de: "Kolosseum", lat: 41.89, lng: 12.49 },
  { en: "Acropolis of Athens", de: "Akropolis von Athen", lat: 37.97, lng: 23.73 },
  { en: "Sagrada Família", de: "Sagrada Família", lat: 41.4, lng: 2.17 },
  { en: "Neuschwanstein Castle", de: "Schloss Neuschwanstein", lat: 47.56, lng: 10.75 },
  { en: "Mont-Saint-Michel", de: "Mont-Saint-Michel", lat: 48.64, lng: -1.51 },
  { en: "Santorini", de: "Santorin", lat: 36.39, lng: 25.46 },
  { en: "Statue of Liberty", de: "Freiheitsstatue", lat: 40.69, lng: -74.04 },
  { en: "Mount Rushmore", de: "Mount Rushmore", lat: 43.88, lng: -103.46 },
  { en: "Golden Gate Bridge", de: "Golden Gate Bridge", lat: 37.82, lng: -122.48 },
  { en: "Chichén Itzá", de: "Chichén Itzá", lat: 20.68, lng: -88.57 },
  { en: "Sydney Opera House", de: "Opernhaus Sydney", lat: -33.86, lng: 151.21 },
  { en: "Burj Khalifa", de: "Burj Khalifa", lat: 25.2, lng: 55.27 },
  { en: "Petronas Towers", de: "Petronas Towers", lat: 3.16, lng: 101.71 },
  { en: "Dead Sea", de: "Totes Meer", lat: 31.56, lng: 35.47 },
  { en: "Lake Baikal", de: "Baikalsee", lat: 53.5, lng: 108.0 },
  { en: "Galápagos Islands", de: "Galápagos-Inseln", lat: -0.95, lng: -90.97 },
  { en: "Easter Island", de: "Osterinsel", lat: -27.11, lng: -109.35 },
  { en: "Bora Bora", de: "Bora Bora", lat: -16.5, lng: -151.74 },
  { en: "Timbuktu", de: "Timbuktu", lat: 16.77, lng: -3.01 },
  { en: "Panama Canal", de: "Panamakanal", lat: 9.08, lng: -79.68 },
  { en: "Suez Canal", de: "Sueskanal", lat: 30.5, lng: 32.35 },
  { en: "Gibraltar", de: "Gibraltar", lat: 36.14, lng: -5.35 },
  { en: "North Pole", de: "Nordpol", lat: 89.9, lng: 0 },
  { en: "South Pole", de: "Südpol", lat: -89.9, lng: 0 },
];

export const EXTRA_PLACES: Place[] = [
  { en: "Recife", de: "Recife", lat: -8.05, lng: -34.88, cca3: "BRA" },
  { en: "Manaus", de: "Manaus", lat: -3.12, lng: -60.02, cca3: "BRA" },
  { en: "Ushuaia", de: "Ushuaia", lat: -54.8, lng: -68.3, cca3: "ARG" },
  { en: "Puebla", de: "Puebla", lat: 19.04, lng: -98.2, cca3: "MEX" },
  { en: "Québec City", de: "Québec", lat: 46.81, lng: -71.21, cca3: "CAN" },
  { en: "New Orleans", de: "New Orleans", lat: 29.95, lng: -90.07, cca3: "USA" },
  { en: "Marrakesh", de: "Marrakesch", lat: 31.63, lng: -7.99, cca3: "MAR" },
  { en: "Kumasi", de: "Kumasi", lat: 6.69, lng: -1.62, cca3: "GHA" },
  { en: "Dar es Salaam", de: "Daressalam", lat: -6.79, lng: 39.21, cca3: "TZA" },
  { en: "Arusha", de: "Arusha", lat: -3.39, lng: 36.68, cca3: "TZA" },
  { en: "Gondar", de: "Gondar", lat: 12.61, lng: 37.47, cca3: "ETH" },
  { en: "Samarkand", de: "Samarkand", lat: 39.65, lng: 66.96, cca3: "UZB" },
  { en: "Bukhara", de: "Buchara", lat: 39.77, lng: 64.42, cca3: "UZB" },
  { en: "Pokhara", de: "Pokhara", lat: 28.21, lng: 83.99, cca3: "NPL" },
  { en: "Kandy", de: "Kandy", lat: 7.29, lng: 80.64, cca3: "LKA" },
  { en: "Siem Reap", de: "Siem Reap", lat: 13.36, lng: 103.86, cca3: "KHM" },
  { en: "Luang Prabang", de: "Luang Prabang", lat: 19.89, lng: 102.14, cca3: "LAO" },
  { en: "Salalah", de: "Salalah", lat: 17.02, lng: 54.09, cca3: "OMN" },
  { en: "Yogyakarta", de: "Yogyakarta", lat: -7.8, lng: 110.37, cca3: "IDN" },
  { en: "Hiroshima", de: "Hiroshima", lat: 34.39, lng: 132.45, cca3: "JPN" },
  { en: "Xi'an", de: "Xi’an", lat: 34.26, lng: 108.94, cca3: "CHN" },
  { en: "Cairns", de: "Cairns", lat: -16.92, lng: 145.77, cca3: "AUS" },
  { en: "Dunedin", de: "Dunedin", lat: -45.87, lng: 170.5, cca3: "NZL" },
  { en: "Dubrovnik", de: "Dubrovnik", lat: 42.65, lng: 18.09, cca3: "HRV" },
  ...EXTRA_PEAKS.map((peak) => ({ en: peak.en, de: peak.de, lat: peak.lat, lng: peak.lng })),
];

export const V2_PLACES: Place[] = [...LEGACY_PLACES, ...EXTRA_PLACES];
export const PLACES: Place[] = [...V2_PLACES, ...HERITAGE_CITIES.map((city) => ({ ...city, tier: 3 as const }))];

const EXTRA_PEAK_NAMES = new Set(EXTRA_PEAKS.map((peak) => peak.en));

/** World-famous places on Easy, notable cities from Medium, small heritage towns and lesser peaks only on Hard. */
export function placesForDifficulty(difficulty: Difficulty): Place[] {
  if (difficulty === "hard") return PLACES;
  return difficulty === "easy" ? LEGACY_PLACES : V2_PLACES.filter((place) => !EXTRA_PEAK_NAMES.has(place.en));
}
