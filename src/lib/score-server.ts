import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getGame } from "@/games/registry";
import { createRunTicket, getSession, newId, verifyRunTicket } from "@/lib/auth";
import { adminGate } from "@/lib/community-server";
import { getDb, isDbConfigured } from "@/lib/db";
import { sameGeoOrigin } from "@/lib/geo-challenge-server";
import { rateLimit } from "@/lib/ratelimit";
import { scoreIssue, type HoldReason } from "@/lib/score-rules";
import { validGeoScore } from "@/lib/score-validation";
import type { RunResult } from "@/lib/types";

/**
 * Online scores. A run needs a ticket the server issued when it began, each
 * ticket counts once, and the result must be possible in that game within the
 * time that really passed. Anything else is kept but not shown until the
 * administrator decides, so a mistaken rule never destroys an honest score.
 *
 * gn_scores.review: NULL = shown, "held:<reason>" = waiting, "hidden" = refused.
 */

const PRIVATE = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) => NextResponse.json(body, { status, headers: { ...PRIVATE, ...headers } });

/** Clock differences and the trip of the start request. */
const START_SLACK_MS = 10_000;
/** Waiting entries per account; more are refused so nobody can flood the review list. */
const MAX_HELD = 20;

async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await req.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : null;
  } catch { return null; }
}

/** POST /api/scores/start: hands out the ticket for a new run. Touches no table. */
export async function startScoreRun(req: Request) {
  if (!isDbConfigured) return reply({ error: "not_configured" }, 503);
  if (!sameGeoOrigin(req)) return reply({ error: "invalid_origin" }, 403);
  const session = await getSession();
  if (!session) return reply({ error: "unauthorized" }, 401);
  const body = await readJson(req);
  if (!body || typeof body.gameId !== "string" || !getGame(body.gameId)) return reply({ error: "invalid_game" }, 400);
  return reply({ ok: true, ticket: createRunTicket(session.uid, body.gameId) });
}

/** POST /api/scores */
export async function submitScoreRun(req: Request) {
  if (!isDbConfigured) return reply({ error: "not_configured" }, 503);
  if (!sameGeoOrigin(req)) return reply({ error: "invalid_origin" }, 403);
  const session = await getSession();
  if (!session) return reply({ error: "unauthorized" }, 401);
  try {
    const limit = await rateLimit(`geo:score:${session.uid}`, 30, 60);
    if (!limit.ok) return reply({ error: "rate_limited" }, 429, { "Retry-After": String(limit.retryAfter) });
    const body = await readJson(req);
    if (!body || !validGeoScore(body)) return reply({ error: "invalid_result" }, 400);
    const run = body as unknown as RunResult;

    const now = Date.now();
    const ticket = verifyRunTicket(body.ticket, session.uid, run.gameId, now);
    const sql = await getDb();
    let reason: HoldReason | null = scoreIssue(run);
    if (!ticket) reason ??= "no_ticket";
    else if (!reason) {
      const elapsed = now - ticket.at;
      if (run.durationMs > elapsed + START_SLACK_MS) reason = "too_long";
      else {
        // One person cannot fill the same hour with many hours of play.
        const [other] = await sql`SELECT COALESCE(SUM(duration_ms),0)::float8 AS ms FROM gn_scores
          WHERE user_id=${session.uid} AND created_at >= ${new Date(ticket.at).toISOString()}::timestamptz`;
        if (Number(other.ms) + run.durationMs > 3 * elapsed + 600_000) reason = "overlap";
      }
    }

    // The ticket identifies the run, so sending it twice never counts twice.
    const clientId = typeof body.clientId === "string" && /^[\w-]{8,64}$/.test(body.clientId) ? body.clientId : null;
    const key = ticket ? `ticket:${ticket.id}` : clientId;
    const id = key ? createHash("sha256").update(`${session.uid}:${key}`).digest("hex").slice(0, 32) : newId();
    if (reason) {
      const [held] = await sql`SELECT COUNT(*)::int AS n FROM gn_scores WHERE user_id=${session.uid} AND review LIKE 'held:%'`;
      if (Number(held.n) >= MAX_HELD) return reply({ error: "not_verified" }, 422);
    }
    await sql`
      INSERT INTO gn_scores (id, user_id, name, game_id, difficulty, mode, score, correct, total, best_streak, duration_ms, review)
      VALUES (${id}, ${session.uid}, ${session.name}, ${run.gameId}, ${run.difficulty}, ${run.mode ?? null},
        ${run.score}, ${run.correct}, ${run.total}, ${run.bestStreak}, ${run.durationMs}, ${reason ? `held:${reason}` : null})
      ON CONFLICT (id) DO NOTHING
    `;
    return reply({ ok: true, held: Boolean(reason) });
  } catch (error) {
    console.error("Score save error", error instanceof Error ? error.name : "unknown");
    return reply({ error: "service_unavailable" }, 503);
  }
}

/** GET /api/admin/scores?view=held|hidden|top&game=… */
export async function listAdminScores(req: Request) {
  try {
    const gate = await adminGate();
    if (gate.response) return gate.response;
    const params = new URL(req.url).searchParams, view = params.get("view") ?? "held", game = params.get("game");
    if (!["held", "hidden", "top"].includes(view) || (game && !getGame(game))) return reply({ ok: false, error: "invalid_filter" }, 400);
    const { sql } = gate;
    const byGame = game ? sql`AND game_id=${game}` : sql``;
    const [rows, counts] = await Promise.all([
      view === "top"
        ? sql`SELECT * FROM gn_scores WHERE review IS NULL ${byGame} ORDER BY score DESC, created_at ASC LIMIT 50`
        : sql`SELECT * FROM gn_scores WHERE ${view === "held" ? sql`review LIKE 'held:%'` : sql`review='hidden'`} ${byGame} ORDER BY created_at DESC LIMIT 50`,
      sql`SELECT COUNT(*)::int AS n FROM gn_scores WHERE review LIKE 'held:%'`,
    ]);
    return reply({
      ok: true, held: Number(counts[0].n),
      scores: rows.map((r) => ({
        id: String(r.id), name: String(r.name), gameId: String(r.game_id), difficulty: r.difficulty, mode: r.mode, score: Number(r.score), correct: Number(r.correct ?? 0),
        total: Number(r.total ?? 0), durationMs: Number(r.duration_ms ?? 0), createdAt: new Date(r.created_at).toISOString(),
        reason: typeof r.review === "string" && r.review.startsWith("held:") ? r.review.slice(5) : null,
      })),
    });
  } catch (error) {
    console.error("Score review error", error instanceof Error ? error.name : "unknown");
    return reply({ ok: false, error: "service_unavailable" }, 503);
  }
}

/** POST /api/admin/scores {id, action: "show" | "hide"} */
export async function reviewScore(req: Request) {
  try {
    if (!sameGeoOrigin(req)) return reply({ ok: false, error: "invalid_origin" }, 403);
    const gate = await adminGate();
    if (gate.response) return gate.response;
    const body = await readJson(req);
    if (!body || typeof body.id !== "string" || body.id.length > 64 || (body.action !== "show" && body.action !== "hide")) return reply({ ok: false, error: "bad_request" }, 400);
    const rows = await gate.sql`UPDATE gn_scores SET review=${body.action === "show" ? null : "hidden"} WHERE id=${body.id} RETURNING id`;
    return rows.length ? reply({ ok: true }) : reply({ ok: false, error: "not_found" }, 404);
  } catch (error) {
    console.error("Score review error", error instanceof Error ? error.name : "unknown");
    return reply({ ok: false, error: "service_unavailable" }, 503);
  }
}
