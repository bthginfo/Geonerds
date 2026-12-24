import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COUNTRIES, countryName, getCountryByCca3 } from "@/data/countries";
import { indexWorld } from "@/games/jigsaw/region";
import { parseCountries } from "@/lib/geo";
import { generateMinesweeperBoard } from "./generator";
import { boardView, middleCountry, nodeTowards, placeNodes, type BoardNode } from "./layout";
import { propertyValue, sharedText, taskText } from "./property";

const world = indexWorld(parseCountries(JSON.parse(readFileSync("public/geo/countries-50m.json", "utf8"))));

describe("minesweeper map", () => {
  it("shows every country of a board and keeps the coins apart, even on a small phone", () => {
    for (const [width, height] of [[360, 330], [880, 740]]) for (const difficulty of ["easy", "medium", "hard"] as const) for (let seed = 0; seed < 4; seed++) {
      const { codes } = generateMinesweeperBoard(seed * 7919, difficulty);
      const view = boardView(world, codes, { width, height }, { top: 30, right: 34, bottom: 40, left: 34 })!;
      expect(codes.every((code) => view.byId.has(String(getCountryByCca3(code)!.ccn3))), codes.join()).toBe(true);
      const coin = width > 560 ? 54 : 44;
      const labels = new Map(codes.map((code) => [code, { width: Math.min(110, countryName(getCountryByCca3(code)!, "de").length * 7), height: 16 }]));
      const nodes = placeNodes(view, codes, coin, labels);
      for (const [index, { at: [x, y] }] of nodes.entries()) {
        expect(x >= coin / 2 && x <= width - coin / 2 && y >= coin / 2 && y <= height - coin / 2).toBe(true);
        for (const other of nodes.slice(index + 1)) expect(Math.hypot(x - other.at[0], y - other.at[1]), `${codes.join()} ${width}`).toBeGreaterThan(coin * 0.72);
      }
    }
  }, 30_000);

  it("centres the map on the country in the middle", () => {
    expect(middleCountry(["PRT", "ESP", "FRA", "DEU", "POL"])).toBe("FRA");
  });

  it("walks to the nearest coin in the direction of an arrow key", () => {
    const at = (code: string, x: number, y: number): BoardNode => ({ code, at: [x, y], home: [x, y], away: false });
    const nodes = [at("A", 100, 100), at("B", 200, 110), at("C", 130, 220), at("D", 400, 100)];
    expect(nodeTowards(nodes, "A", "ArrowRight")).toBe("B");
    expect(nodeTowards(nodes, "A", "ArrowDown")).toBe("C");
    expect(nodeTowards(nodes, "A", "ArrowUp")).toBeNull();
    expect(nodeTowards(nodes, "D", "ArrowLeft")).toBe("B");
  });
});

describe("minesweeper wording", () => {
  it("hides on medium and hard what easy tells", () => {
    const property = { id: "area-under-150k", family: "area", value: 150_000 } as const;
    expect(taskText(property, 3, "exact", "de")).toBe("Finde die 3 Länder mit weniger als 150.000 km²");
    expect(taskText(property, 3, "family", "de")).toBe("Finde 3 Länder: Es geht um die Fläche");
    expect(taskText(property, 3, "none", "de")).not.toMatch(/Fläche|km/);
    expect(sharedText(property, "de")).toMatch(/150\.000/);
  });

  it("gives a short figure for every country and property", () => {
    const austria = getCountryByCca3("AUT")!;
    expect(propertyValue(austria, { id: "landlocked", family: "terrain" }, "de")).toBe("ohne Küste");
    expect(propertyValue(austria, { id: "population-under-10m", family: "population" }, "de")).toMatch(/^\d,?\d? Mio\.$/);
    expect(propertyValue(austria, { id: "euro", family: "currency" }, "en")).toBe("Euro");
    expect(propertyValue(getCountryByCca3("ZAF")!, { id: "high-latitude", family: "latitude" }, "de")).toMatch(/^\d+° S$/);
    for (const country of COUNTRIES.filter((entry) => entry.independent)) for (const family of ["terrain", "population", "area", "borders", "latitude", "currency"] as const) {
      expect(propertyValue(country, { id: "euro", family }, "de").length, country.cca3).toBeLessThan(22);
    }
  });
});
