import { describe, expect, it } from "vitest";
import { COUNTRIES } from "@/data/countries";
import { comparisonChain, comparisonText, formatMetric, METRICS, metricPool, metricValue, pickFromChain, STRETCH } from "./pairs";

const SEEDS = Array.from({ length: 60 }, (_, index) => `chain-${index}`);
const run = (seed: string, length = 60) => { const deal = comparisonChain(seed); return Array.from({ length }, (_, index) => deal(index)); };

describe("higher or lower", () => {
  it("deals the same chain for the same seed and history", () => {
    expect(run("a").map((entry) => entry.key)).toEqual(run("a").map((entry) => entry.key));
    expect(run("a").map((entry) => entry.key)).not.toEqual(run("b").map((entry) => entry.key));
    const recent = { seen: run("a", 20).map((entry) => entry.key), missed: [] };
    const again = comparisonChain("a", recent);
    const first = new Set(run("a", 20).flatMap((entry) => [entry.a.cca3, entry.b.cca3]));
    // Countries of the last run stay out at first.
    expect([0, 1, 2, 3].filter((index) => first.has(again(index).b.cca3))).toEqual([]);
  });

  it("turns every challenger into the next yardstick and keeps a category for a while", () => {
    for (const seed of SEEDS) {
      const chain = run(seed);
      chain.forEach((entry, index) => {
        if (index) expect(entry.a.cca3).toBe(chain[index - 1].b.cca3);
        expect(entry.metric).toBe(chain[index - (index % STRETCH)].metric);
        if (index && index % STRETCH === 0) expect(entry.metric).not.toBe(chain[index - 1].metric);
        expect(metricPool(entry.metric)).toContain(entry.a);
        expect(metricPool(entry.metric)).toContain(entry.b);
      });
      expect(["population", "area"]).toContain(chain[0].metric);
      expect(new Set(chain.map((entry) => entry.key)).size).toBe(chain.length);
    }
  });

  it("never asks for a coin toss", () => {
    for (const seed of SEEDS) for (const [index, entry] of run(seed).entries()) {
      const from = metricValue(entry.a, entry.metric), to = metricValue(entry.b, entry.metric);
      if (entry.metric === "neighbors") expect(Math.abs(from - to)).toBeGreaterThanOrEqual(index < 10 ? 2 : 1);
      else expect(Math.max(from, to) / Math.min(from, to)).toBeGreaterThanOrEqual(index < 5 ? 1.8 : 1.2);
      expect(formatMetric(from, entry.metric, "de")).not.toBe(formatMetric(to, entry.metric, "de"));
    }
  });

  it("has no answer that is right most of the time", () => {
    const all = SEEDS.flatMap((seed) => run(seed));
    const higher = all.filter((entry) => metricValue(entry.b, entry.metric) > metricValue(entry.a, entry.metric)).length / all.length;
    expect(higher).toBeGreaterThan(0.42);
    expect(higher).toBeLessThan(0.58);
    // Few giveaways like Monaco against Russia.
    const wide = all.filter((entry) => entry.metric !== "neighbors" && Math.max(metricValue(entry.a, entry.metric), metricValue(entry.b, entry.metric)) / Math.min(metricValue(entry.a, entry.metric), metricValue(entry.b, entry.metric)) > 14).length;
    expect(wide / all.length).toBeLessThan(0.04);
  });

  it("finds missed comparisons again by their key", () => {
    const chain = run("again", 40), keys = new Set([chain[3].key, chain[31].key]);
    expect(pickFromChain(comparisonChain("again"), keys).map((entry) => entry.key)).toEqual([chain[3].key, chain[31].key]);
    expect(pickFromChain(comparisonChain("again"), new Set(["area:XXX-YYY"]), 50)).toEqual([]);
  });

  it("writes numbers people can picture", () => {
    expect(formatMetric(1_408_975_000, "population", "de")).toBe("1,41\u00a0Mrd.");
    expect(formatMetric(620_029, "population", "de")).toBe("620.000");
    expect(formatMetric(1_400_000, "area", "de")).toBe("1,4\u00a0Mio.\u00a0km²");
    expect(formatMetric(0.44, "area", "de")).toBe("0,44\u00a0km²");
    expect(formatMetric(4_685_592_577_804, "gdp", "de")).toBe("4,69\u00a0Bio.\u00a0$");
    expect(formatMetric(4_685_592_577_804, "gdp", "en")).toBe("$4.69 trillion");
    expect(formatMetric(56_103, "gdpPerHead", "en")).toBe("$56,100");
    expect(formatMetric(2.2, "density", "de")).toBe("2,2\u00a0pro\u00a0km²");
    expect(formatMetric(9, "neighbors", "de")).toBe("9");
    expect(comparisonText(100, 240, "area", "de")).toBe("2,4-mal so groß");
    expect(comparisonText(3000, 100, "population", "en")).toBe("30 times as many people");
    expect(comparisonText(4, 5, "neighbors", "de")).toBe("1 Nachbar mehr");
  });

  it("has enough countries in every category", () => {
    for (const metric of METRICS) expect(metricPool(metric).length).toBeGreaterThan(metric === "neighbors" ? 110 : COUNTRIES.length - 5);
  });
});
