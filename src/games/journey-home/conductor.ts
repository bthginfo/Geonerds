import type { Journey } from "./generator";
import type { StationId } from "./network";
import { planRide, ridePlace, type RidePlan } from "./ride";
import { lineTime } from "./routes";
import { aboard, isOver, linger, passTo, planTo, startTrip, type Trip } from "./trip";

/** What the conductor moves on the screen. Called on every frame, so it must not touch React. */
export interface Rolling {
  /** Puts the train down at a station, on the line it came by. A home has a lantern that the train must not hide. */
  stand(at: StationId, from: StationId | undefined, home: boolean): void;
  /** Lays the track for the next ride. */
  track(stations: readonly StationId[], home: boolean): void;
  /** So far along one line of it. */
  roll(leg: number, part: number): void;
  /** The clock runs with the train. */
  clock(halves: number): void;
}
export interface ConductorEvents {
  onDepart(target: StationId): void;
  /** At every station the train reaches or passes. */
  onStation(trip: Trip, someoneHome: boolean): void;
  /** Standing, ready for the next order. */
  onStop(trip: Trip): void;
}

/** How long the train waits while somebody is welcomed at home. */
export const WELCOME = 520;

/**
 * Drives the train: takes a destination, runs the ride frame by frame and
 * reports every station. A new destination during the ride counts from the next
 * station on, for a train cannot turn around between two stations.
 */
export class Conductor {
  trip: Trip;
  private target: StationId | null = null;
  private turned = false;
  private ride: { plan: RidePlan; stations: readonly StationId[]; passed: number; since: number } | null = null;
  private frame = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly rolling: Rolling, private readonly events: ConductorEvents, private readonly still: boolean, journey: Journey) {
    this.trip = startTrip(journey);
  }

  begin(journey: Journey) {
    this.halt();
    this.trip = startTrip(journey);
    this.settle();
  }
  /** On the way, or about to go on after a welcome. */
  get busy(): boolean { return this.target !== null; }
  /** Where a new way would start: here, or at the next station. */
  get origin(): StationId { return this.ride ? this.ride.stations[this.ride.passed + 1] : this.trip.at; }
  /** Half hours until the train is there. */
  get untilOrigin(): number { return this.ride ? lineTime(this.trip.at, this.origin) : 0; }

  /** Takes a new destination. False if there is nothing to do. */
  go(target: StationId): boolean {
    if (isOver(this.trip) || (target === this.origin && !this.busy)) return false;
    const under = this.busy;
    this.target = target;
    this.events.onDepart(target);
    if (this.ride) this.turned = true;
    else if (!under) this.leave(false);
    return true;
  }
  /** Asks a passenger for the way, which takes a while. Only when standing. */
  ask(halves: number) {
    this.trip = linger(this.trip, halves);
    this.rolling.clock(this.trip.used);
    this.events.onStop(this.trip);
  }
  halt() {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.timer);
    this.ride = null;
    this.target = null;
    this.turned = false;
  }
  /** Draws the train where it is, for instance after a change of size. */
  settle() {
    const { at, way } = this.trip;
    if (this.ride) this.lay(this.ride.stations); else this.rolling.stand(at, way[way.length - 2], this.isHome(at));
    this.rolling.clock(this.trip.used);
  }

  private isHome(id: StationId): boolean { return this.trip.journey.homes.includes(id); }
  private lay(stations: readonly StationId[]) { this.rolling.track(stations, this.isHome(stations[stations.length - 1])); }
  /** Off to the destination, but only as far as the next home. */
  private leave(rolling: boolean) {
    if (!this.target || this.trip.at === this.target) { this.stop(); return; }
    const { stations } = planTo(this.trip, this.target), waiting = new Set(aboard(this.trip)), home = stations.findIndex((id, i) => i > 0 && waiting.has(id));
    const part = home > 0 ? stations.slice(0, home + 1) : stations;
    if (this.still) {
      for (const id of part.slice(1)) this.pass(id);
      this.settle();
      this.arrive();
      return;
    }
    this.ride = { plan: planRide(part.slice(1).map((id, i) => lineTime(part[i], id)), rolling), stations: part, passed: 0, since: performance.now() };
    this.lay(part);
    this.frame = requestAnimationFrame(this.step);
  }
  private readonly step = (now: number) => {
    const ride = this.ride;
    if (!ride) return;
    const { leg, part, done } = ridePlace(ride.plan, now - ride.since), reached = done ? ride.stations.length - 1 : leg;
    while (ride.passed < reached) {
      this.pass(ride.stations[++ride.passed]);
      if (!this.turned || done) continue;
      // The player has thought of something else: from here on it goes another way.
      this.turned = false;
      this.ride = null;
      this.rolling.roll(ride.passed - 1, 1);
      this.leave(true);
      return;
    }
    this.rolling.roll(leg, part);
    if (done) { this.ride = null; this.turned = false; this.rolling.clock(this.trip.used); this.arrive(); return; }
    this.rolling.clock(this.trip.used + part * ride.plan.legs[leg].halves);
    this.frame = requestAnimationFrame(this.step);
  };
  private pass(id: StationId) {
    const before = this.trip.home.size;
    this.trip = passTo(this.trip, id);
    this.events.onStation(this.trip, this.trip.home.size > before);
  }
  /** At a home or at the destination. */
  private arrive() {
    if (this.trip.at === this.target || isOver(this.trip)) this.stop();
    else if (this.trip.home.has(this.trip.at)) this.timer = setTimeout(() => this.leave(false), WELCOME);
    else this.leave(false);
  }
  private stop() {
    this.target = null;
    this.events.onStop(this.trip);
  }
}
