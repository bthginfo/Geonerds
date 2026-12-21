import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ session: { uid: "u1", name: "Kim" } as { uid: string; name: string } | null, rows: new Map<string, unknown[]>(), otherMs: 0, held: 0 }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/auth", async (original) => ({ ...await original<typeof import("@/lib/auth")>(), getSession: async () => state.session }));
vi.mock("@/lib/ratelimit", () => ({ rateLimit: async () => ({ ok: true, retryAfter: 0 }), clientIp: () => "x" }));
vi.mock("@/lib/db", () => ({
  isDbConfigured: true,
  getDb: async () => async (parts: TemplateStringsArray, ...values: unknown[]) => {
    const text = parts.join("?");
    if (text.includes("SUM(duration_ms)")) return [{ ms: state.otherMs }];
    if (text.includes("COUNT(*)")) return [{ n: state.held }];
    if (text.includes("INSERT INTO gn_scores")) { if (!state.rows.has(values[0] as string)) state.rows.set(values[0] as string, values); return []; }
    throw new Error(text);
  },
}));
import { createRunTicket, verifyRunTicket } from "./auth";
import { startScoreRun, submitScoreRun } from "./score-server";

const T0 = 1_800_000_000_000;
const request = (body: unknown, origin = "https://geo-nerds.com") => new Request("https://geo-nerds.com/api/scores", { method: "POST", headers: { Origin: origin, Host: "geo-nerds.com" }, body: JSON.stringify(body) });
const run = { gameId: "flags", difficulty: "hard", mode: "choice", score: 3000, correct: 10, total: 10, bestStreak: 10, durationMs: 30_000 };
const start = async (gameId = "flags") => (await (await startScoreRun(request({ gameId }))).json()).ticket as string;
const submit = async (body: object) => { const response = await submitScoreRun(request(body)); return { status: response.status, ...await response.json() }; };
const reviews = () => [...state.rows.values()].map((values) => values.at(-1));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(T0);
  Object.assign(state, { session: { uid: "u1", name: "Kim" }, otherMs: 0, held: 0 }); state.rows.clear();
});

describe("online scores", () => {
  it("shows a possible run that began with a ticket, once", async () => {
    const ticket = await start();
    vi.setSystemTime(T0 + 31_000);
    expect(await submit({ ...run, ticket })).toMatchObject({ ok: true, held: false });
    await submit({ ...run, score: 3999, ticket, clientId: "another-client-id" });
    expect(state.rows.size).toBe(1);
    expect(reviews()).toEqual([null]);
  });
  it("accepts a result sent days later, e.g. after playing offline at the end", async () => {
    const ticket = await start();
    vi.setSystemTime(T0 + 10 * 86_400_000);
    expect(await submit({ ...run, ticket })).toMatchObject({ held: false });
  });
  it("holds runs without a ticket, with a foreign, altered or other game's ticket", async () => {
    vi.setSystemTime(T0 + 60_000);
    const [body, signature] = createRunTicket("u1", "flags", T0).split(".");
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), at: 0 })).toString("base64url");
    for (const ticket of [undefined, "x.y", createRunTicket("u2", "flags", T0), createRunTicket("u1", "capitals", T0), `${forged}.${signature}`]) await submit({ ...run, ticket });
    expect(reviews()).toEqual(Array(5).fill("held:no_ticket"));
  });
  it("holds impossible points, invented play time and overlapping hours", async () => {
    let ticket = await start(); vi.setSystemTime(T0 + 31_000);
    await submit({ ...run, score: 9_000_000, ticket });
    ticket = await start(); await submit({ ...run, ticket });
    ticket = await start(); vi.setSystemTime(T0 + 91_000); state.otherMs = 5_000_000; await submit({ ...run, ticket });
    expect(reviews()).toEqual(["held:score", "held:too_long", "held:overlap"]);
  });
  it("refuses strangers, foreign pages, malformed runs and a flooded review list", async () => {
    expect((await submit({ ...run, score: "3000" })).status).toBe(400);
    expect((await submitScoreRun(request(run, "https://evil.example"))).status).toBe(403);
    state.held = 20;
    expect((await submit(run)).status).toBe(422);
    state.session = null;
    expect((await submit(run)).status).toBe(401);
    expect((await startScoreRun(request({ gameId: "flags" }))).status).toBe(401);
    expect(state.rows.size).toBe(0);
  });
  it("lets a ticket expire", () => {
    const ticket = createRunTicket("u1", "flags", T0);
    expect(verifyRunTicket(ticket, "u1", "flags", T0 + 15 * 86_400_000)).not.toBeNull();
    expect(verifyRunTicket(ticket, "u1", "flags", T0 + 17 * 86_400_000)).toBeNull();
  });
});
