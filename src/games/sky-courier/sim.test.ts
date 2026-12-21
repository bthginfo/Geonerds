import { describe, expect, it } from "vitest";
import cities from "@/data/country-cities.json";
import { getCountryByCca3 } from "@/data/countries";
import { distanceKm } from "@/components/globe/math";
import { PLACES } from "@/games/pin/places";
import { createSeededRandom } from "@/lib/random";
import { COURIER_CITIES } from "./cities";
import { botInput, courierPool, CourierSim } from "./sim";

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "");

function play(difficulty: "easy" | "medium" | "hard", seed: string, error: number, boost = false) {
  const sim = new CourierSim(difficulty, seed), random = createSeededRandom(`${seed}:bot`), memory = { off: 0, next: 0 };
  while (sim.phase !== "over" && sim.elapsed < 1200) { sim.update(1 / 30, botInput(sim, memory, error, random, boost)); sim.drain(); }
  return sim;
}

describe("sky courier cities", () => {
  it("matches the source datasets and never repeats", () => {
    expect(new Set(COURIER_CITIES.map((c) => `${c.cca3}:${c.en}`)).size).toBe(COURIER_CITIES.length);
    for (const c of COURIER_CITIES) {
      expect(getCountryByCca3(c.cca3), c.en).toBeTruthy();
      if (c.en === "Singapore") continue;
      const rows = ((cities.countries as Record<string, { n: string; la: number; lo: number }[]>)[c.cca3] ?? []).filter((x) => plain(x.n) === plain(c.en)).map((x) => ({ lat: x.la, lng: x.lo }));
      expect([...rows, ...PLACES.filter((p) => p.en === c.en)].some((s) => distanceKm(s, c) < 1), c.en).toBe(true);
    }
  });
  it("grows with the difficulty", () => {
    expect(courierPool("easy").length).toBeGreaterThan(50);
    expect(courierPool("medium").length).toBeGreaterThan(courierPool("easy").length);
    expect(courierPool("hard")).toHaveLength(COURIER_CITIES.length);
  });
});

describe("sky courier flight", () => {
  it("stays on the sphere and is deterministic", () => {
    const a = play("medium", "same", 30), b = play("medium", "same", 30);
    expect(a.score).toBe(b.score);
    expect(a.deliveries.map((d) => d.city.en)).toEqual(b.deliveries.map((d) => d.city.en));
    expect(Math.hypot(...a.position)).toBeCloseTo(1, 9);
    expect(Math.abs(a.position[0] * a.heading[0] + a.position[1] * a.heading[1] + a.position[2] * a.heading[2])).toBeLessThan(1e-9);
  });
  it("steers right for positive input", () => {
    const sim = new CourierSim("easy", "turn"), before = sim.bearingTo(sim.job.at);
    for (let i = 0; i < 15; i++) sim.update(1 / 60, { steer: 1, boost: false });
    expect(sim.bearingTo(sim.job.at)).toBeLessThan(before);
  });
  it("ends without input and counts skipped jobs", () => {
    const sim = new CourierSim("hard", "idle");
    sim.skip();
    while (sim.phase !== "over") sim.update(1 / 30, { steer: 1, boost: false });
    expect(sim.elapsed).toBeLessThan(60);
    expect(sim.failed).toHaveLength(1);
  });
  it("gives runs of a few minutes", () => {
    const report: string[] = [], n = process.env.SIM_REPORT ? 40 : 10;
    for (const difficulty of ["easy", "medium", "hard"] as const) for (const [name, error, boost] of [["perfect", 0, false], ["boosting", 0, true], ["good", 35, false], ["average", 75, false], ["lost", 130, false]] as const) {
      const runs = Array.from({ length: n }, (_, i) => play(difficulty, `run-${i}`, error, boost));
      const times = runs.map((r) => r.elapsed).sort((a, b) => a - b), median = times[n / 2];
      report.push(`${difficulty} ${name}: median ${median.toFixed(0)} s (${times[Math.floor(n * 0.05)].toFixed(0)}-${times[Math.floor(n * 0.94)].toFixed(0)}), deliveries ${(runs.reduce((s, r) => s + r.deliveries.length, 0) / n).toFixed(1)}, score ${(runs.reduce((s, r) => s + r.score, 0) / n).toFixed(0)}`);
      if (name === "good" || name === "average") { expect(median).toBeGreaterThan(90); expect(median).toBeLessThan(330); }
      expect(times[n - 1]).toBeLessThan(700);
    }
    if (process.env.SIM_REPORT) process.stdout.write(`${report.join("\n")}\n`);
  }, 60_000);
});
