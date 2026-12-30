import type { Journey } from "./generator";
import type { StationId } from "./network";
import { fastestWay, lineTime, type Way } from "./routes";

/** One journey under way. Never changed, only replaced. */
export interface Trip {
  journey: Journey;
  at: StationId;
  /** Half hours since departure. */
  used: number;
  /** Every station so far, the first one included. */
  way: readonly StationId[];
  /** When each passenger came home. */
  home: ReadonlyMap<StationId, number>;
}

export const startTrip = (journey: Journey): Trip => ({ journey, at: journey.start, used: 0, way: [journey.start], home: new Map() });
export const aboard = (trip: Trip): StationId[] => trip.journey.homes.filter((id) => !trip.home.has(id));
export const isOver = (trip: Trip): boolean => trip.home.size >= trip.journey.homes.length;
export const isLate = (trip: Trip): boolean => trip.used > trip.journey.budget;
export const inTime = (trip: Trip): number => [...trip.home.values()].filter((time) => time <= trip.journey.budget).length;

/** The fastest way to a city; if several are equally fast, the one past more homes. */
export const planTo = (trip: Trip, target: StationId, from = trip.at): Way => fastestWay(from, target, new Set(aboard(trip)));

/** One line on, to a neighbouring station. Whoever lives there gets off. */
export function passTo(trip: Trip, next: StationId): Trip {
  const used = trip.used + lineTime(trip.at, next), home = trip.journey.homes.includes(next) && !trip.home.has(next) ? new Map(trip.home).set(next, used) : trip.home;
  return { ...trip, at: next, used, way: [...trip.way, next], home };
}

/** Standing still, to ask for the way. */
export const linger = (trip: Trip, halves: number): Trip => ({ ...trip, used: trip.used + halves });
