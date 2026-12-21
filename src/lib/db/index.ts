import postgres from "postgres";
import { ensureCommunityRewards } from "@/lib/community-rewards-schema";
import { ensureGeoChallengeCommunity } from "@/lib/geo-challenge-schema";
import { prepareOnce, schemaKey } from "./schema-marker";
import { ensureSpeedDuel } from "@/lib/speed-duel-schema";

const CONNECTION =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  "";

export const isDbConfigured = CONNECTION.length > 0;

let sqlClient: ReturnType<typeof postgres> | null = null;
let schemaReady: Promise<void> | null = null;

function client() {
  if (!isDbConfigured) throw new Error("DATABASE_NOT_CONFIGURED");
  if (!sqlClient) {
    sqlClient = postgres(CONNECTION, {
      // Managed Postgres (Neon/Vercel) needs TLS; set DATABASE_SSL=disable for local dev.
      ssl: process.env.DATABASE_SSL === "disable" ? false : "require",
      max: 3,
      idle_timeout: 20,
      connect_timeout: 10,
    });
  }
  return sqlClient;
}

async function ensureSchema(sql: ReturnType<typeof postgres>) {
  await sql`
    CREATE TABLE IF NOT EXISTS gn_users (
      id text PRIMARY KEY,
      name text NOT NULL,
      name_lower text NOT NULL UNIQUE,
      passcode_hash text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS gn_scores (
      id text PRIMARY KEY,
      user_id text NOT NULL REFERENCES gn_users(id) ON DELETE CASCADE,
      name text NOT NULL,
      game_id text NOT NULL,
      difficulty text,
      mode text,
      score integer NOT NULL,
      correct integer,
      total integer,
      best_streak integer,
      duration_ms integer,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `;
  // NULL = shown; see score-server.ts for the other values.
  await sql`ALTER TABLE gn_scores ADD COLUMN IF NOT EXISTS review text`;
  await sql`CREATE INDEX IF NOT EXISTS gn_scores_review_idx ON gn_scores (created_at DESC) WHERE review IS NOT NULL`;
  await sql`CREATE INDEX IF NOT EXISTS gn_scores_game_score_idx ON gn_scores (game_id, score DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS gn_scores_score_idx ON gn_scores (score DESC)`;
  await sql`
    CREATE TABLE IF NOT EXISTS gn_challenges (
      id text PRIMARY KEY,
      challenger_id text NOT NULL REFERENCES gn_users(id) ON DELETE CASCADE,
      opponent_id text NOT NULL REFERENCES gn_users(id) ON DELETE CASCADE,
      game_id text NOT NULL,
      difficulty text NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
      mode text NOT NULL CHECK (mode IN ('choice', 'type')),
      rounds integer NOT NULL CONSTRAINT gn_challenges_rounds_all_check CHECK (rounds IN (0, 10, 25, 50)),
      timed boolean NOT NULL DEFAULT false,
      variant text NOT NULL DEFAULT '',
      seed text NOT NULL,
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'resolved', 'declined', 'cancelled', 'expired')),
      winner_id text REFERENCES gn_users(id) ON DELETE SET NULL,
      expires_at timestamptz NOT NULL,
      accepted_at timestamptz,
      resolved_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK (challenger_id <> opponent_id)
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS gn_challenge_starts (
      challenge_id text NOT NULL REFERENCES gn_challenges(id) ON DELETE CASCADE,
      user_id text NOT NULL REFERENCES gn_users(id) ON DELETE CASCADE,
      token text NOT NULL,
      started_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (challenge_id, user_id)
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS gn_challenge_attempts (
      challenge_id text NOT NULL REFERENCES gn_challenges(id) ON DELETE CASCADE,
      user_id text NOT NULL REFERENCES gn_users(id) ON DELETE CASCADE,
      score integer NOT NULL CHECK (score >= 0),
      correct integer NOT NULL CHECK (correct >= 0),
      total integer NOT NULL CHECK (total > 0 AND correct <= total),
      best_streak integer NOT NULL CHECK (best_streak >= 0 AND best_streak <= correct),
      duration_ms integer NOT NULL CHECK (duration_ms >= 500),
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (challenge_id, user_id)
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS gn_challenges_inbox_idx ON gn_challenges (opponent_id, status, created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS gn_challenges_sent_idx ON gn_challenges (challenger_id, status, created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS gn_challenges_resolved_idx ON gn_challenges (resolved_at DESC, game_id) WHERE status='resolved'`;
  await ensureGeoChallengeCommunity(sql);
  await sql`
    CREATE TABLE IF NOT EXISTS gn_feedback (
      id text PRIMARY KEY,
      user_id text REFERENCES gn_users(id) ON DELETE SET NULL,
      author_name text,
      message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 4000),
      status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed')),
      created_at timestamptz NOT NULL DEFAULT now(),
      reviewed_at timestamptz
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS gn_feedback_created_idx ON gn_feedback (created_at DESC, id)`;
  await sql`CREATE INDEX IF NOT EXISTS gn_feedback_status_idx ON gn_feedback (status, created_at DESC)`;
  await sql`
    CREATE TABLE IF NOT EXISTS gn_rate_limit (
      bucket text PRIMARY KEY,
      count integer NOT NULL,
      reset_at timestamptz NOT NULL
    )
  `;
  // Anonymous, aggregated per-day play counters (no user, device or IP columns).
  await sql`
    CREATE TABLE IF NOT EXISTS gn_play_stats (
      day date NOT NULL,
      game_id text NOT NULL,
      starts integer NOT NULL DEFAULT 0 CHECK (starts >= 0),
      finishes integer NOT NULL DEFAULT 0 CHECK (finishes >= 0),
      PRIMARY KEY (day, game_id)
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS gn_play_stats_game_day_idx ON gn_play_stats (game_id, day DESC)`;
  await ensureCommunityRewards(sql);
  // Rare Finds: anonymous per-day answer counters (no user, device or IP columns).
  await sql`
    CREATE TABLE IF NOT EXISTS gn_rare_answers (
      day date NOT NULL,
      prompt_index integer NOT NULL CHECK (prompt_index BETWEEN 0 AND 4),
      answer text NOT NULL,
      count integer NOT NULL DEFAULT 0 CHECK (count >= 0),
      PRIMARY KEY (day, prompt_index, answer)
    )
  `;
  await ensureSpeedDuel(sql);
}

/** Returns the SQL client, lazily creating the schema once. */
export async function getDb() {
  const sql = client();
  if (!schemaReady) schemaReady = prepareOnce(sql, schemaKey(), ensureSchema).catch((error) => {
    // A transient database failure must not poison every later request.
    schemaReady = null;
    throw error;
  });
  await schemaReady;
  return sql;
}
