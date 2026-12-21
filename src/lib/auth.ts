import { randomBytes, scryptSync, timingSafeEqual, createHmac, randomUUID } from "node:crypto";
import { cookies } from "next/headers";

const SESSION_COOKIE = "gn_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 365; // 1 year

function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be configured in production");
  }
  return "dev-insecure-secret-change-me";
}

// ---- passcode hashing (scrypt) ----

export function hashPasscode(passcode: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(passcode, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPasscode(passcode: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(passcode, salt, 64);
  const original = Buffer.from(hash, "hex");
  return candidate.length === original.length && timingSafeEqual(candidate, original);
}

export function newId(): string {
  return randomUUID();
}

// ---- signed session token: base64url(payload).hmac ----

interface SessionPayload {
  uid: string;
  name: string;
  exp: number;
}

function sign(data: string): string {
  return createHmac("sha256", secret()).update(data).digest("base64url");
}

export function createSessionToken(uid: string, name: string): string {
  const payload: SessionPayload = { uid, name, exp: Date.now() + SESSION_TTL_MS };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as SessionPayload;
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function setSessionCookie(uid: string, name: string) {
  const store = await cookies();
  store.set(SESSION_COOKIE, createSessionToken(uid, name), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

// ---- run tickets: proof of when a leaderboard run began ----

/** Longer than unsent results wait in the browser (see score-outbox.ts), plus a day of play. */
const TICKET_TTL_MS = 1000 * 60 * 60 * 24 * 16;

export interface RunTicket { uid: string; game: string; at: number; id: string }

export function createRunTicket(uid: string, game: string, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ uid, game, at: now, id: randomUUID() } satisfies RunTicket)).toString("base64url");
  return `${body}.${sign(`run-ticket:${body}`)}`;
}

/** Null unless this server issued the ticket to this account for this game. */
export function verifyRunTicket(value: unknown, uid: string, game: string, now = Date.now()): RunTicket | null {
  if (typeof value !== "string" || value.length > 1000) return null;
  const [body, signature] = value.split(".");
  if (!body || !signature) return null;
  const given = Buffer.from(signature), expected = Buffer.from(sign(`run-ticket:${body}`));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const ticket = JSON.parse(Buffer.from(body, "base64url").toString()) as RunTicket;
    return ticket.uid === uid && ticket.game === game && ticket.at <= now && now - ticket.at < TICKET_TTL_MS ? ticket : null;
  } catch { return null; }
}
