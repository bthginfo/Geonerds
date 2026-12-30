/**
 * Where the sun stands and when it sets. The usual equations for this century
 * (Meeus, as in the NOAA solar calculator); the game draws the sunset line with
 * the same numbers, so it crosses a city at the very minute shown for it.
 */

const RAD = Math.PI / 180;
const HOUR = 3_600_000;
/** Refraction lifts the sun by 34′ and its upper edge is 16′ above its centre. */
export const SUNSET_ALTITUDE = -0.833;

const sin = (degrees: number) => Math.sin(degrees * RAD);
const cos = (degrees: number) => Math.cos(degrees * RAD);
/** Folded into [-180, 180). */
const wrap = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

export interface Day { year: number; /** 1 to 12. */ month: number; day: number }
export interface Spot { lat: number; lng: number }

/** The place on Earth where the sun is straight overhead at an instant. */
export function sunAt(ms: number): Spot {
  const days = ms / 864e5 - 10957.5, t = days / 36525;
  const mean = 280.46646 + t * (36000.76983 + t * 0.0003032), anomaly = 357.52911 + t * (35999.05029 - t * 0.0001537);
  const center = sin(anomaly) * (1.914602 - t * (0.004817 + t * 0.000014)) + sin(2 * anomaly) * (0.019993 - t * 0.000101) + sin(3 * anomaly) * 0.000289;
  const node = 125.04 - 1934.136 * t, along = mean + center - 0.00569 - 0.00478 * sin(node);
  const tilt = 23.4392911 - t * 0.0130042 + 0.00256 * cos(node);
  const ascension = Math.atan2(cos(tilt) * sin(along), cos(along)) / RAD, sidereal = 280.46061837 + 360.98564736629 * days + 0.000387933 * t * t;
  return { lat: Math.asin(sin(tilt) * sin(along)) / RAD, lng: wrap(ascension - sidereal) };
}

/** Height of the sun above the horizon in degrees, without refraction. */
export function altitudeAt({ lat, lng }: Spot, ms: number): number {
  const sun = sunAt(ms);
  return Math.asin(sin(lat) * sin(sun.lat) + cos(lat) * cos(sun.lat) * cos(lng - sun.lng)) / RAD;
}

const formats = new Map<string, Intl.DateTimeFormat>();
function calendar(zone: string): Intl.DateTimeFormat {
  let format = formats.get(zone);
  if (!format) formats.set(zone, format = new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }));
  return format;
}
/** The calendar day in a time zone, as the days since 1970. */
function dayNumber(zone: string, ms: number): number {
  const parts = calendar(zone).formatToParts(ms), get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day")) / 864e5;
}

/** The instant near `ms` at which the sun stands due south or north of a place. */
function noonNear(lng: number, ms: number): number {
  let at = ms;
  for (let i = 0; i < 3; i++) at += (wrap(sunAt(at).lng - lng) / 15) * HOUR;
  return at;
}

/**
 * The sunset that ends a calendar day at a place, in milliseconds since 1970.
 * Null where the sun does not set or does not rise that day. In northern
 * summers it can fall just after midnight.
 */
export function sunsetOn(place: Spot & { zone: string }, day: Day): number | null {
  const wanted = Date.UTC(day.year, day.month - 1, day.day) / 864e5;
  let noon = noonNear(place.lng, (wanted + 0.5) * 864e5 - (place.lng / 15) * HOUR);
  // East of the date line by longitude, west of it by the clock (Samoa, Kiritimati).
  const off = wanted - dayNumber(place.zone, noon);
  if (off) noon = noonNear(place.lng, noon + off * 864e5);
  let at = noon + 6 * HOUR;
  for (let i = 0; i < 6; i++) {
    const sun = sunAt(at), share = (sin(SUNSET_ALTITUDE) - sin(place.lat) * sin(sun.lat)) / (cos(place.lat) * cos(sun.lat));
    if (Math.abs(share) >= 1) return null;
    at = noon + (Math.acos(share) / RAD / 15) * HOUR;
  }
  return at;
}

/** The calendar day of an instant where the player is. */
export const dayOf = (date: Date): Day => ({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() });

/** Half a sunset line: from the end near one pole to the end near the other, west side in daylight. */
export function sunsetLine(ms: number, steps = 64): Spot[] {
  const sun = sunAt(ms), down = 90 - SUNSET_ALTITUDE;
  return Array.from({ length: steps + 1 }, (_, i) => {
    // Bearing from the point under the sun: north by way of east to south.
    const bearing = (i / steps) * 180;
    const lat = Math.asin(sin(sun.lat) * cos(down) + cos(sun.lat) * sin(down) * cos(bearing)) / RAD;
    const lng = sun.lng + Math.atan2(sin(bearing) * sin(down) * cos(sun.lat), cos(down) - sin(sun.lat) * sin(lat)) / RAD;
    return { lat, lng: wrap(lng) };
  });
}
