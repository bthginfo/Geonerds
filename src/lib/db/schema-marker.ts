import type postgres from "postgres";

type Sql = ReturnType<typeof postgres>;

/** Identifies the deployed code. Empty outside Vercel, where the setup always runs. */
export function schemaKey(env: Record<string, string | undefined> = process.env) {
  const build = env.VERCEL_GIT_COMMIT_SHA || env.VERCEL_DEPLOYMENT_ID;
  return build ? `${env.VERCEL_ENV || "unknown"}:${build}` : "";
}

async function isPrepared(sql: Sql, key: string) {
  try {
    return (await sql`SELECT 1 FROM gn_schema_ready WHERE key = ${key}`).length > 0;
  } catch (error) {
    // 42P01: the marker table does not exist yet, so the setup has never been recorded.
    if ((error as { code?: string } | null)?.code === "42P01") return false;
    throw error;
  }
}

/**
 * Runs the schema setup once per deployment instead of once per server
 * instance. The setup is dozens of round trips; repeating it stalled every
 * request that landed on a fresh instance for several seconds. The marker is
 * written only after the setup succeeded, so a failed setup is retried.
 */
export async function prepareOnce(sql: Sql, key: string, setup: (sql: Sql) => Promise<void>) {
  if (key && await isPrepared(sql, key)) return;
  await setup(sql);
  if (!key) return;
  await sql`CREATE TABLE IF NOT EXISTS gn_schema_ready (key text PRIMARY KEY, prepared_at timestamptz NOT NULL DEFAULT now())`;
  await sql`INSERT INTO gn_schema_ready (key) VALUES (${key}) ON CONFLICT (key) DO NOTHING`;
}
