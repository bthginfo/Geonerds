import { describe, expect, it } from "vitest";
import { lineAt } from "./run";
import { altitudeAt, sunsetOn, SUNSET_ALTITUDE, type Day } from "./sun";

const MINUTE = 60_000;
const DAYS: Day[] = [{ year: 2026, month: 12, day: 30 }, { year: 2027, month: 2, day: 8 }, { year: 2027, month: 6, day: 21 }, { year: 2030, month: 12, day: 26 }, { year: 2040, month: 10, day: 8 }];
/** US Naval Observatory, aa.usno.navy.mil: latitude, longitude, hours from UTC, zone, sunset on each of the days above. */
const PUBLISHED: [string, number, number, number, string, (string | null)[]][] = [
  ["Kiritimati", 1.87, -157.43, 14, "Pacific/Kiritimati", ["18:32", "18:45", "18:38", "18:31", "18:20"]],
  ["Auckland", -36.85, 174.76, 13, "Pacific/Auckland", ["20:43", "20:26", "18:12", "20:42", "19:31"]],
  ["Sydney", -33.87, 151.21, 11, "Australia/Sydney", ["20:09", "19:55", "17:54", "20:08", "19:03"]],
  ["Tokyo", 35.68, 139.69, 9, "Asia/Tokyo", ["16:37", "17:15", "19:00", "16:34", "17:15"]],
  ["Jakarta", -6.21, 106.85, 7, "Asia/Jakarta", ["18:09", "18:17", "17:47", "18:08", "17:46"]],
  ["Mecca", 21.42, 39.83, 3, "Asia/Riyadh", ["17:49", "18:15", "19:06", "17:46", "18:02"]],
  ["Cairo", 30.04, 31.24, 2, "Africa/Cairo", ["17:05", "17:38", "18:59", "17:02", "17:32"]],
  ["Sarajevo", 43.86, 18.41, 1, "Europe/Sarajevo", ["16:17", "17:06", "19:32", "16:14", "17:14"]],
  ["Berlin", 52.52, 13.4, 1, "Europe/Berlin", ["16:01", "17:05", "20:33", "15:57", "17:26"]],
  ["Cape Town", -33.92, 18.42, 2, "Africa/Johannesburg", ["20:00", "19:46", "17:45", "19:59", "18:55"]],
  ["Reykjavík", 64.15, -21.94, 0, "Atlantic/Reykjavik", ["15:39", "17:38", "24:04", "15:34", "18:30"]],
  ["Quito", -0.18, -78.47, -5, "America/Guayaquil", ["18:21", "18:32", "18:19", "18:19", "18:05"]],
  ["New York", 40.71, -74.01, -5, "America/New_York", ["16:38", "17:22", "19:31", "16:35", "17:26"]],
  ["Honolulu", 21.31, -157.86, -10, "Pacific/Honolulu", ["18:00", "18:26", "19:16", "17:58", "18:12"]],
  ["Tromsø", 69.65, 18.96, 1, "Europe/Oslo", [null, "15:08", null, null, "16:32"]],
];

describe("sunset", () => {
  it("matches the published times within two minutes, in every season", () => {
    for (const [name, lat, lng, offset, zone, times] of PUBLISHED) DAYS.forEach((day, i) => {
      const at = sunsetOn({ lat, lng, zone }, day), published = times[i];
      if (published === null) { expect(at, `${name} ${day.month}`).toBeNull(); return; }
      const [hour, minute] = published.split(":").map(Number), expected = Date.UTC(day.year, day.month - 1, day.day, hour - offset, minute);
      expect(Math.abs(at! - expected) / MINUTE, `${name} ${day.year}-${day.month}`).toBeLessThan(2);
    });
  });
  it("agrees with a second source for Ramadan 2027 in Cairo", () => {
    // timeanddate.com
    for (const [day, hour, minute] of [[8, 17, 37], [15, 17, 43], [28, 17, 53]]) {
      const at = sunsetOn({ lat: 30.04, lng: 31.24, zone: "Africa/Cairo" }, { year: 2027, month: 2, day })!;
      expect(Math.abs(at - Date.UTC(2027, 1, day, hour - 2, minute)) / MINUTE).toBeLessThan(2);
    }
  });
  it("is the moment when the sun stands on the horizon and the line crosses the place", () => {
    for (const [name, lat, lng, , zone] of PUBLISHED) for (const day of DAYS) {
      const at = sunsetOn({ lat, lng, zone }, day);
      if (at === null) continue;
      expect(altitudeAt({ lat, lng }, at), name).toBeCloseTo(SUNSET_ALTITUDE, 2);
      expect(Math.abs(lineAt(lat, at)! - lng), name).toBeLessThan(0.02);
    }
  });
});
