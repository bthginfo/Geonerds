import type { RunResult } from "./types";

export interface OnlineUser {
  id: string;
  name: string;
}

export interface OnlineScore {
  name: string;
  game_id: string;
  difficulty: string | null;
  mode: string | null;
  score: number;
  correct: number | null;
  total: number | null;
  best_streak: number | null;
  duration_ms: number | null;
  created_at: string;
}

export interface AuthError {
  error: string;
}

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export async function apiMe(): Promise<{ configured: boolean; user: OnlineUser | null }> {
  try {
    const res = await fetch("/api/auth/me", { cache: "no-store" });
    return await res.json();
  } catch {
    return { configured: false, user: null };
  }
}

export async function apiSignup(name: string, passcode: string) {
  return postJson("/api/auth/signup", { name, passcode });
}

export async function apiLogin(name: string, passcode: string) {
  return postJson("/api/auth/login", { name, passcode });
}

export async function apiLogout() {
  await postJson("/api/auth/logout", {});
}

/** "retry" means a temporary problem (offline, timeout, busy); "rejected" will never succeed. */
export async function apiSubmitScore(run: RunResult & { clientId?: string; ticket?: string }): Promise<"saved" | "retry" | "rejected"> {
  try {
    const { ok, status } = await postJson("/api/scores", run);
    if (ok) return "saved";
    return status === 429 || status >= 500 ? "retry" : "rejected";
  } catch {
    return "retry";
  }
}

/** Proof that a run begins now; without it a result is not shown on the leaderboard. Retries briefly. */
export async function apiStartRun(gameId: string): Promise<string | undefined> {
  for (const wait of [0, 1500, 4000]) {
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      const { ok, status, data } = await postJson("/api/scores/start", { gameId });
      if (ok) return (data as { ticket?: string }).ticket;
      if (status < 500) return undefined;
    } catch { /* Offline for a moment: try again. */ }
  }
  return undefined;
}

export interface PublicProfile {
  name: string;
  totalScore: number;
  totalRuns: number;
  bestStreak: number;
  games: { game_id: string; best: number; runs: number }[];
  /** Earned from this account's saved games and server-owned community awards. */
  badgeIds: string[];
}

export async function apiUserProfile(
  name: string,
  signal?: AbortSignal,
): Promise<{ configured: boolean; found: boolean; profile?: PublicProfile; error?: string }> {
  try {
    const res = await fetch(`/api/users/${encodeURIComponent(name)}`, { cache: "no-store", signal });
    if (!res.ok) return { configured: true, found: false, error: "service_unavailable" };
    return await res.json();
  } catch {
    return { configured: false, found: false, error: signal?.aborted ? "aborted" : "service_unavailable" };
  }
}

export async function apiTopScores(
  game?: string,
  period: "all" | "month" = "all",
  page = 0
): Promise<{ configured: boolean; scores: OnlineScore[] }> {
  try {
    const params = new URLSearchParams();
    if (game && game !== "all") params.set("game", game);
    if (period === "month") params.set("period", "month");
    params.set("limit", "100");
    if (page > 0) params.set("offset", String(page * 100));
    const res = await fetch(`/api/scores?${params.toString()}`, { cache: "no-store" });
    return await res.json();
  } catch {
    return { configured: false, scores: [] };
  }
}
