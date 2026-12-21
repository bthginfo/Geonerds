import type { RunResult } from "@/lib/types";
import { apiSubmitScore } from "@/lib/online";

/**
 * Online scores that could not be saved yet. A short outage must not lose a
 * run, so failed submissions wait here and are sent again on the next visit,
 * reconnect or finished game. The client id makes a repeated send harmless.
 */
const KEY = "geonerds-score-outbox";
const MAX_PENDING = 25;
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export interface PendingScore { userId: string; clientId: string; run: RunResult; ticket?: string }

export function readOutbox(now = Date.now()): PendingScore[] {
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return (parsed as PendingScore[]).filter((entry) => entry?.userId && entry.clientId && entry.run && now - entry.run.createdAt < MAX_AGE_MS);
  } catch { return []; }
}

function writeOutbox(entries: PendingScore[]) {
  try {
    if (entries.length) globalThis.localStorage?.setItem(KEY, JSON.stringify(entries.slice(-MAX_PENDING)));
    else globalThis.localStorage?.removeItem(KEY);
  } catch { /* Without storage the run is still sent once. */ }
}

let flushing: Promise<void> | null = null;

async function flush(userId: string) {
  for (const entry of readOutbox()) {
    if (entry.userId !== userId) continue;
    const outcome = await apiSubmitScore({ ...entry.run, clientId: entry.clientId, ticket: entry.ticket });
    if (outcome === "retry") return;
    writeOutbox(readOutbox().filter((other) => other.clientId !== entry.clientId));
  }
}

export function flushScores(userId: string): Promise<void> {
  flushing ??= flush(userId).finally(() => { flushing = null; });
  return flushing;
}

/** Stores first, then sends, so closing the tab mid-request loses nothing. */
export async function submitScore(userId: string, run: RunResult, ticket?: string): Promise<void> {
  const clientId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  writeOutbox([...readOutbox(), { userId, clientId, run, ticket }]);
  await flushing;
  await flushScores(userId);
}
