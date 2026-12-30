import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calendarYear, DOORS, duelDoors, readOpened, saveOpened, streetSlots, unlockedDoors } from "./calendar";

describe("which doors can be opened", () => {
  it("is one more every day of December", () => {
    expect(unlockedDoors(new Date(2027, 11, 1))).toBe(1);
    expect(unlockedDoors(new Date(2027, 11, 9, 23, 59))).toBe(9);
    expect(unlockedDoors(new Date(2027, 11, 24))).toBe(24);
    expect(unlockedDoors(new Date(2027, 11, 30))).toBe(24);
  });
  it("shows the last calendar as a whole until the next one begins", () => {
    expect([calendarYear(new Date(2027, 10, 30)), unlockedDoors(new Date(2027, 10, 30))]).toEqual([2026, 24]);
    expect([calendarYear(new Date(2028, 0, 1)), unlockedDoors(new Date(2028, 0, 1))]).toEqual([2027, 24]);
    expect(calendarYear(new Date(2027, 11, 1))).toBe(2027);
  });
});

describe("the street", () => {
  it.each(["tall", "wide"] as const)("has every number once in the %s street, with 24 at a gate", (street) => {
    for (let i = 0; i < 20; i++) {
      const slots = streetSlots(street, `seed-${i}`);
      expect(slots.map((slot) => slot.door).sort((a, b) => a - b)).toEqual(Array.from({ length: DOORS }, (_, n) => n + 1));
      expect(slots.find((slot) => slot.door === 24)!.place).toBe("gate");
      expect(slots.find((slot) => slot.door === 6)!.place).toBe("gate");
    }
  });
  it("gives a duel six doors", () => { const doors = duelDoors("x"); expect(new Set(doors).size).toBe(6); expect(Math.max(...doors)).toBeLessThan(24); expect(duelDoors("x")).toEqual(doors); });
});

describe("what has been opened", () => {
  const store = new Map<string, string>();
  beforeEach(() => { store.clear(); vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); } }); });
  afterEach(() => { vi.unstubAllGlobals(); });
  it("counts the first opening only", () => {
    saveOpened(2027, 3, { good: true, points: 260 });
    saveOpened(2027, 3, { good: true, points: 300 });
    expect(readOpened(2027)).toEqual({ 3: { good: true, points: 260 } });
    expect(readOpened(2028)).toEqual({});
  });
  it("keeps this calendar and the one before", () => {
    for (const year of [2025, 2026, 2027]) saveOpened(year, 1, { good: false, points: 0 });
    expect(readOpened(2025)).toEqual({});
    expect(Object.keys(readOpened(2026))).toEqual(["1"]);
  });
  it("survives a broken entry", () => {
    store.set("geonerds-advent", "{oops");
    expect(readOpened(2027)).toEqual({});
    store.set("geonerds-advent", JSON.stringify({ 2027: { 99: { good: true, points: 1 }, 2: null, 5: { good: true, points: 100 } } }));
    expect(readOpened(2027)).toEqual({ 5: { good: true, points: 100 } });
  });
});
