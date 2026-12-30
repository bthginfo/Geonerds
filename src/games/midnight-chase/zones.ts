import { seededShuffle, createSeededRandom } from "@/lib/random";
import type { Difficulty } from "@/lib/types";

export interface ZoneCity { cca3: string; en: string; de: string; lat: number; lng: number; zone: string; /** 1 = every level, 2 = from medium, 3 = hard only. */ tier: 1 | 2 | 3 }
const z = (tier: 1 | 2 | 3, cca3: string, en: string, de: string, lat: number, lng: number, zone: string): ZoneCity => ({ tier, cca3, en, de, lat, lng, zone });

export const ZONE_CITIES: ZoneCity[] = [
  z(2, "KIR", "Kiritimati", "Kiritimati", 1.87, -157.43, "Pacific/Kiritimati"),
  z(1, "NZL", "Auckland", "Auckland", -36.85, 174.76, "Pacific/Auckland"),
  z(2, "WSM", "Apia", "Apia", -13.83, -171.77, "Pacific/Apia"),
  z(2, "FJI", "Suva", "Suva", -18.14, 178.44, "Pacific/Fiji"),
  z(1, "AUS", "Sydney", "Sydney", -33.87, 151.21, "Australia/Sydney"),
  z(3, "SLB", "Honiara", "Honiara", -9.43, 159.95, "Pacific/Guadalcanal"),
  z(3, "AUS", "Adelaide", "Adelaide", -34.93, 138.6, "Australia/Adelaide"),
  z(2, "AUS", "Brisbane", "Brisbane", -27.47, 153.03, "Australia/Brisbane"),
  z(2, "PNG", "Port Moresby", "Port Moresby", -9.44, 147.18, "Pacific/Port_Moresby"),
  z(1, "JPN", "Tokyo", "Tokio", 35.68, 139.69, "Asia/Tokyo"),
  z(1, "KOR", "Seoul", "Seoul", 37.57, 126.98, "Asia/Seoul"),
  z(1, "CHN", "Beijing", "Peking", 39.9, 116.4, "Asia/Shanghai"),
  z(2, "AUS", "Perth", "Perth", -31.95, 115.86, "Australia/Perth"),
  z(1, "SGP", "Singapore", "Singapur", 1.35, 103.82, "Asia/Singapore"),
  z(2, "PHL", "Manila", "Manila", 14.6, 120.98, "Asia/Manila"),
  z(1, "THA", "Bangkok", "Bangkok", 13.76, 100.5, "Asia/Bangkok"),
  z(2, "IDN", "Jakarta", "Jakarta", -6.21, 106.85, "Asia/Jakarta"),
  z(3, "MMR", "Yangon", "Rangun", 16.87, 96.2, "Asia/Yangon"),
  z(2, "BGD", "Dhaka", "Dhaka", 23.81, 90.41, "Asia/Dhaka"),
  z(3, "NPL", "Kathmandu", "Kathmandu", 27.72, 85.32, "Asia/Kathmandu"),
  z(1, "IND", "New Delhi", "Neu-Delhi", 28.61, 77.21, "Asia/Kolkata"),
  z(2, "PAK", "Karachi", "Karatschi", 24.86, 67.01, "Asia/Karachi"),
  z(3, "UZB", "Tashkent", "Taschkent", 41.3, 69.24, "Asia/Tashkent"),
  z(3, "AFG", "Kabul", "Kabul", 34.53, 69.17, "Asia/Kabul"),
  z(1, "ARE", "Dubai", "Dubai", 25.2, 55.27, "Asia/Dubai"),
  z(3, "GEO", "Tbilisi", "Tiflis", 41.72, 44.79, "Asia/Tbilisi"),
  z(3, "IRN", "Tehran", "Teheran", 35.69, 51.39, "Asia/Tehran"),
  z(1, "RUS", "Moscow", "Moskau", 55.76, 37.62, "Europe/Moscow"),
  z(2, "KEN", "Nairobi", "Nairobi", -1.29, 36.82, "Africa/Nairobi"),
  z(2, "TUR", "Istanbul", "Istanbul", 41.01, 28.98, "Europe/Istanbul"),
  z(1, "GRC", "Athens", "Athen", 37.98, 23.73, "Europe/Athens"),
  z(1, "EGY", "Cairo", "Kairo", 30.04, 31.24, "Africa/Cairo"),
  z(1, "ZAF", "Cape Town", "Kapstadt", -33.92, 18.42, "Africa/Johannesburg"),
  z(1, "DEU", "Berlin", "Berlin", 52.52, 13.4, "Europe/Berlin"),
  z(1, "ESP", "Madrid", "Madrid", 40.42, -3.7, "Europe/Madrid"),
  z(2, "NGA", "Lagos", "Lagos", 6.52, 3.38, "Africa/Lagos"),
  z(1, "GBR", "London", "London", 51.51, -0.13, "Europe/London"),
  z(2, "ISL", "Reykjavík", "Reykjavík", 64.15, -21.94, "Atlantic/Reykjavik"),
  z(2, "SEN", "Dakar", "Dakar", 14.69, -17.45, "Africa/Dakar"),
  z(2, "CPV", "Praia", "Praia", 14.93, -23.51, "Atlantic/Cape_Verde"),
  z(1, "BRA", "Rio de Janeiro", "Rio de Janeiro", -22.91, -43.17, "America/Sao_Paulo"),
  z(1, "ARG", "Buenos Aires", "Buenos Aires", -34.6, -58.38, "America/Argentina/Buenos_Aires"),
  z(3, "CAN", "St. John's", "St. John’s", 47.56, -52.71, "America/St_Johns"),
  z(2, "VEN", "Caracas", "Caracas", 10.48, -66.9, "America/Caracas"),
  z(2, "BOL", "La Paz", "La Paz", -16.49, -68.12, "America/La_Paz"),
  z(1, "USA", "New York", "New York", 40.71, -74.01, "America/New_York"),
  z(1, "PER", "Lima", "Lima", -12.05, -77.04, "America/Lima"),
  z(1, "USA", "Chicago", "Chicago", 41.88, -87.63, "America/Chicago"),
  z(1, "MEX", "Mexico City", "Mexiko-Stadt", 19.43, -99.13, "America/Mexico_City"),
  z(2, "USA", "Denver", "Denver", 39.74, -104.99, "America/Denver"),
  z(1, "USA", "Los Angeles", "Los Angeles", 34.05, -118.24, "America/Los_Angeles"),
  // British Columbia has kept summer time since March 2026. Older devices do not know that yet, but they know Whitehorse, which has had the same time all year since 2020.
  z(2, "CAN", "Vancouver", "Vancouver", 49.28, -123.12, "America/Whitehorse"),
  z(2, "USA", "Anchorage", "Anchorage", 61.22, -149.9, "America/Anchorage"),
  z(1, "USA", "Honolulu", "Honolulu", 21.31, -157.86, "Pacific/Honolulu"),
];

export const CHASE_ROUNDS = 12;

/** Minutes ahead of UTC in a zone at one instant, from the browser's own time zone data. */
export function offsetAt(zone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(at);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return Math.round((Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute")) - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
}

/** Instant at which `year` begins in a zone. */
export function newYearIn(zone: string, year: number): number {
  const utc = Date.UTC(year, 0, 1);
  return utc - offsetAt(zone, new Date(utc)) * 60_000;
}

export interface ChaseRound { answer: ZoneCity; options: ZoneCity[]; at: number }

const RULES: Record<Difficulty, { options: number; tier: number; gap: number; far: number; seconds: number }> = {
  easy: { options: 3, tier: 1, gap: 240, far: Infinity, seconds: 20 },
  medium: { options: 4, tier: 2, gap: 120, far: 540, seconds: 15 },
  hard: { options: 4, tier: 3, gap: 30, far: 240, seconds: 12 },
};
export const chaseSeconds = (difficulty: Difficulty) => RULES[difficulty].seconds;

/** Twelve midnights in the order in which they really happen, from the Pacific to Hawaii. */
export function buildChase(difficulty: Difficulty, seed: string, year: number): ChaseRound[] {
  const rule = RULES[difficulty], random = createSeededRandom(`${seed}:midnight-chase`);
  const pool = ZONE_CITIES.filter((c) => c.tier <= rule.tier).map((c) => ({ city: c, at: newYearIn(c.zone, year) }));
  const moments = [...new Set(pool.map((entry) => entry.at))];
  return seededShuffle(moments, `${seed}:moments`).slice(0, CHASE_ROUNDS).sort((a, b) => a - b).map((at, index) => {
    const here = pool.filter((entry) => entry.at === at), answer = here[Math.floor(random() * here.length)].city;
    const gapOf = (entry: { at: number }) => Math.abs(entry.at - at) / 60_000;
    const others = seededShuffle(pool.filter((entry) => gapOf(entry) >= rule.gap), `${seed}:${index}`);
    const near = others.filter((entry) => gapOf(entry) <= rule.far), picked: ZoneCity[] = [];
    const used = new Set<number>();
    // Every wrong city has its own time, and close ones come first on the harder levels.
    for (const entry of [...near, ...others]) if (picked.length < rule.options - 1 && !used.has(entry.at)) { used.add(entry.at); picked.push(entry.city); }
    return { answer, at, options: seededShuffle([answer, ...picked], `${seed}:${index}:options`) };
  });
}
