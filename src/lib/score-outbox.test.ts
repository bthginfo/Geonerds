import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RunResult } from "@/lib/types";

const send = vi.fn();
vi.mock("@/lib/online", () => ({ apiSubmitScore: (run: unknown) => send(run) }));
import { flushScores, readOutbox, submitScore } from "./score-outbox";

const run = (score: number): RunResult => ({ gameId: "flags", difficulty: "easy", score, correct: 1, total: 1, bestStreak: 1, durationMs: 900, createdAt: Date.now() });

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) });
  send.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("score outbox", () => {
  it("keeps a run through an outage and sends it once with the same id", async () => {
    send.mockResolvedValue("retry");
    await submitScore("u1", run(500));
    expect(readOutbox()).toHaveLength(1);
    send.mockResolvedValue("saved");
    await flushScores("u1");
    await flushScores("u1");
    expect(readOutbox()).toHaveLength(0);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0].clientId).toBe(send.mock.calls[1][0].clientId);
  });
  it("drops rejected runs and never sends another account's runs", async () => {
    send.mockResolvedValue("retry");
    await submitScore("u1", run(1));
    send.mockResolvedValue("rejected");
    await flushScores("u2");
    expect(readOutbox()).toHaveLength(1);
    await flushScores("u1");
    expect(readOutbox()).toHaveLength(0);
  });
});
