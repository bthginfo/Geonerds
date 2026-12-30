import { ZONE_CITIES, type ZoneCity } from "@/games/midnight-chase/zones";
import { getCountryByCca3, countryName } from "@/data/countries";
import type { Locale } from "@/lib/types";

/** `tier` 1 = on every level, 2 = from medium, 3 = hard only. `land` stands in for the country in far-away territories. */
export interface SunsetCity extends ZoneCity { land?: Record<Locale, string> }

const city = (tier: 1 | 2 | 3, cca3: string, en: string, de: string, lat: number, lng: number, zone: string, land?: Record<Locale, string>): SunsetCity => ({ tier, cca3, en, de, lat, lng, zone, ...(land && { land }) });

/** From east to west, starting at the date line. Coordinates from Natural Earth, as elsewhere on the site. */
const MORE_CITIES: SunsetCity[] = [
  // Pacific and Australia
  city(1, "TON", "Nukuʻalofa", "Nukuʻalofa", -21.139, -175.221, "Pacific/Tongatapu"),
  city(1, "NZL", "Wellington", "Wellington", -41.3, 174.783, "Pacific/Auckland"),
  city(3, "NZL", "Christchurch", "Christchurch", -43.535, 172.63, "Pacific/Auckland"),
  city(2, "KIR", "South Tarawa", "South Tarawa", 1.338, 173.018, "Pacific/Tarawa"),
  city(3, "MHL", "Majuro", "Majuro", 7.103, 171.38, "Pacific/Majuro"),
  city(2, "VUT", "Port Vila", "Port Vila", -17.733, 168.317, "Pacific/Efate"),
  city(3, "RUS", "Petropavlovsk-Kamchatsky", "Petropawlowsk", 53.062, 158.623, "Asia/Kamchatka"),
  city(1, "AUS", "Melbourne", "Melbourne", -37.818, 144.973, "Australia/Melbourne"),
  city(2, "JPN", "Sapporo", "Sapporo", 43.077, 141.338, "Asia/Tokyo"),
  city(3, "JPN", "Osaka", "Osaka", 34.752, 135.458, "Asia/Tokyo"),
  city(3, "RUS", "Vladivostok", "Wladiwostok", 43.13, 131.91, "Asia/Vladivostok"),
  city(2, "AUS", "Darwin", "Darwin", -12.425, 130.85, "Australia/Darwin"),
  // East and South-East Asia
  city(3, "TLS", "Dili", "Dili", -8.559, 125.579, "Asia/Dili"),
  city(1, "CHN", "Shanghai", "Schanghai", 31.218, 121.435, "Asia/Shanghai"),
  city(2, "IDN", "Makassar", "Makassar", -5.138, 119.43, "Asia/Makassar"),
  city(1, "BRN", "Bandar Seri Begawan", "Bandar Seri Begawan", 4.883, 114.933, "Asia/Brunei"),
  city(2, "IDN", "Surabaya", "Surabaya", -7.247, 112.749, "Asia/Jakarta"),
  city(2, "MNG", "Ulaanbaatar", "Ulaanbaatar", 47.919, 106.915, "Asia/Ulaanbaatar"),
  city(2, "VNM", "Hanoi", "Hanoi", 21.035, 105.848, "Asia/Bangkok"),
  city(3, "KHM", "Phnom Penh", "Phnom Penh", 11.552, 104.915, "Asia/Phnom_Penh"),
  city(3, "RUS", "Irkutsk", "Irkutsk", 52.32, 104.245, "Asia/Irkutsk"),
  city(1, "MYS", "Kuala Lumpur", "Kuala Lumpur", 3.169, 101.698, "Asia/Kuala_Lumpur"),
  city(2, "IDN", "Banda Aceh", "Banda Aceh", 5.55, 95.32, "Asia/Jakarta"),
  // South and Central Asia
  city(2, "IND", "Kolkata", "Kalkutta", 22.497, 88.323, "Asia/Kolkata"),
  city(3, "RUS", "Novosibirsk", "Nowosibirsk", 55.032, 82.958, "Asia/Novosibirsk"),
  city(2, "LKA", "Colombo", "Colombo", 6.932, 79.858, "Asia/Colombo"),
  city(2, "IND", "Hyderabad", "Hyderabad", 17.402, 78.478, "Asia/Kolkata"),
  city(3, "KAZ", "Almaty", "Almaty", 43.327, 76.913, "Asia/Almaty"),
  city(2, "PAK", "Lahore", "Lahore", 31.562, 74.348, "Asia/Karachi"),
  city(1, "MDV", "Malé", "Malé", 4.167, 73.5, "Indian/Maldives"),
  city(1, "IND", "Mumbai", "Mumbai", 19.019, 72.855, "Asia/Kolkata"),
  city(2, "KAZ", "Astana", "Astana", 51.181, 71.428, "Asia/Almaty"),
  city(3, "TJK", "Dushanbe", "Duschanbe", 38.56, 68.774, "Asia/Dushanbe"),
  city(2, "UZB", "Samarkand", "Samarkand", 39.67, 66.945, "Asia/Samarkand"),
  city(3, "RUS", "Yekaterinburg", "Jekaterinburg", 56.852, 60.598, "Asia/Yekaterinburg"),
  city(3, "TKM", "Ashgabat", "Aschgabat", 37.95, 58.383, "Asia/Ashgabat"),
  // Arabia and the Middle East
  city(1, "OMN", "Muscat", "Maskat", 23.613, 58.593, "Asia/Muscat"),
  city(2, "ARE", "Abu Dhabi", "Abu Dhabi", 24.467, 54.367, "Asia/Dubai"),
  city(1, "QAT", "Doha", "Doha", 25.287, 51.533, "Asia/Qatar"),
  city(2, "BHR", "Manama", "Manama", 26.236, 50.583, "Asia/Bahrain"),
  city(2, "AZE", "Baku", "Baku", 40.397, 49.86, "Asia/Baku"),
  city(1, "KWT", "Kuwait City", "Kuwait-Stadt", 29.372, 47.976, "Asia/Kuwait"),
  city(1, "SAU", "Riyadh", "Riad", 24.643, 46.771, "Asia/Riyadh"),
  city(1, "IRQ", "Baghdad", "Bagdad", 33.341, 44.392, "Asia/Baghdad"),
  city(2, "YEM", "Sanaa", "Sanaa", 15.357, 44.205, "Asia/Aden"),
  city(1, "SAU", "Mecca", "Mekka", 21.432, 39.818, "Asia/Riyadh"),
  city(2, "SAU", "Medina", "Medina", 24.502, 39.578, "Asia/Riyadh"),
  city(2, "SYR", "Damascus", "Damaskus", 33.502, 36.298, "Asia/Damascus"),
  city(1, "JOR", "Amman", "Amman", 31.952, 35.931, "Asia/Amman"),
  city(1, "LBN", "Beirut", "Beirut", 33.874, 35.508, "Asia/Beirut"),
  city(3, "PSE", "Ramallah", "Ramallah", 31.903, 35.206, "Asia/Hebron"),
  // Africa and its islands
  city(2, "MUS", "Port Louis", "Port Louis", -20.167, 57.5, "Indian/Mauritius"),
  city(2, "SYC", "Victoria", "Victoria", -4.617, 55.45, "Indian/Mahe"),
  city(1, "MDG", "Antananarivo", "Antananarivo", -18.915, 47.515, "Indian/Antananarivo"),
  city(2, "SOM", "Mogadishu", "Mogadischu", 2.069, 45.365, "Africa/Mogadishu"),
  city(3, "COM", "Moroni", "Moroni", -11.704, 43.24, "Indian/Comoro"),
  city(3, "DJI", "Djibouti", "Dschibuti", 11.595, 43.148, "Africa/Djibouti"),
  city(2, "TZA", "Zanzibar City", "Sansibar-Stadt", -6.16, 39.2, "Africa/Dar_es_Salaam"),
  city(2, "ETH", "Addis Ababa", "Addis Abeba", 9.035, 38.698, "Africa/Addis_Ababa"),
  city(2, "SDN", "Khartoum", "Khartum", 15.59, 32.532, "Africa/Khartoum"),
  city(3, "ZAF", "Johannesburg", "Johannesburg", -26.168, 28.028, "Africa/Johannesburg"),
  city(3, "NAM", "Windhoek", "Windhuk", -22.57, 17.084, "Africa/Windhoek"),
  city(2, "COD", "Kinshasa", "Kinshasa", -4.328, 15.313, "Africa/Kinshasa"),
  city(3, "TCD", "N’Djamena", "N’Djamena", 12.115, 15.047, "Africa/Ndjamena"),
  city(2, "LBY", "Tripoli", "Tripolis", 32.893, 13.18, "Africa/Tripoli"),
  city(1, "TUN", "Tunis", "Tunis", 36.803, 10.18, "Africa/Tunis"),
  city(3, "NGA", "Kano", "Kano", 12.002, 8.518, "Africa/Lagos"),
  city(1, "DZA", "Algiers", "Algier", 36.765, 3.049, "Africa/Algiers"),
  city(3, "NER", "Niamey", "Niamey", 13.519, 2.115, "Africa/Niamey"),
  city(2, "GHA", "Accra", "Accra", 5.552, -0.219, "Africa/Accra"),
  city(3, "MLI", "Bamako", "Bamako", 12.652, -8.002, "Africa/Bamako"),
  city(1, "MAR", "Casablanca", "Casablanca", 33.602, -7.618, "Africa/Casablanca"),
  city(3, "MAR", "Rabat", "Rabat", 34.025, -6.836, "Africa/Casablanca"),
  city(3, "SLE", "Freetown", "Freetown", 8.472, -13.236, "Africa/Freetown"),
  city(2, "MRT", "Nouakchott", "Nouakchott", 18.086, -15.975, "Africa/Nouakchott"),
  // Europe
  city(3, "RUS", "Kazan", "Kasan", 55.752, 49.124, "Europe/Moscow"),
  city(2, "UKR", "Kyiv", "Kiew", 50.435, 30.515, "Europe/Kiev"),
  city(2, "FIN", "Helsinki", "Helsinki", 60.178, 24.932, "Europe/Helsinki"),
  city(3, "MKD", "Skopje", "Skopje", 42, 21.433, "Europe/Skopje"),
  city(3, "ALB", "Tirana", "Tirana", 41.328, 19.819, "Europe/Tirane"),
  city(1, "BIH", "Sarajevo", "Sarajevo", 43.85, 18.383, "Europe/Sarajevo"),
  city(3, "NOR", "Tromsø", "Tromsø", 69.635, 18.992, "Europe/Oslo"),
  city(2, "AUT", "Vienna", "Wien", 48.202, 16.365, "Europe/Vienna"),
  city(1, "ITA", "Rome", "Rom", 41.898, 12.481, "Europe/Rome"),
  city(3, "DEU", "Frankfurt", "Frankfurt am Main", 50.1, 8.675, "Europe/Berlin"),
  city(1, "FRA", "Paris", "Paris", 48.869, 2.331, "Europe/Paris"),
  city(2, "PRT", "Lisbon", "Lissabon", 38.725, -9.147, "Europe/Lisbon"),
  // The Americas
  city(1, "BRA", "Recife", "Recife", -8.074, -34.918, "America/Recife"),
  city(2, "BRA", "Brasília", "Brasília", -15.781, -47.918, "America/Sao_Paulo"),
  city(3, "SUR", "Paramaribo", "Paramaribo", 5.835, -55.167, "America/Paramaribo"),
  city(2, "URY", "Montevideo", "Montevideo", -34.856, -56.173, "America/Montevideo"),
  city(2, "BRA", "Manaus", "Manaus", -3.098, -60.002, "America/Manaus"),
  city(3, "TTO", "Port of Spain", "Port of Spain", 10.652, -61.517, "America/Port_of_Spain"),
  city(3, "CAN", "Halifax", "Halifax", 44.65, -63.6, "America/Halifax"),
  city(3, "ARG", "Ushuaia", "Ushuaia", -54.79, -68.31, "America/Argentina/Ushuaia"),
  city(1, "CHL", "Santiago", "Santiago de Chile", -33.448, -70.669, "America/Santiago"),
  city(2, "COL", "Bogotá", "Bogotá", 4.598, -74.085, "America/Bogota"),
  city(3, "JAM", "Kingston", "Kingston", 17.977, -76.767, "America/Jamaica"),
  city(2, "ECU", "Quito", "Quito", -0.213, -78.502, "America/Guayaquil"),
  city(1, "CAN", "Toronto", "Toronto", 43.702, -79.422, "America/Toronto"),
  city(1, "CUB", "Havana", "Havanna", 23.134, -82.366, "America/Havana"),
  city(3, "GTM", "Guatemala City", "Guatemala-Stadt", 14.623, -90.529, "America/Guatemala"),
  city(2, "USA", "Houston", "Houston", 29.822, -95.342, "America/Chicago"),
  city(3, "CAN", "Winnipeg", "Winnipeg", 49.883, -97.166, "America/Winnipeg"),
  city(2, "USA", "Phoenix", "Phoenix", 33.542, -112.072, "America/Phoenix"),
  city(3, "CAN", "Calgary", "Calgary", 51.085, -114.082, "America/Edmonton"),
  city(1, "USA", "San Francisco", "San Francisco", 37.769, -122.417, "America/Los_Angeles"),
  city(3, "CAN", "Whitehorse", "Whitehorse", 60.717, -135.05, "America/Whitehorse"),
  city(3, "USA", "Fairbanks", "Fairbanks", 64.84, -147.72, "America/Anchorage"),
  city(1, "FRA", "Papeete", "Papeete", -17.535, -149.57, "Pacific/Tahiti", { en: "Tahiti", de: "Tahiti" }),
  city(3, "USA", "Hilo", "Hilo", 19.72, -155.08, "Pacific/Honolulu"),
  city(2, "USA", "Pago Pago", "Pago Pago", -14.28, -170.7, "Pacific/Pago_Pago", { en: "American Samoa", de: "Amerikanisch-Samoa" }),
];

/** Cities of the New Year game that are easier or harder to place here than there. */
const TIERS: Record<string, 1 | 2 | 3> = {
  Kiritimati: 1, Suva: 1, "Port Moresby": 1, Perth: 1, Manila: 1, Jakarta: 1, Dhaka: 1, Karachi: 1, Kabul: 2, Tashkent: 2, Tehran: 2, Nairobi: 1, Istanbul: 1, Lagos: 1, Dakar: 1, "Reykjavík": 1,
  Caracas: 1, "La Paz": 1, Denver: 1, Vancouver: 1, Anchorage: 1,
};

export const SUNSET_CITIES: SunsetCity[] = [...ZONE_CITIES.map((c): SunsetCity => ({ ...c, tier: TIERS[c.en] ?? c.tier })), ...MORE_CITIES];

export const cityName = (c: SunsetCity, locale: Locale) => c[locale];
export function landName(c: SunsetCity, locale: Locale): string {
  const country = getCountryByCca3(c.cca3);
  return c.land?.[locale] ?? (country ? countryName(country, locale) : "");
}
/** Territories have no flag of their own on this site. */
export const cityFlag = (c: SunsetCity) => (c.land ? undefined : getCountryByCca3(c.cca3)?.flag);
