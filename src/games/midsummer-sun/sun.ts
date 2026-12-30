/**
 * How long the sun is up, and where it runs. The equations of the NOAA solar
 * calculator (after Meeus), good to a few seconds for this century.
 */

export type SolsticeDay = "june" | "december";

/**
 * Every round is about 21 June (or, on hard, 21 December) of this one year. The
 * length of that day changes by seconds from year to year, but two players of a
 * duel may play in different years, and both must get the same answer.
 */
export const REFERENCE_YEAR = 2027;

/** The whole day in minutes. */
export const FULL_DAY = 1440;

/** Centre of the sun when its upper edge touches the horizon: 34′ of refraction and 16′ of its own radius. */
export const RISING_HEIGHT = -0.833;

const RAD = Math.PI / 180;
const sin = (degrees: number) => Math.sin(degrees * RAD);
const cos = (degrees: number) => Math.cos(degrees * RAD);
const tan = (degrees: number) => Math.tan(degrees * RAD);

/** Days since noon on 1 January 2000 at the start of the day, in UTC. */
const START: Record<SolsticeDay, number> = {
  june: Date.UTC(REFERENCE_YEAR, 5, 21) / 864e5 - 10957.5,
  december: Date.UTC(REFERENCE_YEAR, 11, 21) / 864e5 - 10957.5,
};

/** Declination in degrees and equation of time in minutes. */
export function sunAt(days: number): { declination: number; equation: number } {
  const t = days / 36525;
  const mean = 280.46646 + t * (36000.76983 + t * 0.0003032), anomaly = 357.52911 + t * (35999.05029 - t * 0.0001537);
  const center = sin(anomaly) * (1.914602 - t * (0.004817 + t * 0.000014)) + sin(2 * anomaly) * (0.019993 - t * 0.000101) + sin(3 * anomaly) * 0.000289;
  const node = 125.04 - 1934.136 * t, along = mean + center - 0.00569 - 0.00478 * sin(node);
  const tilt = 23.4392911 - t * 0.0130042 + 0.00256 * cos(node);
  const eccentricity = 0.016708634 - t * 0.000042037, y = tan(tilt / 2) ** 2;
  const equation = y * sin(2 * mean) - 2 * eccentricity * sin(anomaly) + 4 * eccentricity * y * sin(anomaly) * cos(2 * mean)
    - 0.5 * y * y * sin(4 * mean) - 1.25 * eccentricity ** 2 * sin(2 * anomaly);
  return { declination: Math.asin(sin(tilt) * sin(along)) / RAD, equation: (4 * equation) / RAD };
}

/** Half the day as an angle in degrees: 0 where the sun stays down, 180 where it stays up. */
function halfDay(lat: number, declination: number): number {
  const share = (sin(RISING_HEIGHT) - sin(lat) * sin(declination)) / (cos(lat) * cos(declination));
  return share >= 1 ? 0 : share <= -1 ? 180 : Math.acos(share) / RAD;
}

/** From sunrise to sunset in minutes, not rounded. 0 without a sunrise, 1440 without a sunset. */
export function dayLength({ lat, lng }: { lat: number; lng: number }, day: SolsticeDay = "june"): number {
  // At the poles themselves the cosine is a hair above zero, never zero: no division by it.
  const noon = sunAt(START[day] + 0.5 - lng / 360), middle = halfDay(lat, noon.declination);
  if (middle === 0) return 0;
  if (middle === 180) return FULL_DAY;
  /** Minutes in UTC of sunrise (-1) or sunset (1). The sun moves on a little during the day, so the time is found in steps. */
  const crossing = (side: -1 | 1) => {
    let minutes = 720 - 4 * (lng - side * middle) - noon.equation;
    for (let i = 0; i < 4; i++) {
      const sun = sunAt(START[day] + minutes / FULL_DAY);
      minutes = 720 - 4 * (lng - side * halfDay(lat, sun.declination)) - sun.equation;
    }
    return minutes;
  };
  return Math.min(FULL_DAY, Math.max(0, crossing(1) - crossing(-1)));
}

/** Declination at noon UTC of the day, the same for every place in the game. */
export const DECLINATION: Record<SolsticeDay, number> = { june: sunAt(START.june + 0.5).declination, december: sunAt(START.december + 0.5).declination };

/** Height of the sun at noon in degrees, below zero where it stays down. */
export const noonHeight = (lat: number, day: SolsticeDay = "june") => 90 - Math.abs(lat - DECLINATION[day]);

/** Height of the sun at midnight in degrees. */
export const midnightHeight = (lat: number, day: SolsticeDay = "june") => Math.abs(lat + DECLINATION[day]) - 90;

/**
 * Where the noon sun stands. Not simply the hemisphere: on 21 June it is
 * overhead at the Tropic of Cancer, so it stands in the north in Bangkok too.
 */
export const noonSide = (lat: number, day: SolsticeDay = "june"): "south" | "north" => (lat > DECLINATION[day] ? "south" : "north");

/**
 * Which way the sun runs for somebody who looks at it at noon: 1 from left to
 * right (looking south, east on the left), -1 from right to left.
 */
export const runningWay = (lat: number, day: SolsticeDay = "june"): 1 | -1 => (noonSide(lat, day) === "south" ? 1 : -1);

/** Height of the sun in degrees at an hour angle (-180 to 180, 0 at noon). */
export function heightAt(lat: number, hourAngle: number, day: SolsticeDay = "june"): number {
  return Math.asin(sin(lat) * sin(DECLINATION[day]) + cos(lat) * cos(DECLINATION[day]) * cos(hourAngle)) / RAD;
}

/** Hour angle from noon in degrees at which the sun passes a height: 0 where it never gets so high, 180 where it never gets so low. */
export function hourAtHeight(lat: number, height: number, day: SolsticeDay = "june"): number {
  const share = (sin(height) - sin(lat) * sin(DECLINATION[day])) / (cos(lat) * cos(DECLINATION[day]));
  return share >= 1 ? 0 : share <= -1 ? 180 : Math.acos(share) / RAD;
}
