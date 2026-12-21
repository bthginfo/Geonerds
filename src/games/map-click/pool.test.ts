import { describe, expect, it } from "vitest";
import { poolForDifficulty, REGIONS } from "@/data/countries";
import { mapClickPool, MIN_POOL } from "./pool";

describe("map-click pool", () => {
  it("offers a real run for every region and difficulty", () => {
    for (const difficulty of ["easy", "medium", "hard"] as const) for (const region of REGIONS) {
      const pool = mapClickPool(difficulty, region, () => true);
      expect(pool.length, `${difficulty} ${region}`).toBeGreaterThanOrEqual(MIN_POOL);
      expect(pool.every((country) => country.region === region)).toBe(true);
    }
  });
  it("leaves pools that are large enough untouched (challenge seeds)", () => {
    expect(mapClickPool("easy", undefined, () => true)).toEqual(poolForDifficulty("easy").filter((c) => c.ccn3));
    expect(mapClickPool("medium", "Europe", () => true)).toEqual(poolForDifficulty("medium").filter((c) => c.region === "Europe"));
  });
});
