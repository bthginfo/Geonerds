import { describe, expect, it } from "vitest";
import { buildDuel, type DuelAnswer } from "./engine";
import { checkWords, qrCode, qrPath } from "./qr";
import { freshSeed, keepQuestions, practiceDeck, questionKey, reviewOf, tally } from "./tally";

const questions = buildDuel("tally");
const right = (i: number, ms = 2000): DuelAnswer => [questions[i].correct, ms];
const wrong = (i: number): DuelAnswer => [(questions[i].correct + 1) % 4, 3000];

describe("a finished duel", () => {
  const duel = { questions, mine: [right(0), wrong(1), right(2), right(3), [-1, 10_000] as DuelAnswer], theirs: [wrong(0), right(1), wrong(2), wrong(3), right(4)], outcome: "win" as const, rivalLeft: false, rivalKind: "medium" as const };

  it("adds up points, bonus and the best streak", () => {
    expect(tally(duel)).toMatchObject({ points: 3 * 140, bonus: 300, score: 720, correct: 3, total: 5, bestStreak: 2, hits: [0, 2, 3].map((i) => questions[i].answer) });
  });

  it("pays no bonus when the rival leaves at once", () => {
    expect(tally({ ...duel, mine: duel.mine.slice(0, 2), theirs: duel.theirs.slice(0, 2), rivalLeft: true }).bonus).toBe(0);
  });

  it("lists every question with what was picked", () => {
    const list = reviewOf(duel, "de");
    expect(list.map((item) => item.good)).toEqual([true, false, true, true, false]);
    expect(list[0]).toMatchObject({ key: questionKey(questions[0]), picked: undefined });
    expect(list[0].subject).toMatch(/, 2,0 Sekunden$/);
    expect(list[1].picked).toBeTruthy();
    expect(list[4].picked).toBe("keine");
  });
});

describe("practice and repeats", () => {
  it("asks the missed questions again with the same countries in another order", () => {
    keepQuestions(questions);
    const [question] = practiceDeck(new Set([questionKey(questions[3]), "flag:XXX"]), (list) => [...list].reverse());
    expect(question.options).toEqual([...questions[3].options].reverse());
    expect(question.options[question.correct]).toBe(questions[3].answer);
    expect(practiceDeck(new Set(["flag:XXX"]), (list) => [...list])).toEqual([]);
  });

  it("picks the deal with the fewest known questions", () => {
    const seen = buildDuel("one").map(questionKey), deals = ["one", "one", "two", "one"];
    let next = 0;
    expect(freshSeed(seen, () => deals[next++ % deals.length], 4)).toBe("two");
    expect(freshSeed([], () => "one", 3)).toBe("one");
  });
});

describe("the QR code of a room", () => {
  // This very pattern was read back correctly by an independent decoder.
  const CHECKED = "8tizr3 4j2o1t 6hg6sd 6gsfa5 6gvdct 4jc7y9 8tz2pr zoxs 7bodpy 4hc2q1 21iry6 33tpfa 2q2rwr 4czpgg 5tlkun 7n01sq 5i3qma 3t8lm1 52bfjn 1kzf5v 5orfn8 123h3 8ttumq 4iw2la 6ggs1d 6hbmgs 6gn0v1 4jdafm 8ttqnu";

  it("matches a pattern that a camera can read", () => {
    const code = qrCode("https://geo-nerds.com/play/speed-duel?room=ABCDE")!;
    expect(code.map((row) => parseInt(row.map(Number).join(""), 2).toString(36)).join(" ")).toBe(CHECKED);
    expect(qrPath(code)).toMatch(/^M0 0h7v1h-7z/);
  });

  it("grows with the text and refuses what does not fit", () => {
    expect(qrCode("A")).toHaveLength(21);
    expect(qrCode("x".repeat(106))).toHaveLength(37);
    expect(qrCode("x".repeat(107))).toBeNull();
  });

  it("computes the check words of the standard's example", () => {
    expect(checkWords([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });
});
