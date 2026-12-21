import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MatchRow } from "./speed-duel-server";

/**
 * A tiny in-memory stand-in for the two tables. It understands exactly the
 * statements the server sends, runs transactions one after another (as row
 * locks would) and yields between statements, so interleaved requests are real.
 */
const state = vi.hoisted(() => ({
  configured: true, session: null as { uid: string; name: string } | null, rateOk: true, failDb: false,
  matches: new Map<string, Record<string, unknown>>(), ghosts: [] as Record<string, unknown>[], calls: [] as string[], queue: Promise.resolve() as Promise<unknown>,
}));

const defaults = { b_token: null, b_name: null, b_guest: true, b_seen: 0, a_answers: "[]", b_answers: "[]", a_again: false, b_again: false, q: 0, q_at: 0, winner: null, left_side: null, game: 1, ops: 0 };

function run(text: string, v: unknown[]): unknown[] {
  const m = state.matches;
  const update = (row: Record<string, unknown> | undefined, patch: Record<string, unknown>) => { if (!row) return []; Object.assign(row, patch); return [{ ...row }]; };
  if (text.startsWith("INSERT INTO gn_speed_matches")) {
    const [id, kind, code, seed, a_token, a_name, a_guest, a_seen, created_at, expires_at] = v;
    const row = { ...defaults, id, kind, status: "waiting", code, seed, a_token, a_name, a_guest, a_seen, created_at, expires_at };
    m.set(id as string, row);
    return [{ ...row }];
  }
  if (text.includes("FOR UPDATE SKIP LOCKED")) {
    const [b_token, b_name, b_guest, b_seen, q_at, expires_at, fresh, created, id] = v as [string, string, boolean, number, number, number, number, number, string];
    const seat = [...m.values()].filter((r) => r.status === "waiting" && r.kind === "random" && Number(r.a_seen) > fresh && (Number(r.created_at) < created || (r.created_at === created && String(r.id) < id)))
      .sort((x, y) => Number(x.created_at) - Number(y.created_at) || String(x.id).localeCompare(String(y.id)))[0];
    return update(seat, { status: "active", b_token, b_name, b_guest, b_seen, q: 0, q_at, expires_at });
  }
  if (text.startsWith("SELECT 1 FROM gn_speed_matches")) {
    const [fresh, created, id] = v as [number, number, string];
    return [...m.values()].filter((r) => r.status === "waiting" && r.kind === "random" && Number(r.a_seen) > fresh && (Number(r.created_at) < created || (r.created_at === created && String(r.id) < id))).slice(0, 1);
  }
  if (text.startsWith("DELETE FROM gn_speed_matches WHERE expires_at")) { for (const [id, r] of m) if (Number(r.expires_at) < Number(v[0])) m.delete(id); return []; }
  if (text.startsWith("DELETE FROM gn_speed_matches WHERE id")) { m.delete(v[0] as string); return []; }
  if (text.startsWith("DELETE FROM gn_speed_ghosts")) return [];
  if (text.startsWith("SELECT * FROM gn_speed_matches")) { const r = m.get(v[0] as string); return r ? [{ ...r }] : []; }
  if (text.includes("SET ops = ops + 1")) {
    const r = m.get(v[4] as string), token = v[0];
    if (!r || (r.a_token !== token && r.b_token !== token)) return [];
    return update(r, { ops: Number(r.ops) + 1, ...(r.a_token === token ? { a_seen: v[1] } : { b_seen: v[1] }) });
  }
  if (text.includes("code = NULL")) {
    const [b_token, b_name, b_guest, b_seen, a_seen, q_at, expires_at, code, now, fresh] = v as [string, string, boolean, number, number, number, number, string, number, number];
    const r = [...m.values()].find((row) => row.code === code && row.status === "waiting" && Number(row.expires_at) > now && Number(row.a_seen) > fresh);
    return update(r, { status: "active", code: null, b_token, b_name, b_guest, b_seen, a_seen, q_at, expires_at });
  }
  if (text.includes("SET status = 'solo'")) {
    const r = m.get(v[4] as string);
    return r && r.a_token === v[5] && r.status === "waiting" ? update(r, { status: "solo", a_seen: v[0], q_at: v[1], expires_at: v[2], seed: v[3] ?? r.seed }) : [];
  }
  if (text.includes("SET status = 'done'")) { const r = m.get(v[1] as string); return r && r.a_token === v[2] && r.status === "solo" ? update(r, { status: "done" }) : []; }
  if (text.includes("game = game + 1")) {
    const r = m.get(v[5] as string)!;
    return update(r, { ...defaults, b_token: r.b_token, b_name: r.b_name, b_guest: r.b_guest, status: "active", seed: v[0], q_at: v[1], a_seen: v[2], b_seen: v[3], game: Number(r.game) + 1 });
  }
  if (text.includes("SET a_again")) return update(m.get(v[3] as string), { a_again: v[0], b_again: v[1] });
  if (text.startsWith("UPDATE gn_speed_matches SET status = ?, a_answers")) {
    return update(m.get(v[8] as string), { status: v[0], a_answers: v[1], b_answers: v[2], q: v[3], q_at: v[4], winner: v[5], left_side: v[6], expires_at: v[7] });
  }
  if (text.startsWith("INSERT INTO gn_speed_ghosts")) { const [id, version, seed, name, guest, answers, created_at] = v; state.ghosts.push({ id, version, seed, name, guest, answers, created_at }); return []; }
  if (text.includes("FROM gn_speed_ghosts")) return state.ghosts.filter((g) => !(v[2] as string[]).includes(g.id as string)).slice(0, 1);
  throw new Error(`Unexpected statement: ${text}`);
}
async function fakeSql(parts: TemplateStringsArray, ...values: unknown[]) {
  const text = parts.join("?").replace(/\s+/g, " ").trim();
  state.calls.push(text);
  await Promise.resolve();
  return run(text, values);
}
const sql = Object.assign(fakeSql, {
  begin: <T>(work: (query: typeof fakeSql) => Promise<T>): Promise<T> => {
    const next = state.queue.then(() => work(fakeSql));
    state.queue = next.catch(() => undefined);
    return next;
  },
});
vi.mock("@/lib/db", () => ({ get isDbConfigured() { return state.configured; }, getDb: async () => { if (state.failDb) throw new Error("down"); return sql; } }));
vi.mock("@/lib/auth", () => ({ getSession: async () => state.session }));
vi.mock("@/lib/ratelimit", () => ({ clientIp: () => "127.0.0.1", rateLimit: async () => ({ ok: state.rateOk, retryAfter: 30 }) }));

import { ANSWER_MS, INTRO_MS, REVEAL_MS, buildDuel, type DuelAnswer } from "@/games/speed-duel/engine";
import type { DuelView } from "@/games/speed-duel/protocol";
import { promptFor } from "./speed-duel-prompt";
import { speedDuel } from "./speed-duel-server";

const T0 = 1_800_000_000_000;
interface Reply { ok: boolean; error?: string; configured?: boolean; token: string; match: DuelView; gone?: boolean; solo: { id: string; seed: string; ghost: { name: string; answers: DuelAnswer[] } | null }; saved: string | null }
async function call(body: Record<string, unknown>, origin = "https://geo-nerds.com") {
  const response = await speedDuel(new Request("https://geo-nerds.com/api/speed-duel", { method: "POST", headers: { Origin: origin, Host: "geo-nerds.com" }, body: JSON.stringify(body) }));
  return { status: response.status, data: await response.json() as Reply };
}
const row = (id: string) => state.matches.get(id) as unknown as MatchRow;

async function pair() {
  const a = (await call({ action: "find", v: 2, name: "Anna" })).data;
  const b = (await call({ action: "find", v: 2, name: "Ben" })).data;
  return { id: a.match.id, a: a.token, b: b.token };
}
/** Plays one question for both; `aRight`/`bRight` choose right or wrong answers. */
async function playQuestion(m: { id: string; a: string; b: string }, aRight: boolean, bRight: boolean, ms = 2000) {
  const r = row(m.id), q = buildDuel(r.seed)[r.q];
  vi.setSystemTime(Number(r.q_at) + ms);
  const base = { action: "answer", id: m.id, game: r.game, q: r.q, ms };
  await call({ ...base, token: m.a, choice: aRight ? q.correct : (q.correct + 1) % 4 });
  return call({ ...base, token: m.b, choice: bRight ? q.correct : (q.correct + 1) % 4 });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  Object.assign(state, { configured: true, session: null, rateOk: true, failDb: false, ghosts: [], calls: [], queue: Promise.resolve() });
  state.matches.clear();
});

describe("speed duel access", () => {
  it("reports a missing database so the browser can fall back to GeoBot", async () => {
    state.configured = false;
    expect((await call({ action: "find", v: 2, name: "" })).data).toEqual({ ok: false, configured: false });
    expect(state.calls).toHaveLength(0);
  });
  it("rejects foreign origins, bad input, bad names and too many searches", async () => {
    expect((await call({ action: "find", v: 2, name: "" }, "https://evil.example")).status).toBe(403);
    expect((await call({ action: "nonsense", id: "x", token: "y" })).status).toBe(400);
    expect((await call({ action: "find", v: 2, name: "<b>x</b>" })).status).toBe(422);
    expect((await call({ action: "find", v: 2, name: "x".repeat(2000) })).status).toBe(400);
    state.rateOk = false;
    expect((await call({ action: "find", v: 2, name: "" })).status).toBe(429);
    state.rateOk = true; state.failDb = true;
    expect((await call({ action: "find", v: 2, name: "" })).status).toBe(503);
  });
  it("shows signed-in names as accounts and typed names as guests", async () => {
    expect((await call({ action: "find", v: 2, name: "Kim" })).data.match.me).toEqual({ name: "Kim", guest: true });
    state.session = { uid: "u1", name: "Mara" };
    expect((await call({ action: "create", v: 2, name: "Fake" })).data.match.me).toEqual({ name: "Mara", guest: false });
  });
});

describe("matchmaking", () => {
  it("pairs the second seeker with the first and gives both the same questions", async () => {
    const m = await pair();
    const a = (await call({ action: "poll", id: m.id, token: m.a })).data.match, b = (await call({ action: "poll", id: m.id, token: m.b })).data.match;
    expect(a.status).toBe("active");
    expect(a.asked).toEqual(b.asked);
    expect(a.prompt).toEqual(b.prompt);
    expect(a.qAt).toBe(T0 + INTRO_MS);
    expect([a.rival?.name, b.rival?.name]).toEqual(["Ben", "Anna"]);
  });
  it("lets only one of two simultaneous seekers take a seat", async () => {
    const host = (await call({ action: "find", v: 2, name: "Host" })).data;
    const [x, y] = await Promise.all([call({ action: "find", v: 2, name: "Xi" }), call({ action: "find", v: 2, name: "Yo" })]);
    const inHost = [x, y].filter((r) => r.data.match.id === host.match.id);
    expect(inHost).toHaveLength(1);
    expect([x, y].filter((r) => r.data.match.status === "waiting")).toHaveLength(1);
    // The seat is taken by a single statement that skips rows locked by others.
    expect(state.calls.some((text) => text.startsWith("UPDATE gn_speed_matches SET status = 'active'") && text.includes("FOR UPDATE SKIP LOCKED") && text.endsWith("AND status = 'waiting' RETURNING *"))).toBe(true);
  });
  it("merges two seekers who opened a seat at the same instant", async () => {
    const seat = async (name: string, at: number) => {
      const found = (await call({ action: "find", v: 2, name })).data;
      const r = row(found.match.id);
      // Hide it from the other's first search, as if both had searched at once.
      Object.assign(r, { status: "hidden", created_at: at });
      return { id: r.id, token: found.token };
    };
    const one = await seat("One", T0), two = await seat("Two", T0 + 1);
    for (const s of [one, two]) (row(s.id) as { status: string }).status = "waiting";
    const [a, b] = await Promise.all([call({ action: "poll", ...one }), call({ action: "poll", ...two })]);
    expect(b.data.match).toMatchObject({ id: one.id, status: "active", rival: { name: "One" } });
    expect(state.matches.has(two.id)).toBe(false);
    expect(["waiting", "active"]).toContain(a.data.match.status);
    expect((await call({ action: "poll", ...one })).data.match.rival?.name).toBe("Two");
  });
  it("ignores stale seats and removes expired ones", async () => {
    const old = (await call({ action: "find", v: 2, name: "Gone" })).data;
    vi.setSystemTime(T0 + 6_000);
    expect((await call({ action: "find", v: 2, name: "New" })).data.match.status).toBe("waiting");
    vi.setSystemTime(T0 + 120_000);
    await call({ action: "find", v: 2, name: "Later" });
    expect(state.matches.has(old.match.id)).toBe(false);
  });
  it("opens friend rooms by code, once, and never offers them to strangers", async () => {
    const host = (await call({ action: "create", v: 2, name: "Host" })).data;
    expect(host.match.code).toMatch(/^[A-Z2-9]{5}$/);
    expect((await call({ action: "find", v: 2, name: "Someone" })).data.match.id).not.toBe(host.match.id);
    expect((await call({ action: "join", v: 2, name: "Pal", code: host.match.code!.toLowerCase() })).data.match).toMatchObject({ id: host.match.id, status: "active" });
    expect((await call({ action: "join", v: 2, name: "Third", code: host.match.code })).status).toBe(404);
  });
  it("prefers a live player who arrives while the search gives up", async () => {
    const a = (await call({ action: "find", v: 2, name: "A1" })).data;
    await call({ action: "find", v: 2, name: "B1" });
    const late = (await call({ action: "solo", id: a.match.id, token: a.token, skip: [] })).data;
    expect(late.match).toMatchObject({ status: "active", rival: { name: "B1" } });
  });
});

describe("what a live player may see", () => {
  it("never sends the seed, coming questions or the answer to an open one", async () => {
    const m = await pair(), r = row(m.id), questions = buildDuel(r.seed);
    const text = JSON.stringify((await call({ action: "poll", id: m.id, token: m.a })).data);
    expect(text).not.toContain(r.seed);
    const view = JSON.parse(text).match as DuelView;
    expect(view.asked).toEqual([{ kind: questions[0].kind, options: questions[0].options }]);
    expect(view.prompt).toBeTruthy();
    vi.setSystemTime(Number(r.q_at) + 1500);
    const mine = (await call({ action: "answer", id: m.id, token: m.a, game: 1, q: 0, choice: 0, ms: 1500 })).data.match;
    expect(mine.asked![0].answer).toBe(questions[0].answer);
    // The rival has not answered yet and learns nothing.
    expect((await call({ action: "poll", id: m.id, token: m.b })).data.match.asked![0].answer).toBeUndefined();
    const next = (await call({ action: "answer", id: m.id, token: m.b, game: 1, q: 0, choice: 0, ms: 1500 })).data.match;
    expect(next.asked!.map((q) => q.answer)).toEqual([questions[0].answer, undefined]);
  });
  it("leaves the picture out once the browser has it", async () => {
    const m = await pair();
    expect((await call({ action: "poll", id: m.id, token: m.a, have: 100 })).data.match.prompt).toBeUndefined();
    expect((await call({ action: "poll", id: m.id, token: m.a, have: 200 })).data.match.prompt).toBeTruthy();
  });
  it("draws every question of 60 duels without naming the country", () => {
    for (let i = 0; i < 60; i++) for (const question of buildDuel(`p${i}`)) {
      const prompt = promptFor(question);
      const [value] = Object.values(prompt);
      expect(Object.keys(prompt)).toEqual([question.kind]);
      if (question.kind === "flag") expect((value as string).length).toBeGreaterThan(150);
      if (question.kind === "map") expect((value as { target: string }).target.length).toBeGreaterThan(20);
      expect(value).toBeTruthy();
      if (question.kind !== "capital") expect(JSON.stringify(prompt)).not.toContain(`"${question.answer}"`);
    }
  });
  it("turns away pages from before this protocol", async () => {
    expect((await call({ action: "find", name: "" })).data.error).toBe("outdated");
  });
});

describe("play", () => {
  it("hides an open answer, then settles and moves on", async () => {
    const m = await pair(), r = row(m.id);
    vi.setSystemTime(Number(r.q_at) + 1500);
    await call({ action: "answer", id: m.id, token: m.a, game: 1, q: 0, choice: 2, ms: 1500 });
    const b = (await call({ action: "poll", id: m.id, token: m.b })).data.match;
    expect(b.rivalAnswered).toBe(true);
    expect(b.theirs).toEqual([]);
    const after = (await call({ action: "answer", id: m.id, token: m.b, game: 1, q: 0, choice: 1, ms: 1500 })).data.match;
    expect(after.theirs).toEqual([[2, 1500]]);
    expect(after.q).toBe(1);
    expect(after.qAt).toBe(T0 + INTRO_MS + 1500 + REVEAL_MS);
  });
  it("does not let a cheater answer twice, early, for the rival or faster than the clock allows", async () => {
    const m = await pair(), r = row(m.id), base = { action: "answer", id: m.id, game: 1, q: 0 };
    expect((await call({ ...base, token: m.a, choice: 1, ms: 900 })).data.error).toBe("too_early");
    vi.setSystemTime(Number(r.q_at) + 6000);
    await call({ ...base, token: m.a, choice: 1, ms: 5 });
    expect(JSON.parse(row(m.id).a_answers)).toEqual([[1, 4500]]);
    await call({ ...base, token: m.a, choice: 3, ms: 5 });
    expect(JSON.parse(row(m.id).a_answers)).toEqual([[1, 4500]]);
    expect((await call({ ...base, token: "0123456789abcdefghij", choice: 1, ms: 900 })).data.gone).toBe(true);
    expect((await call({ ...base, token: m.b, choice: 9, ms: 900 })).status).toBe(422);
    expect((await call({ ...base, token: m.b, choice: "1", ms: 900 })).status).toBe(400);
  });
  it("counts silence as a miss after the time plus grace", async () => {
    const m = await pair(), r = row(m.id);
    vi.setSystemTime(Number(r.q_at) + 2000);
    await call({ action: "answer", id: m.id, token: m.a, game: 1, q: 0, choice: 1, ms: 2000 });
    vi.setSystemTime(Number(r.q_at) + ANSWER_MS + 500);
    await call({ action: "poll", id: m.id, token: m.b });
    expect((await call({ action: "poll", id: m.id, token: m.a })).data.match.q).toBe(0);
    vi.setSystemTime(Number(r.q_at) + ANSWER_MS + 2000);
    const next = (await call({ action: "poll", id: m.id, token: m.a })).data.match;
    expect(next.q).toBe(1);
    expect(next.theirs).toEqual([[-1, ANSWER_MS]]);
  });
  it("awards the match when the rival disappears or leaves", async () => {
    const m = await pair();
    for (let s = 1; s <= 13; s++) { vi.setSystemTime(T0 + s * 1000); await call({ action: "poll", id: m.id, token: m.a }); }
    expect((await call({ action: "poll", id: m.id, token: m.a })).data.match).toMatchObject({ status: "done", outcome: "win", rivalLeft: true });
    const n = await pair();
    await call({ action: "leave", id: n.id, token: n.b });
    expect((await call({ action: "poll", id: n.id, token: n.a })).data.match).toMatchObject({ status: "done", outcome: "win", rivalLeft: true });
    expect(state.ghosts).toHaveLength(0);
  });
  it("ends a pull-over early, offers a rematch and restarts only when both agree", async () => {
    const m = await pair();
    let last = await playQuestion(m, false, true);
    while (last.data.match.status === "active") last = await playQuestion(m, false, true);
    expect(last.data.match.outcome).toBe("win");
    const seed = row(m.id).seed;
    expect((await call({ action: "again", id: m.id, token: m.a })).data.match.again).toEqual({ me: true, rival: false });
    expect((await call({ action: "poll", id: m.id, token: m.b })).data.match.again).toEqual({ me: false, rival: true });
    const start = (await call({ action: "again", id: m.id, token: m.b })).data.match;
    expect(start).toMatchObject({ status: "active", game: 2, q: 0, mine: [] });
    expect(row(m.id).seed).not.toBe(seed);
    // An answer that belongs to the previous game is ignored.
    vi.setSystemTime(start.qAt! + 1000);
    await call({ action: "answer", id: m.id, token: m.a, game: 1, q: 0, choice: 1, ms: 1000 });
    expect(row(m.id).a_answers).toBe("[]");
  });
  it("keeps both runs of a full match as recordings", async () => {
    const m = await pair();
    let last = await playQuestion(m, true, true);
    while (last.data.match.status === "active") last = await playQuestion(m, true, true);
    expect(last.data.match.outcome).toBe("draw");
    expect(state.ghosts.map((g) => g.name)).toEqual(["Anna", "Ben"]);
    expect(Object.keys(state.ghosts[0]).sort()).toEqual(["answers", "created_at", "guest", "id", "name", "seed", "version"]);
  });
});

describe("solo runs", () => {
  async function solo(skip: string[] = []) {
    const a = (await call({ action: "find", v: 2, name: "Solo" })).data;
    const reply = (await call({ action: "solo", id: a.match.id, token: a.token, skip })).data;
    return { token: a.token, ...reply.solo };
  }
  it("falls back to GeoBot without recordings and to a recording on its own seed otherwise", async () => {
    const first = await solo();
    expect(first.ghost).toBeNull();
    const answers = buildDuel(first.seed).map((q): DuelAnswer => [q.correct, 1800]);
    vi.setSystemTime(T0 + 90_000);
    const saved = (await call({ action: "finish", id: first.id, token: first.token, answers })).data.saved!;
    expect(saved).toBeTruthy();
    const second = await solo();
    expect(second.seed).toBe(first.seed);
    expect(second.ghost).toMatchObject({ name: "Solo", answers });
    expect((await solo([saved])).ghost).toBeNull();
  });
  it("rejects replayed, foreign and impossible results", async () => {
    const run = await solo();
    const answers = buildDuel(run.seed).map((q): DuelAnswer => [q.correct, 1800]);
    expect((await call({ action: "finish", id: run.id, token: "0123456789abcdefghij", answers })).status).toBe(409);
    vi.setSystemTime(T0 + 5_000);
    expect((await call({ action: "finish", id: run.id, token: run.token, answers })).data.error).toBe("implausible_run");
    vi.setSystemTime(T0 + 90_000);
    expect((await call({ action: "finish", id: run.id, token: run.token, answers })).status).toBe(409);
    expect(state.ghosts).toHaveLength(0);
  });
});
