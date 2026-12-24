import { describe, expect, it } from "vitest";
import { MAX_STROKES, SIGHT, rangeFor, roll, strike } from "./physics";
import { HolePlay, compass, roughKm, type HoleEvent, type Knowledge } from "./play";
import { testCourse } from "./test-course";

const flat = () => 0;
/** Lets a stroke run out; frames come unevenly, as they do on a phone. */
function run(play: HolePlay, frame = (i: number) => 0.004 + (i % 7) * 0.006): HoleEvent[] {
  const events: HoleEvent[] = [];
  for (let i = 0; (play.phase === "roll" || play.phase === "splash") && i < 5000; i++) events.push(...play.step(frame(i)));
  return events;
}
const start = (options: Partial<Parameters<typeof testCourse>[0]> = {}, level: Knowledge = "easy") => { const course = testCourse({ height: flat, fence: true, size: 300, ...options }); return new HolePlay(course, course.holes[0], level); };

describe("a hole", () => {
  it("counts strokes and leaves the ball where it stopped", () => {
    const play = start();
    expect(play.strike(1, 0, 0.6)).toBe(true);
    // Not again while it rolls.
    expect(play.strike(1, 0, 0.6)).toBe(false);
    expect(run(play)).toEqual(["rest"]);
    expect(play).toMatchObject({ strokes: 1, phase: "aim", holed: false });
    expect(play.ball.x - play.tee.x).toBeCloseTo(rangeFor(0.6), -0.5);
    expect(play.longest).toBeCloseTo(play.ball.x - play.tee.x, 6);
  });

  it("ends the same however the frames fall", () => {
    const height = (x: number, y: number) => x * 12 + y * 5, a = start({ height }), b = start({ height }), whole = roll(a.course, strike(a.tee, 0.9, 0.4, rangeFor(0.9)), a.cup);
    a.strike(0.9, 0.4, 0.9); run(a);
    b.strike(0.9, 0.4, 0.9); run(b, () => 0.05);
    expect([a.ball.x, a.ball.y]).toEqual([b.ball.x, b.ball.y]);
    expect([a.ball.x, a.ball.y]).toEqual([whole.x, whole.y]);
  });

  it("takes a penalty stroke for the water and puts the ball back", () => {
    const play = start({ fence: false });
    play.strike(-1, 0, 1);
    expect(run(play)).toEqual(["water", "back"]);
    expect(play).toMatchObject({ strokes: 2, splashes: 1, phase: "aim", longest: 0 });
    expect(play.ball).toMatchObject(play.tee);
    // The next stroke is played from there.
    play.strike(1, 0, 0.3);
    run(play);
    expect(play.strokes).toBe(3);
  });

  it("is over when the ball drops", () => {
    const play = start({ tee: [100, 160], cup: [180, 160] });
    play.strike(1, 0, (84 / 130) ** (1 / 1.35));
    expect(run(play)).toEqual(["cup"]);
    expect(play).toMatchObject({ holed: true, phase: "done", strokes: 1 });
    expect(play.strike(1, 0, 1)).toBe(false);
  });

  it("picks the ball up after eight strokes, also when the last one gets wet", () => {
    const dry = start(), wet = start({ fence: false });
    for (let i = 0; i < MAX_STROKES; i++) { dry.strike(i % 2 ? 1 : -1, 0, 0.1); run(dry); }
    expect(dry).toMatchObject({ phase: "done", strokes: MAX_STROKES, holed: false, flag: true });
    let events: HoleEvent[] = [];
    for (let i = 0; i < 3; i++) { wet.strike(-1, 0, 1); run(wet); }
    wet.strike(1, 0, 0.1); run(wet);
    expect(wet).toMatchObject({ strokes: 7, phase: "aim" });
    wet.strike(-1, 0, 1); events = run(wet);
    expect(events).toEqual(["water", "back", "pickedUp"]);
    expect(wet).toMatchObject({ phase: "done", strokes: MAX_STROKES, holed: false });
  });

  it("shows the flag as each difficulty promises", () => {
    expect(start({}, "easy").flag).toBe(true);
    const medium = start({}, "medium");
    expect(medium.flag).toBe(false);
    medium.strike(0, 1, 0.2);
    expect(medium.flag).toBe(false);
    run(medium);
    expect(medium.flag).toBe(true);
    const hard = start({ tee: [60, 160], cup: [60 + SIGHT + 60, 160] }, "hard");
    hard.strike(1, 0, (30 / 130) ** (1 / 1.35)); run(hard);
    expect(hard).toMatchObject({ flag: false, phase: "aim" });
    hard.strike(1, 0, (45 / 130) ** (1 / 1.35)); run(hard);
    expect(hard.left).toBeLessThan(SIGHT);
    expect(hard.flag).toBe(true);
    // Once seen it stays.
    hard.strike(-1, 0, 0.9); run(hard);
    expect(hard.flag).toBe(true);
  });

  it("uses the par of the difficulty", () => {
    expect((["easy", "medium", "hard"] as const).map((level) => start({}, level).par)).toEqual([3, 4, 5]);
  });

  it("previews part of the way: bent on easy, straight and short otherwise", () => {
    const height = (x: number) => x * 40, easy = start({ height }), hard = start({ height }, "hard"), end = roll(easy.course, strike(easy.tee, 0, 1, rangeFor(1)), null, { every: 1 });
    const length = (path: number[]) => { let sum = 0; for (let i = 2; i < path.length; i += 2) sum += Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]); return sum; };
    const bent = easy.preview(0, 1, 1), straight = hard.preview(0, 1, 1);
    expect(length(bent) / length(end.path)).toBeGreaterThan(0.55);
    expect(length(bent) / length(end.path)).toBeLessThan(0.7);
    expect(bent[bent.length - 2]).toBeLessThan(easy.tee.x - 3);
    expect(straight).toHaveLength(4);
    expect(straight[2]).toBe(hard.tee.x);
    expect(length(straight)).toBeLessThan(length(bent));
  });
});

describe("words for places", () => {
  it("names eight directions with north up", () => {
    expect([[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].map(([x, y]) => compass(x, y))).toEqual(["n", "ne", "e", "se", "s", "sw", "w", "nw"]);
    expect(compass(1, 0.2)).toBe("e");
  });

  it("rounds distances more the longer they are", () => {
    expect([3.4, 17.6, 43, 268, 1234].map(roughKm)).toEqual([3, 18, 45, 270, 1250]);
    expect(roughKm(0.2)).toBe(1);
  });
});
