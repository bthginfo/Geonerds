import type { DuelAction, DuelReply } from "./protocol";

const TIMEOUT_MS = 6000;

/** One small POST per call. Every failure becomes a reply, so callers never have to catch. */
export async function duelCall(action: DuelAction, keepalive = false): Promise<DuelReply> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch("/api/speed-duel", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action), cache: "no-store", signal: controller.signal, keepalive,
    });
    const data: unknown = await response.json().catch(() => null);
    if (data && typeof data === "object" && typeof (data as { ok?: unknown }).ok === "boolean") return data as DuelReply;
    return { ok: false, configured: true, error: "network" };
  } catch {
    return { ok: false, configured: true, error: "network" };
  } finally {
    clearTimeout(timer);
  }
}
