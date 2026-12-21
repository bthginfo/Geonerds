import { NextResponse } from "next/server";
import { getDb, isDbConfigured } from "@/lib/db";
import { GAMES } from "@/games/registry";
import { submitScoreRun } from "@/lib/score-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GAME_IDS = new Set<string>([...GAMES.map((game) => game.id), "daily", "weekly"]);

function int(v: unknown, min: number, max: number): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 0;
  return Math.min(max, Math.max(min, n));
}

export async function GET(req: Request) {
  if (!isDbConfigured) {
    return NextResponse.json({ configured: false, scores: [] });
  }
  const url = new URL(req.url);
  const game = url.searchParams.get("game");
  if (game && game !== "all" && !GAME_IDS.has(game)) {
    return NextResponse.json({ error: "invalid_game" }, { status: 400 });
  }
  const period = url.searchParams.get("period"); // "month" | "all" (default)
  const limit = int(url.searchParams.get("limit") ?? 100, 1, 100);
  const offset = int(url.searchParams.get("offset") ?? 0, 0, 100000);
  const sql = await getDb();

  // Restrict to the current calendar month when requested.
  const monthFilter = period === "month";

  let scores;
  if (game && GAME_IDS.has(game)) {
    // Best run per user for this game.
    scores = await sql`
      SELECT name, game_id, difficulty, mode, score, correct, total, best_streak, duration_ms, created_at
      FROM (
        SELECT DISTINCT ON (user_id) *
        FROM gn_scores
        WHERE game_id = ${game} AND review IS NULL
        ${monthFilter ? sql`AND created_at >= date_trunc('month', now())` : sql``}
        ORDER BY user_id, score DESC, duration_ms ASC
      ) best
      ORDER BY score DESC, duration_ms ASC
      LIMIT ${limit} OFFSET ${offset}
    `;
  } else {
    scores = await sql`
      SELECT name, game_id, difficulty, mode, score, correct, total, best_streak, duration_ms, created_at
      FROM gn_scores
      WHERE review IS NULL
      ${monthFilter ? sql`AND created_at >= date_trunc('month', now())` : sql``}
      ORDER BY score DESC, duration_ms ASC
      LIMIT ${limit} OFFSET ${offset}
    `;
  }

  return NextResponse.json({ configured: true, scores });
}

export const POST = submitScoreRun;
