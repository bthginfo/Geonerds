import { describe, expect, it } from "vitest";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { FRESH, settled, turnPage, type PageAction } from "./play";
import { pointsFor, triesFor } from "./score";

const play = (...actions: PageAction[]) => actions.reduce(turnPage, FRESH);
const miss = (id: string, tries = 3, pranks = 1): PageAction => ({ type: "miss", id, tries, pranks }), hit = (prank = 0): PageAction => ({ type: "hit", prank });

describe("a page", () => {
  it("is done when its prank has been found and has sprung back", () => {
    const found = play(miss("land:FRA"), hit());
    expect(found).toMatchObject({ wrong: 1, checked: ["land:FRA"], caught: [{ prank: 0, wrong: 1 }], busy: 0, given: false });
    expect(settled(found, 1)).toBe(false);
    expect(settled(turnPage(found, { type: "sprung" }), 1)).toBe(true);
  });

  it("shows the solution after the last try", () => {
    const two = play(miss("a"), miss("b"));
    expect(two).toMatchObject({ wrong: 2, given: false, busy: null });
    const three = turnPage(two, miss("c"));
    expect(three).toMatchObject({ wrong: 3, given: true, busy: 0, caught: [] });
    expect(settled(turnPage(three, { type: "sprung" }), 1)).toBe(true);
  });

  it("does not charge twice for the same thing", () => {
    expect(play(miss("a"), miss("a"), miss("a"), miss("a"))).toMatchObject({ wrong: 1, given: false, last: { id: "a", again: true } });
  });

  it("takes no taps while something moves or when it is over", () => {
    const busy = play(hit());
    expect(turnPage(busy, miss("a"))).toBe(busy);
    expect(turnPage(busy, hit(1))).toBe(busy);
    const over = play(miss("a", 1), { type: "sprung" });
    expect(turnPage(over, miss("b"))).toBe(over);
    expect(turnPage(over, { type: "turn" })).toEqual(FRESH);
  });

  it("wants both pranks where there are two", () => {
    const one = play(hit(1), { type: "sprung" });
    expect(settled(one, 2)).toBe(false);
    expect(turnPage(one, hit(1))).toBe(one);
    const both = [miss("a", 3, 2), hit(0), { type: "sprung" } as const].reduce(turnPage, one);
    expect(settled(both, 2)).toBe(true);
    expect(both.caught.map(({ wrong }) => wrong)).toEqual([0, 1]);
    // Given up after one: only the other one is shown.
    const given = [miss("a", 1, 2)].reduce(turnPage, one);
    expect(given).toMatchObject({ given: true, busy: 0, queue: [] });
    const none = play(miss("a", 1, 2));
    expect(none).toMatchObject({ given: true, busy: 0, queue: [1] });
    expect(turnPage(none, { type: "sprung" })).toMatchObject({ busy: 1, queue: [], solved: [0] });
  });
});

describe("points", () => {
  it("never exceed what the leaderboard is told", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) {
      const m = DIFFICULTY_MULTIPLIER[difficulty];
      for (const pranks of [1, 2]) for (let streak = 0; streak < 12; streak++) {
        const tries = triesFor(difficulty, pranks), wrongs = Array.from({ length: tries }, (_, i) => i);
        for (const a of wrongs) for (const b of pranks === 2 ? wrongs.filter((wrong) => wrong >= a) : [a]) {
          const right = pointsFor(pranks === 2 ? [a, b] : [a], pranks, streak, difficulty);
          expect(right).toBeGreaterThanOrEqual(30 * m);
          expect(right).toBeLessThanOrEqual(150 * m);
        }
        expect(pointsFor([], pranks, streak, difficulty)).toBe(0);
        if (pranks === 2) for (const a of wrongs) expect(pointsFor([a], 2, streak, difficulty)).toBeLessThanOrEqual(50 * m);
      }
    }
    expect(pointsFor([0], 1, 9, "easy")).toBe(150);
    expect(pointsFor([1], 1, 0, "medium")).toBe(90);
    expect(pointsFor([0, 2], 2, 0, "hard")).toBe(130);
  });

  it("allows fewer tries on the higher levels", () => {
    expect(DIFFICULTIES_FOR_TEST.map((difficulty) => triesFor(difficulty, 1))).toEqual([3, 2, 2]);
    expect(triesFor("hard", 2)).toBe(3);
  });
});

