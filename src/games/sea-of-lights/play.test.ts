import { describe, expect, it } from "vitest";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import { createSeededRandom } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { makeRun, type Round } from "./generator";
import { solverFor } from "./lights";
import { FRESH, POINTS, active, askHint, darkAfter, hintFor, pointsFor, restart, tap, tapOn, undo, type Game } from "./play";

const ROUNDS = DIFFICULTIES_FOR_TEST.flatMap((level) => ["a", "b", "c", "d", "e"].flatMap((seed) => makeRun(level, seed)));
const missing = (round: Round, game: Game) => solverFor(round.switches).par(darkAfter(round, game.taps));

/** Somebody who does what every hint says. */
function follow(round: Round, start: Game): Game {
  let game = start;
  for (let step = 0; darkAfter(round, game.taps) && step < 60; step++) {
    game = askHint(game, round);
    expect(game.hint).not.toBeNull();
    game = tapOn(game, game.hint!);
  }
  return game;
}

describe("playing a board", { timeout: 60_000 }, () => {
  it("changes the lamps of a country and its neighbours, in any order", () => {
    for (const round of ROUNDS) {
      const once = tapOn(FRESH, 0), [first, second] = [tapOn(once, 1), tapOn(tapOn(FRESH, 1), 0)];
      expect(darkAfter(round, once.taps)).toBe(round.dark ^ round.switches[0]);
      expect(darkAfter(round, first.taps)).toBe(darkAfter(round, second.taps));
      expect(active(first.taps)).toBe(0b11);
    }
  });

  it("takes a tap back when the same country is tapped again at once", () => {
    expect(tap([2], 2)).toEqual([]);
    expect(tap([2, 1], 2)).toEqual([2, 1, 2]);
    expect(active([2, 1, 2])).toBe(0b10);
  });

  it("can always be taken back or started again, for free", () => {
    const played = tapOn(tapOn(FRESH, 3), 1);
    expect(undo(played)).toMatchObject({ taps: [3], origin: 1, hints: 0 });
    expect(restart(played)).toMatchObject({ taps: [], origin: null, hints: 0 });
    expect(undo(FRESH)).toBe(FRESH);
    expect(restart(FRESH)).toBe(FRESH);
  });

  it("leads by hints alone from the start along a shortest way", () => {
    for (const round of ROUNDS) {
      const game = follow(round, FRESH);
      expect(darkAfter(round, game.taps)).toBe(0);
      expect(game.taps).toHaveLength(round.par);
      expect(game.hints).toBe(round.par);
    }
  });

  it("leads back from any detour, without making it longer than it has to be", () => {
    const random = createSeededRandom("astray");
    for (const round of ROUNDS) for (let game = 0; game < 4; game++) {
      let lost = FRESH;
      for (let step = 0; step < 6; step++) lost = tapOn(lost, Math.floor(random() * round.board.codes.length));
      const least = lost.taps.length + missing(round, lost), end = follow(round, lost);
      expect(darkAfter(round, end.taps)).toBe(0);
      expect(end.taps.length).toBeLessThanOrEqual(least);
    }
  });

  it("asks nothing for a hint that still stands", () => {
    const [round] = ROUNDS, asked = askHint(FRESH, round);
    expect(asked.hints).toBe(1);
    expect(askHint(asked, round)).toBe(asked);
    expect(tapOn(asked, asked.hint!).hint).toBeNull();
    expect(hintFor({ dark: 0, switches: round.switches }, [])).toBeNull();
  });
});

describe("points", { timeout: 60_000 }, () => {
  it("are most for the shortest way, never less than the minimum and never more than the server allows", () => {
    for (const level of DIFFICULTIES_FOR_TEST) {
      const m = DIFFICULTY_MULTIPLIER[level];
      for (let par = 1; par <= 7; par++) {
        expect(pointsFor(par, par, 0, level)).toBe(300 * m);
        for (let used = par; used < 40; used++) for (let hints = 0; hints < 10; hints++) {
          const points = pointsFor(used, par, hints, level);
          expect(Number.isInteger(points)).toBe(true);
          expect(points).toBeGreaterThanOrEqual(POINTS.least * m);
          expect(points).toBeLessThanOrEqual((hints ? 240 : 300) * m);
          expect(pointsFor(used + 1, par, hints, level)).toBeLessThanOrEqual(points);
          expect(pointsFor(used, par, hints + 1, level)).toBeLessThanOrEqual(points);
        }
      }
    }
  });
});
