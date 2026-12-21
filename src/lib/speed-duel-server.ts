import { createHash, randomBytes, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getDb, isDbConfigured } from "@/lib/db";
import { sameGeoOrigin } from "@/lib/geo-challenge-server";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { validateName } from "@/lib/validate";
import {
  ENGINE_VERSION, ROOM_ALPHABET, ROOM_LENGTH, buildDuel, evaluate, newMatch, normalizeRoom, plausibleRun, settle, submit, worthRecording,
  type DuelAnswer, type MatchCore, type Side, type Winner,
} from "@/games/speed-duel/engine";
import { promptFor } from "@/lib/speed-duel-prompt";
import { PROTOCOL, outcomeFor, promptKey, type AskedQuestion, type DuelGhost, type DuelReply, type DuelView } from "@/games/speed-duel/protocol";

/**
 * Live matches over short polling. Every request is one small POST. All moves
 * run through the pure engine on a locked row, so two answers arriving
 * together cannot overwrite each other. Rows expire within minutes.
 */

type Sql = Awaited<ReturnType<typeof getDb>>;
type Query = Pick<Sql, "begin"> & Sql;

export interface MatchRow {
  id: string; kind: "random" | "friend"; status: "waiting" | "active" | "solo" | "done"; code: string | null; seed: string;
  a_token: string; a_name: string; a_guest: boolean; a_seen: number | string; a_answers: string; a_again: boolean;
  b_token: string | null; b_name: string | null; b_guest: boolean; b_seen: number | string; b_answers: string; b_again: boolean;
  q: number; q_at: number | string; winner: Winner | null; left_side: Side | null; game: number; ops: number;
  created_at: number | string; expires_at: number | string;
}

const MAX_BODY = 1024;
/** A waiting player who has not polled for this long is not offered to others. */
const WAIT_FRESH_MS = 4_000;
const ROOM_FRESH_MS = 20_000;
/** A silent opponent forfeits after this long. */
const LEFT_MS = 12_000;
/** Extra time for an answer already on its way. */
const GRACE_MS = 1_800;
const WAIT_TTL_MS = 60_000;
const ROOM_TTL_MS = 15 * 60_000;
const PLAY_TTL_MS = 10 * 60_000;
const DONE_TTL_MS = 3 * 60_000;
/** Far more requests than any match needs; a runaway client is cut off here. */
const MAX_OPS = 4_000;
const GHOST_TTL_MS = 30 * 86_400_000;
const GHOST_LIMIT = 500;

const ID = /^[A-Za-z0-9_-]{16,32}$/;
const newKey = () => randomBytes(15).toString("base64url");
const hash = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 24);

function reply(body: DuelReply | { ok: false; configured: boolean; error?: string }, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}
const fail = (error: string, status: number) => reply({ ok: false, configured: true, error }, status);

function parseAnswers(text: string): DuelAnswer[] {
  try { const value: unknown = JSON.parse(text); return Array.isArray(value) ? value as DuelAnswer[] : []; } catch { return []; }
}

function coreOf(row: MatchRow, questions: ReturnType<typeof buildDuel>): MatchCore {
  return { a: parseAnswers(row.a_answers), b: parseAnswers(row.b_answers), q: Number(row.q), qAt: Number(row.q_at), winner: row.winner, length: questions.length };
}

const sideOf = (row: MatchRow, token: string): Side | null => row.a_token === token ? "a" : row.b_token === token ? "b" : null;

/** What one player may see. Open questions come without their answer, the rival's answer is reduced to "has answered". */
export function viewFor(row: MatchRow, side: Side, now: number, have?: unknown): DuelView {
  const player = (s: Side) => ({ name: (s === "a" ? row.a_name : row.b_name) ?? "", guest: s === "a" ? row.a_guest : row.b_guest });
  const rival: Side = side === "a" ? "b" : "a";
  if (row.status === "waiting" || row.status === "solo") return { id: row.id, status: "waiting", game: row.game, me: player(side), rival: null, ...(row.code ? { code: row.code } : {}) };
  const mine = parseAnswers(side === "a" ? row.a_answers : row.b_answers), theirs = parseAnswers(rival === "a" ? row.a_answers : row.b_answers);
  const done = row.status === "done";
  const q = Number(row.q), questions = buildDuel(row.seed);
  const known = done ? Math.max(mine.length, theirs.length) : mine.length;
  const asked = questions.slice(0, done ? Math.max(known, 1) : q + 1).map((question, i): AskedQuestion => ({ kind: question.kind, options: question.options, ...(i < known ? { answer: question.answer } : {}) }));
  const seen = Number(rival === "a" ? row.a_seen : row.b_seen);
  return {
    id: row.id, status: done ? "done" : "active", game: row.game, me: player(side), rival: player(rival),
    asked, ...(!done && have !== promptKey(row.game, q) ? { prompt: promptFor(questions[q]) } : {}), q, qAt: Number(row.q_at), mine,
    theirs: done || mine.length >= theirs.length ? theirs : theirs.slice(0, mine.length),
    rivalAnswered: theirs.length > q,
    ...(done && row.winner ? { outcome: outcomeFor(row.winner, side) } : {}),
    ...(row.left_side === rival || (done && now - seen > LEFT_MS) ? { rivalLeft: true } : {}),
    ...(done ? { again: { me: side === "a" ? row.a_again : row.b_again, rival: rival === "a" ? row.a_again : row.b_again } } : {}),
  };
}

/** Applies elapsed time to an active row: missed questions, a vanished opponent, the end of the match. */
export function advance(row: MatchRow, now: number): MatchRow {
  if (row.status !== "active") return row;
  const questions = buildDuel(row.seed);
  const core = settle(coreOf(row, questions), questions, now, GRACE_MS);
  let next: MatchRow = { ...row, a_answers: JSON.stringify(core.a), b_answers: JSON.stringify(core.b), q: core.q, q_at: core.qAt, winner: core.winner };
  if (!core.winner) {
    const goneA = now - Number(row.a_seen) > LEFT_MS, goneB = now - Number(row.b_seen) > LEFT_MS;
    if (goneA !== goneB) next = { ...next, winner: goneA ? "b" : "a", left_side: goneA ? "a" : "b" };
  }
  return next.winner ? { ...next, status: "done", expires_at: now + DONE_TTL_MS } : next;
}

const changed = (a: MatchRow, b: MatchRow) => a.status !== b.status || a.q !== b.q || a.a_answers !== b.a_answers || a.b_answers !== b.b_answers || a.winner !== b.winner;

async function saveGhost(sql: Query, seed: string, player: { name: string; guest: boolean }, answers: DuelAnswer[], now: number): Promise<string | null> {
  if (!worthRecording(seed, answers)) return null;
  const id = newKey();
  await sql`INSERT INTO gn_speed_ghosts (id, version, seed, name, guest, answers, created_at)
    VALUES (${id}, ${ENGINE_VERSION}, ${seed}, ${player.name}, ${player.guest}, ${JSON.stringify(answers)}, ${now})`;
  return id;
}

/** Writes an advanced row; the caller holds the row lock. A match that just ended leaves both runs as recordings. */
async function store(sql: Query, before: MatchRow, row: MatchRow, now: number) {
  await sql`UPDATE gn_speed_matches SET status = ${row.status}, a_answers = ${row.a_answers}, b_answers = ${row.b_answers},
    q = ${row.q}, q_at = ${Number(row.q_at)}, winner = ${row.winner}, left_side = ${row.left_side}, expires_at = ${Number(row.expires_at)}
    WHERE id = ${row.id}`;
  if (before.status === "active" && row.status === "done" && !row.left_side) {
    const played = evaluate(buildDuel(row.seed), parseAnswers(row.a_answers), parseAnswers(row.b_answers)).positions.length;
    await saveGhost(sql, row.seed, { name: row.a_name, guest: row.a_guest }, parseAnswers(row.a_answers).slice(0, played), now);
    await saveGhost(sql, row.seed, { name: row.b_name ?? "", guest: row.b_guest }, parseAnswers(row.b_answers).slice(0, played), now);
  }
}

async function cleanUp(sql: Query, now: number) {
  await sql`DELETE FROM gn_speed_matches WHERE expires_at < ${now}`;
  // The recordings table only needs an occasional sweep.
  if (randomInt(12) === 0) {
    await sql`DELETE FROM gn_speed_ghosts WHERE created_at < ${now - GHOST_TTL_MS} OR version <> ${ENGINE_VERSION}
      OR id IN (SELECT id FROM gn_speed_ghosts ORDER BY created_at DESC OFFSET ${GHOST_LIMIT})`;
  }
}

/**
 * Claims the oldest fresh waiting player in one statement. FOR UPDATE SKIP
 * LOCKED means two seekers can never take the same seat.
 */
async function claimWaiting(sql: Query, player: { token: string; name: string; guest: boolean }, now: number, olderThan?: { id: string; created: number }): Promise<MatchRow | null> {
  const { qAt } = newMatch(now);
  const rows = await sql<MatchRow[]>`
    UPDATE gn_speed_matches SET status = 'active', b_token = ${player.token}, b_name = ${player.name}, b_guest = ${player.guest},
      b_seen = ${now}, q = 0, q_at = ${qAt}, expires_at = ${now + PLAY_TTL_MS}
    WHERE id = (
      SELECT id FROM gn_speed_matches
      WHERE status = 'waiting' AND kind = 'random' AND a_seen > ${now - WAIT_FRESH_MS}
        AND (created_at, id) < (${olderThan?.created ?? Number.MAX_SAFE_INTEGER}, ${olderThan?.id ?? ""})
      ORDER BY created_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
    ) AND status = 'waiting'
    RETURNING *`;
  return rows[0] ?? null;
}

async function openSeat(sql: Query, kind: "random" | "friend", player: { token: string; name: string; guest: boolean }, now: number): Promise<MatchRow> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = kind === "friend" ? Array.from({ length: ROOM_LENGTH }, () => ROOM_ALPHABET[randomInt(ROOM_ALPHABET.length)]).join("") : null;
    const rows = await sql<MatchRow[]>`
      INSERT INTO gn_speed_matches (id, kind, status, code, seed, a_token, a_name, a_guest, a_seen, created_at, expires_at)
      VALUES (${newKey()}, ${kind}, 'waiting', ${code}, ${newKey()}, ${player.token}, ${player.name}, ${player.guest}, ${now}, ${now},
        ${now + (kind === "friend" ? ROOM_TTL_MS : WAIT_TTL_MS)})
      ON CONFLICT DO NOTHING RETURNING *`;
    if (rows[0]) return rows[0];
  }
  throw new Error("NO_ROOM_CODE");
}

async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return null;
  try {
    const text = await req.text();
    const body: unknown = text.length <= MAX_BODY ? JSON.parse(text) : null;
    return body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : null;
  } catch { return null; }
}

/** Signed-in players appear under their account name; anyone else picks a nickname or stays a plain guest. */
async function playerFrom(body: Record<string, unknown>): Promise<{ token: string; name: string; guest: boolean } | null> {
  const session = await getSession().catch(() => null);
  if (session) return { token: newKey(), name: session.name, guest: false };
  const raw = typeof body.name === "string" ? body.name.trim() : "";
  const name = raw ? validateName(raw) : "";
  return name === null ? null : { token: newKey(), name, guest: true };
}

const BUDGETED: Record<string, number> = { find: 30, create: 15, join: 30, solo: 30, finish: 30 };

/** POST /api/speed-duel */
export async function speedDuel(req: Request) {
  if (!isDbConfigured) return reply({ ok: false, configured: false });
  if (!sameGeoOrigin(req)) return fail("invalid_origin", 403);
  const body = await readBody(req);
  const action = body?.action;
  if (!body || typeof action !== "string") return fail("bad_request", 400);
  try {
    if (Object.hasOwn(BUDGETED, action)) {
      const budget = await rateLimit(`geo:speed:${action}:${hash(clientIp(req))}`, BUDGETED[action], 60);
      if (!budget.ok) return reply({ ok: false, configured: true, error: "rate_limited" }, 429, { "Retry-After": String(budget.retryAfter) });
    }
    const sql = await getDb() as Query;
    if (action === "find" || action === "create" || action === "join") {
      if (body.v !== PROTOCOL) return fail("outdated", 426);
      return await enter(sql, action, body);
    }
    const { id, token } = body;
    if (typeof id !== "string" || typeof token !== "string" || !ID.test(id) || !ID.test(token)) return fail("bad_request", 400);
    if (action === "poll") return await poll(sql, id, token, body.have);
    if (action === "solo") return await goSolo(sql, id, token, body.skip);
    if (action === "answer") return await answer(sql, id, token, body);
    if (action === "again" || action === "leave") return await again(sql, id, token, action === "leave", body.have);
    if (action === "finish") return await finishSolo(sql, id, token, body.answers);
    return fail("bad_request", 400);
  } catch (error) {
    console.error("Speed duel error", error instanceof Error ? error.name : "unknown");
    return fail("service_unavailable", 503);
  }
}

async function enter(sql: Query, action: "find" | "create" | "join", body: Record<string, unknown>) {
  const player = await playerFrom(body);
  if (!player) return fail("invalid_name", 422);
  const now = Date.now();
  if (action === "join") {
    const code = normalizeRoom(body.code);
    if (!code) return fail("room_not_found", 404);
    const rows = await sql<MatchRow[]>`
      UPDATE gn_speed_matches SET status = 'active', code = NULL, b_token = ${player.token}, b_name = ${player.name}, b_guest = ${player.guest},
        b_seen = ${now}, a_seen = ${now}, q = 0, q_at = ${newMatch(now + 1500).qAt}, expires_at = ${now + PLAY_TTL_MS}
      WHERE code = ${code} AND kind = 'friend' AND status = 'waiting' AND expires_at > ${now} AND a_seen > ${now - ROOM_FRESH_MS}
      RETURNING *`;
    return rows[0] ? reply({ ok: true, now, token: player.token, match: viewFor(rows[0], "b", now) }) : fail("room_not_found", 404);
  }
  await cleanUp(sql, now);
  if (action === "find") {
    const claimed = await claimWaiting(sql, player, now);
    if (claimed) return reply({ ok: true, now, token: player.token, match: viewFor(claimed, "b", now) });
  }
  const row = await openSeat(sql, action === "find" ? "random" : "friend", player, now);
  return reply({ ok: true, now, token: player.token, match: viewFor(row, "a", now) });
}

/** Marks the player as present and returns the row; one statement, so most polls cost a single query. */
async function touch(sql: Query, id: string, token: string, now: number): Promise<MatchRow | null> {
  const rows = await sql<MatchRow[]>`
    UPDATE gn_speed_matches SET ops = ops + 1,
      a_seen = CASE WHEN a_token = ${token} THEN ${now} ELSE a_seen END,
      b_seen = CASE WHEN b_token = ${token} THEN ${now} ELSE b_seen END
    WHERE id = ${id} AND (a_token = ${token} OR b_token = ${token}) AND ops < ${MAX_OPS}
    RETURNING *`;
  return rows[0] ?? null;
}

async function lock(sql: Query, id: string): Promise<MatchRow | null> {
  const rows = await sql<MatchRow[]>`SELECT * FROM gn_speed_matches WHERE id = ${id} FOR UPDATE`;
  return rows[0] ?? null;
}

async function poll(sql: Query, id: string, token: string, have?: unknown) {
  const now = Date.now();
  const row = await touch(sql, id, token, now);
  const side = row && sideOf(row, token);
  if (!row || !side) return reply({ ok: true, now, gone: true });
  if (row.status === "waiting" && row.kind === "random") {
    // Two players can start searching in the same instant and both open a seat.
    // The younger seat gives way: its owner takes the older one. The oldest
    // never locks its own row, so it stays claimable for everyone else.
    const older = await sql`SELECT 1 FROM gn_speed_matches WHERE status = 'waiting' AND kind = 'random'
      AND a_seen > ${now - WAIT_FRESH_MS} AND (created_at, id) < (${Number(row.created_at)}, ${row.id}) LIMIT 1`;
    if (!older.length) return reply({ ok: true, now, match: viewFor(row, side, now) });
    const joined = await sql.begin(async (tx) => {
      const query = tx as unknown as Query;
      const own = await lock(query, id);
      if (!own || own.status !== "waiting") return own;
      const claimed = await claimWaiting(query, { token, name: own.a_name, guest: own.a_guest }, now, { id: own.id, created: Number(own.created_at) });
      if (!claimed) return own;
      await query`DELETE FROM gn_speed_matches WHERE id = ${own.id}`;
      return claimed;
    }) as MatchRow | null;
    if (!joined) return reply({ ok: true, now, gone: true });
    return reply({ ok: true, now, match: viewFor(joined, sideOf(joined, token) ?? "a", now) });
  }
  if (!changed(row, advance(row, now))) return reply({ ok: true, now, match: viewFor(row, side, now, have) });
  const fresh = await sql.begin(async (tx) => {
    const query = tx as unknown as Query;
    const locked = await lock(query, id);
    if (!locked) return null;
    const next = advance(locked, now);
    if (changed(locked, next)) await store(query, locked, next, now);
    return next;
  }) as MatchRow | null;
  return fresh ? reply({ ok: true, now, match: viewFor(fresh, side, now, have) }) : reply({ ok: true, now, gone: true });
}

async function answer(sql: Query, id: string, token: string, body: Record<string, unknown>) {
  const { game, q, choice, ms } = body;
  if (![game, q, choice, ms].every((value) => typeof value === "number" && Number.isFinite(value))) return fail("bad_request", 400);
  const now = Date.now();
  const result = await sql.begin(async (tx) => {
    const query = tx as unknown as Query;
    let row = await touch(query, id, token, now);
    const side = row && sideOf(row, token);
    if (!row || !side) return { gone: true as const };
    if (row.status !== "active" || row.game !== game) return { row, side };
    const before = row;
    row = advance(row, now);
    let error: string | undefined;
    if (row.status === "active") {
      const questions = buildDuel(row.seed);
      const outcome = submit(coreOf(row, questions), side, q as number, choice as number, ms as number, now);
      if ("error" in outcome) error = outcome.error;
      else row = advance({ ...row, a_answers: JSON.stringify(outcome.match.a), b_answers: JSON.stringify(outcome.match.b) }, now);
    }
    if (changed(before, row)) await store(query, before, row, now);
    return { row, side, error };
  }) as { gone: true } | { row: MatchRow; side: Side; error?: string };
  if ("gone" in result) return reply({ ok: true, now, gone: true });
  if (result.error === "invalid_answer" || result.error === "too_early") return fail(result.error, 422);
  // A repeated or late answer changes nothing; the current state puts the client straight.
  return reply({ ok: true, now, match: viewFor(result.row, result.side, now, body.have) });
}

/** Nobody came: turn the waiting seat into a solo run. If somebody took it just now, the live match wins. */
async function goSolo(sql: Query, id: string, token: string, skipped: unknown) {
  const now = Date.now();
  const skip = Array.isArray(skipped) ? skipped.filter((value): value is string => typeof value === "string" && ID.test(value)).slice(0, 12) : [];
  const ghosts = await sql<{ id: string; seed: string; name: string; guest: boolean; answers: string }[]>`
    SELECT id, seed, name, guest, answers FROM gn_speed_ghosts
    WHERE version = ${ENGINE_VERSION} AND created_at > ${now - GHOST_TTL_MS} AND NOT (id = ANY(${skip}::text[]))
    ORDER BY random() LIMIT 1`;
  const found = ghosts[0];
  const rows = await sql<MatchRow[]>`
    UPDATE gn_speed_matches SET status = 'solo', a_seen = ${now}, q_at = ${now}, expires_at = ${now + PLAY_TTL_MS}, seed = COALESCE(${found?.seed ?? null}, seed)
    WHERE id = ${id} AND a_token = ${token} AND status = 'waiting' AND kind = 'random' RETURNING *`;
  if (!rows[0]) return poll(sql, id, token);
  const ghost: DuelGhost | null = found ? { id: found.id, name: found.name, guest: found.guest, answers: parseAnswers(found.answers) } : null;
  return reply({ ok: true, now, solo: { id, seed: rows[0].seed, ghost } });
}

/** Takes the finished solo run, once, and keeps it as a recording if it is plausible and complete. */
async function finishSolo(sql: Query, id: string, token: string, answers: unknown) {
  const now = Date.now();
  const rows = await sql<MatchRow[]>`
    UPDATE gn_speed_matches SET status = 'done', expires_at = ${now + DONE_TTL_MS}
    WHERE id = ${id} AND a_token = ${token} AND status = 'solo' RETURNING *`;
  const row = rows[0];
  if (!row) return fail("already_finished", 409);
  const run = plausibleRun(row.seed, answers, now - Number(row.q_at));
  if (!run) return fail("implausible_run", 422);
  return reply({ ok: true, now, saved: await saveGhost(sql, row.seed, { name: row.a_name, guest: row.a_guest }, run, now) });
}

/** Asks for (or, with `leave`, turns down) another game. The second request starts it in the same row. */
async function again(sql: Query, id: string, token: string, leave: boolean, have: unknown) {
  const now = Date.now();
  const row = await sql.begin(async (tx) => {
    const query = tx as unknown as Query;
    let current = await touch(query, id, token, now);
    const side = current && sideOf(current, token);
    if (!current || !side) return null;
    if (leave) {
      if (current.status === "waiting" || current.status === "solo") { await query`DELETE FROM gn_speed_matches WHERE id = ${id}`; return null; }
      const next: MatchRow = current.status === "active"
        ? { ...current, status: "done", winner: side === "a" ? "b" : "a", left_side: side, expires_at: now + DONE_TTL_MS }
        : { ...current, left_side: current.left_side ?? side };
      await store(query, current, next, now);
      return next;
    }
    if (current.status !== "done" || !current.b_token || current.left_side) return current;
    current = side === "a" ? { ...current, a_again: true } : { ...current, b_again: true };
    if (current.a_again && current.b_again) {
      const start = newMatch(now);
      const rows = await query<MatchRow[]>`
        UPDATE gn_speed_matches SET status = 'active', seed = ${newKey()}, a_answers = '[]', b_answers = '[]', a_again = false, b_again = false,
          q = 0, q_at = ${start.qAt}, winner = NULL, left_side = NULL, game = game + 1, a_seen = ${now}, b_seen = ${now}, expires_at = ${now + PLAY_TTL_MS}
        WHERE id = ${id} RETURNING *`;
      return rows[0] ?? null;
    }
    await query`UPDATE gn_speed_matches SET a_again = ${current.a_again}, b_again = ${current.b_again}, expires_at = ${now + DONE_TTL_MS} WHERE id = ${id}`;
    return current;
  }) as MatchRow | null;
  const side = row && sideOf(row, token);
  return row && side ? reply({ ok: true, now, match: viewFor(row, side, now, have) }) : reply({ ok: true, now, gone: true });
}
