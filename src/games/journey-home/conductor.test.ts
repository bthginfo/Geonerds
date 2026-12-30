import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Conductor, type Rolling } from "./conductor";
import type { Journey } from "./generator";
import type { StationId } from "./network";
import { glide, LONGEST_RIDE, planRide, ridePlace } from "./ride";
import { timeBetween } from "./routes";

describe("a ride", () => {
  it("runs forward only, ends exactly and never lasts long", () => {
    for (const halves of [[1], [3, 2, 4], [44], [2, 3, 1, 5, 8, 2, 6]]) for (const rolling of [false, true]) {
      const plan = planRide(halves, rolling);
      expect(plan.ms).toBeLessThanOrEqual(LONGEST_RIDE + 1e-6);
      let before = -1;
      for (let share = 0; share <= 1; share += 0.02) {
        const { leg, part, halves: now } = ridePlace(plan, share * plan.ms);
        expect(leg + part).toBeGreaterThanOrEqual(before - 1e-9);
        expect(part).toBeGreaterThanOrEqual(0);
        expect(now).toBeLessThanOrEqual(halves.reduce((sum, time) => sum + time, 0) + 1e-9);
        before = leg + part;
      }
      expect(ridePlace(plan, plan.ms)).toMatchObject({ leg: halves.length - 1, part: 1, done: true });
    }
    expect(glide(0)).toBe(0);
    expect(glide(1)).toBe(1);
  });
});

describe("the conductor", () => {
  const journey: Journey = { start: "beijing", homes: ["zhengzhou", "changsha", "harbin"], best: 0, bestStations: [], budget: 60 };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (step: (now: number) => void) => setTimeout(() => step(performance.now()), 16));
    vi.stubGlobal("cancelAnimationFrame", (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  function crew(still = false) {
    const seen: StationId[] = [], home: StationId[] = [], stops: StationId[] = [], places: number[] = [], clocks: number[] = [];
    const rolling: Rolling = { stand: () => undefined, track: () => undefined, roll: (leg, part) => places.push(leg + part), clock: (used) => clocks.push(used) };
    const conductor = new Conductor(rolling, { onDepart: () => undefined, onStation: (trip, someone) => { seen.push(trip.at); if (someone) home.push(trip.at); }, onStop: (trip) => stops.push(trip.at) }, still, journey);
    return { conductor, seen, home, stops, places, clocks };
  }

  it("drives the fastest way, stops at homes and lets the clock run", () => {
    const { conductor, seen, home, stops, clocks } = crew();
    expect(conductor.go("changsha")).toBe(true);
    expect(conductor.busy).toBe(true);
    vi.advanceTimersByTime(9000);
    expect(seen.at(-1)).toBe("changsha");
    expect(home).toEqual(["zhengzhou", "changsha"]);
    expect(stops).toEqual(["changsha"]);
    expect(conductor.trip.used).toBe(timeBetween("beijing", "changsha"));
    expect(clocks.at(-1)).toBe(conductor.trip.used);
    expect([...clocks].sort((a, b) => a - b)).toEqual(clocks);
    expect(conductor.go("changsha")).toBe(false);
  });

  it("takes a new order during the ride, from the next station on", () => {
    const { conductor, seen, stops } = crew();
    conductor.go("wuhan");
    vi.advanceTimersByTime(120);
    const next = conductor.origin;
    expect(conductor.untilOrigin).toBe(timeBetween("beijing", next));
    conductor.go("tianjin");
    vi.advanceTimersByTime(9000);
    expect(seen[0]).toBe(next);
    expect(stops).toEqual(["tianjin"]);
    expect(conductor.trip.used).toBe(timeBetween("beijing", next) + timeBetween(next, "tianjin"));
  });

  it("takes a new order while somebody gets off", () => {
    const { conductor, stops } = crew();
    conductor.go("wuhan");
    vi.advanceTimersByTime(1);
    while (!conductor.trip.home.size) vi.advanceTimersByTime(16);
    conductor.go("xian");
    vi.advanceTimersByTime(9000);
    expect(stops).toEqual(["xian"]);
    expect(conductor.trip.way.filter((id) => id === "wuhan")).toHaveLength(0);
  });

  it("jumps at once for those who want no movement", () => {
    const { conductor, seen, places } = crew(true);
    conductor.go("zhengzhou");
    expect(conductor.trip.at).toBe("zhengzhou");
    expect(places).toHaveLength(0);
    expect(seen.length).toBeGreaterThan(0);
    conductor.go("changsha");
    vi.advanceTimersByTime(2000);
    expect(conductor.trip.at).toBe("changsha");
  });

  it("stands still when everybody is home, and starts afresh", () => {
    const { conductor, home, stops } = crew();
    conductor.go("changsha");
    vi.advanceTimersByTime(9000);
    conductor.go("harbin");
    vi.advanceTimersByTime(12_000);
    expect(home).toHaveLength(3);
    expect(conductor.go("beijing")).toBe(false);
    conductor.begin(journey);
    expect(conductor.trip.used).toBe(0);
    conductor.ask(1);
    expect(conductor.trip.used).toBe(1);
    expect(stops.at(-1)).toBe("beijing");
    conductor.go("tianjin");
    conductor.halt();
    vi.advanceTimersByTime(4000);
    expect(conductor.trip.at).toBe("beijing");
  });
});
