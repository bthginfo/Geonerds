import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { neighbors } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { borderLine } from "./atlas";
import { BOARDS, boardKey, type Board } from "./boards";
import { neighboursOn } from "./generator";
import { distanceTo, hit, inside, layoutBoard, readingOrder, toward, type Box, type Layout, type Point } from "./layout";

/** The space for the board on a small phone, the same phone held sideways, a tablet and a desktop. */
const SCREENS: [string, number, number][] = [["phone", 344, 410], ["tall phone", 374, 600], ["phone sideways", 548, 316], ["tablet", 740, 780], ["desktop", 900, 620]];
const lay = (board: Board, width: number, height: number) => layoutBoard(board, width, height, [8, 8, width - 8, height - 8] as Box);
const LAYOUTS = BOARDS.flatMap((board) => SCREENS.map(([name, width, height]) => ({ board, layout: lay(board, width, height), where: `${board.id}, ${name}` })));
const every = (check: (board: Board, layout: Layout, where: string) => void) => { for (const { board, layout, where } of LAYOUTS) check(board, layout, where); };

describe("the boards", { timeout: 60_000 }, () => {
  it("are at least 25 different ones, from every continent with land borders", () => {
    expect(BOARDS.length).toBeGreaterThanOrEqual(25);
    expect(new Set(BOARDS.map((board) => board.id)).size).toBe(BOARDS.length);
    expect(new Set(BOARDS.map(boardKey)).size).toBe(BOARDS.length);
    expect(new Set(BOARDS.map((board) => board.part)).size).toBe(6);
    for (const board of BOARDS) {
      expect(new Set(board.codes).size).toBe(board.codes.length);
      expect(board.codes.length).toBeGreaterThanOrEqual(5);
      expect(board.codes.length).toBeLessThanOrEqual(14);
    }
  });

  it("know only existing countries that hang together", () => {
    for (const board of BOARDS) {
      const neighbours = neighboursOn(board), reached = new Set([0]);
      for (const index of reached) for (const other of neighbours[index]) reached.add(other);
      expect(reached.size, board.id).toBe(board.codes.length);
      for (const code of board.codes) expect(getCountryByCca3(code), code).toBeDefined();
      neighbours.forEach((list, index) => list.forEach((other) => expect(neighbours[other]).toContain(index)));
    }
  });

  it("leave out what is disputed", () => {
    const avoided = ["ISR", "PSE", "SYR", "LBN", "MAR", "ESH", "EGY", "SDN", "SSD", "ERI", "ETH", "DJI", "SOM", "SRB", "UNK", "MNE", "UKR", "RUS", "GEO", "ARM", "AZE", "CYP", "IND", "PAK", "CHN", "TWN", "NPL", "BTN", "PRK", "KOR", "GUY", "SUR", "BLZ"];
    for (const board of BOARDS) {
      expect(board.codes.filter((code) => avoided.includes(code)), board.id).toEqual([]);
      for (const [a, b] of [["MWI", "TZA"], ["BWA", "ZMB"], ["NAM", "ZWE"], ["AGO", "COG"], ["HRV", "MNE"]]) expect(board.codes.includes(a) && board.codes.includes(b), `${board.id}: ${a} ${b}`).toBe(false);
    }
  });

  it("agree with the map of Natural Earth: neighbours touch, all others do not", () => {
    const world = JSON.parse(readFileSync(resolve(process.cwd(), "public/geo/countries-50m.json"), "utf8")) as Topology<{ countries: GeometryCollection }>;
    const shapes = world.objects.countries.geometries, touching = neighbors(shapes);
    const place = (code: string) => shapes.findIndex((shape) => String(shape.id) === String(getCountryByCca3(code)?.ccn3));
    for (const board of BOARDS) {
      const neighbours = neighboursOn(board);
      board.codes.forEach((a, i) => board.codes.forEach((b, j) => {
        if (i >= j) return;
        const listed = neighbours[i].includes(j);
        expect(touching[place(a)].includes(place(b)), `${a} and ${b} in public/geo`).toBe(listed);
        expect(borderLine(a, b).coordinates.length > 0, `${a} and ${b} in map.json`).toBe(listed);
      }));
    }
  });
});

describe("the picture", { timeout: 60_000 }, () => {
  it("shows a stretch of every common border on every screen", () => {
    /** Small countries on a coast with a single neighbour, where nobody doubts that they touch it. */
    const plain = new Set(["SAU-QAT"]);
    every((board, layout, where) => {
      expect(layout.borders.length, where).toBe(neighboursOn(board).flat().length / 2);
      for (const { a, b, lines } of layout.borders) {
        const points = lines.flat().filter(([x, y]) => x > 4 && y > 4 && x < layout.width - 4 && y < layout.height - 4);
        const length = Math.max(0, ...points.map(([x, y]) => Math.hypot(x - points[0][0], y - points[0][1])));
        const pair = `${board.codes[a]}-${board.codes[b]}`;
        expect(length, `${where}: ${pair}`).toBeGreaterThan(plain.has(pair) ? 5 : 6);
      }
    });
  });

  it("keeps countries apart that are not neighbours, even on a small phone", () => {
    for (const { board, layout, where } of LAYOUTS.filter((item) => item.where.endsWith(", phone") || item.where.endsWith("sideways"))) {
      const neighbours = neighboursOn(board), seen = ([x, y]: Point) => x > 0 && y > 0 && x < layout.width && y < layout.height;
      const points = layout.spots.map((spot) => spot.rings.flat().filter(seen));
      const reach = points.map((list) => [Math.min(...list.map((p) => p[0])), Math.min(...list.map((p) => p[1])), Math.max(...list.map((p) => p[0])), Math.max(...list.map((p) => p[1]))]);
      layout.spots.forEach((spot, i) => layout.spots.forEach((other, j) => {
        if (i === j || neighbours[i].includes(j)) return;
        const near = points[i].filter(([x, y]) => x > reach[j][0] - 4 && y > reach[j][1] - 4 && x < reach[j][2] + 4 && y < reach[j][3] + 4);
        for (const [x, y] of near) expect(distanceTo(other.rings, x, y) > 2.8, `${where}: ${spot.code} and ${other.code}`).toBe(true);
      }));
    }
  });

  it("puts every lamp into its own country, inside the free space and apart from the others", () => {
    every((board, layout, where) => {
      layout.spots.forEach(({ code, rings, lamp: [x, y], room }, index) => {
        expect(inside(rings, x, y), `${where}: ${code}`).toBe(true);
        expect(room, `${where}: ${code}`).toBeGreaterThan(1.8);
        expect(x > 10 && y > 10 && x < layout.width - 10 && y < layout.height - 10, `${where}: ${code}`).toBe(true);
        for (const other of layout.spots.slice(index + 1)) expect(Math.hypot(x - other.lamp[0], y - other.lamp[1]), `${where}: ${code} and ${other.code}`).toBeGreaterThan(28);
      });
    });
  });

  it("finds the country meant by a tap, also with a finger's width of error", () => {
    every((board, layout, where) => {
      layout.spots.forEach(({ code, lamp: [x, y] }, index) => {
        expect(hit(layout, x, y), `${where}: ${code}`).toBe(index);
        for (const [dx, dy] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) expect(hit(layout, x + dx, y + dy), `${where}: ${code} ${dx} ${dy}`).toBe(index);
      });
    });
    const arabia = lay(BOARDS.find((board) => board.id === "arabia")!, 360, 420), qatar = arabia.spots.findIndex((spot) => spot.code === "QAT");
    expect(hit(arabia, arabia.spots[qatar].lamp[0] + 14, arabia.spots[qatar].lamp[1] - 14)).toBe(qatar);
    expect(hit(arabia, 356, 412)).toBeNull();
  });

  it("can be walked with the arrow keys and the Tab key", () => {
    const sides: Point[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    every((board, layout, where) => {
      const neighbours = neighboursOn(board), reached = new Set([0]);
      for (const from of reached) for (const side of sides) { const next = toward(layout, from, side, neighbours[from]); if (next !== null) reached.add(next); }
      expect(reached.size, where).toBe(board.codes.length);
      expect([...readingOrder(layout)].sort((a, b) => a - b)).toEqual(board.codes.map((_, index) => index));
    });
  });
});
