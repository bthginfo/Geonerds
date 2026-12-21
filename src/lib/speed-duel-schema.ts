import type postgres from "postgres";

/**
 * Speed Duel: short-lived matches plus recorded runs. Additive only. Clocks are
 * plain epoch milliseconds, answers compact JSON text. No account id, device id
 * or address is stored: a match is held together by random per-player tokens.
 */
export async function ensureSpeedDuel(sql: ReturnType<typeof postgres>) {
  await sql`
    CREATE TABLE IF NOT EXISTS gn_speed_matches (
      id text PRIMARY KEY,
      kind text NOT NULL CHECK (kind IN ('random','friend')),
      status text NOT NULL CHECK (status IN ('waiting','active','solo','done')),
      code text,
      seed text NOT NULL,
      a_token text NOT NULL,
      a_name text NOT NULL,
      a_guest boolean NOT NULL DEFAULT true,
      a_seen bigint NOT NULL,
      a_answers text NOT NULL DEFAULT '[]',
      a_again boolean NOT NULL DEFAULT false,
      b_token text,
      b_name text,
      b_guest boolean NOT NULL DEFAULT true,
      b_seen bigint NOT NULL DEFAULT 0,
      b_answers text NOT NULL DEFAULT '[]',
      b_again boolean NOT NULL DEFAULT false,
      q integer NOT NULL DEFAULT 0,
      q_at bigint NOT NULL DEFAULT 0,
      winner text,
      left_side text,
      game integer NOT NULL DEFAULT 1,
      ops integer NOT NULL DEFAULT 0,
      created_at bigint NOT NULL,
      expires_at bigint NOT NULL
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS gn_speed_matches_waiting_idx ON gn_speed_matches (created_at) WHERE status = 'waiting' AND kind = 'random'`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS gn_speed_matches_code_idx ON gn_speed_matches (code) WHERE code IS NOT NULL`;
  await sql`CREATE INDEX IF NOT EXISTS gn_speed_matches_expiry_idx ON gn_speed_matches (expires_at)`;
  // Runs of real players, replayed (and labelled) as recordings for 30 days.
  await sql`
    CREATE TABLE IF NOT EXISTS gn_speed_ghosts (
      id text PRIMARY KEY,
      version integer NOT NULL,
      seed text NOT NULL,
      name text NOT NULL,
      guest boolean NOT NULL,
      answers text NOT NULL,
      created_at bigint NOT NULL
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS gn_speed_ghosts_age_idx ON gn_speed_ghosts (version, created_at)`;
}
