import { wrapLng } from "@/components/globe/math";
import type { SunsetCity } from "./cities";
import { isTrap, type SunsetRound } from "./run";
import { sunAt, sunsetOn, type Day } from "./sun";

/** Why the answer is right, worked out from the same numbers as the sunset line. */
export type Why =
  /** `other` lies further west, so its evening comes later. */
  | { kind: "west"; other: SunsetCity; minutes: number }
  /** The map alone would mislead: towards one pole the sun sets later at this time of year. */
  | { kind: "latitude"; other: SunsetCity; /** East of the right city, or on nearly the same meridian. */ side: "east" | "same"; later: "north" | "south" }
  /** Another time of year at the same place. */
  | { kind: "season"; month: 6 | 12; at: number; later: boolean }
  | { kind: "equator" };

const MINUTE = 60_000;

function compare({ answer, at }: SunsetRound, other: SunsetCity, day: Day): Why {
  const minutes = Math.round(((sunsetOn(other, day) ?? at) - at) / MINUTE), east = wrapLng(other.lng - answer.lng);
  if (east < -1.5) return { kind: "west", other, minutes };
  return { kind: "latitude", other, side: isTrap(answer, other) ? "east" : "same", later: sunAt(at).lat > 0 ? "north" : "south" };
}

/** Minutes past noon on the clock of a place; sunsets after midnight count on. */
function clock(zone: string, at: number): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return ((get("hour") + 12) % 24) * 60 + get("minute");
}

/** The sun at the other end of the year. */
function season({ answer, at }: SunsetRound, day: Day): Why {
  if (Math.abs(answer.lat) < 9) return { kind: "equator" };
  const now = clock(answer.zone, at);
  const ends = ([6, 12] as const).flatMap((month) => {
    const then = sunsetOn(answer, { year: day.year, month, day: 21 });
    return then === null ? [] : [{ kind: "season" as const, month, at: then, later: clock(answer.zone, then) > now, gap: Math.abs(clock(answer.zone, then) - now) }];
  }).sort((a, b) => b.gap - a.gap);
  if (!ends.length) return { kind: "equator" };
  const { kind, month, at: then, later } = ends[0];
  return { kind, month, at: then, later };
}

/** After a wrong pick: why that city has to wait. Otherwise what is worth noticing about the right one. */
export function whyOf(round: SunsetRound, day: Day, picked?: SunsetCity): Why {
  if (picked && picked !== round.answer) return compare(round, picked, day);
  const trap = round.options.find((other) => other !== round.answer && isTrap(round.answer, other));
  return trap ? compare(round, trap, day) : season(round, day);
}
