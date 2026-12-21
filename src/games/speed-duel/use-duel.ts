"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { newRunSeed } from "@/lib/random";
import { ANSWER_MS, DUEL_LENGTH, botAnswers, buildDuel, newMatch, settle, submit, type BotStrength, type DuelAnswer, type DuelQuestion, type MatchCore, type RivalKind } from "./engine";
import { duelCall } from "./api";
import { PROTOCOL, outcomeFor, promptKey, type DuelAction, type DuelPlayer, type DuelReply, type DuelView } from "./protocol";

/** A running duel as the screen sees it, whoever is on the other end. The player is always "me". */
export interface Duel {
  key: string;
  rivalKind: RivalKind;
  me: DuelPlayer;
  rival: DuelPlayer;
  questions: DuelQuestion[];
  length: number;
  q: number;
  /** On this device's clock. */
  qAt: number;
  mine: DuelAnswer[];
  theirs: DuelAnswer[];
  rivalAnswered: boolean;
  outcome: "win" | "loss" | "draw" | null;
  rivalLeft: boolean;
  again: { me: boolean; rival: boolean };
}

export type DuelPhase =
  | { name: "menu"; error?: "invalid_name" | "room_not_found" | "rate_limited" | "offline" | "network" }
  | { name: "searching"; since: number }
  | { name: "hosting"; code: string }
  | { name: "duel"; duel: Duel; notice?: "no_server" | "nobody" };

const SEARCH_MS = 8_000;
const POLL_MS = 1_000;
const ROOM_POLL_MS = 2_000;
/** After a match the seat is kept warm this long for a rematch. */
const REMATCH_MS = 45_000;
const GHOST_KEY = "geonerds-duel-recordings";

function seenGhosts(): string[] {
  try { const list: unknown = JSON.parse(localStorage.getItem(GHOST_KEY) ?? "[]"); return Array.isArray(list) ? list.filter((id): id is string => typeof id === "string").slice(0, 12) : []; } catch { return []; }
}
/** The prompt this page already holds, so the server need not send the picture again. */
function promptHeld(duel: Duel | null): { have?: number } {
  return duel?.questions[duel.q]?.prompt ? { have: promptKey(Number(duel.key.split(":").pop()), duel.q) } : {};
}
/** Own runs and recordings already met are skipped next time. Kept on this device only. */
function rememberGhost(id: string) {
  try { localStorage.setItem(GHOST_KEY, JSON.stringify([id, ...seenGhosts().filter((x) => x !== id)].slice(0, 12))); } catch { /* Private mode: a recording may repeat. */ }
}

export function useDuel() {
  const [phase, setPhase] = useState<DuelPhase>({ name: "menu" });
  /** Bumped on every new start; late replies of an abandoned one are dropped. */
  const run = useRef(0);
  const seat = useRef<{ id: string; token: string } | null>(null);
  const timers = useRef(new Set<number>());
  const clock = useRef({ offset: 0, trip: Infinity });
  const local = useRef<{ core: MatchCore; answers: DuelAnswer[]; solo: { id: string; token: string } | null } | null>(null);
  const current = useRef<Duel | null>(null);

  const later = useCallback((work: () => void, ms: number) => {
    const id = window.setTimeout(() => { timers.current.delete(id); work(); }, ms);
    timers.current.add(id);
  }, []);
  const clearTimers = useCallback(() => { for (const id of timers.current) { window.clearTimeout(id); window.clearInterval(id); } timers.current.clear(); }, []);

  const show = useCallback((duel: Duel, notice?: "no_server" | "nobody") => { current.current = duel; setPhase((old) => ({ name: "duel", duel, notice: notice ?? (old.name === "duel" && old.duel.key === duel.key ? old.notice : undefined) })); }, []);

  /** Sends one action and keeps the best estimate of the server clock. */
  const send = useCallback(async (action: Parameters<typeof duelCall>[0]): Promise<DuelReply> => {
    const start = Date.now();
    const reply = await duelCall(action);
    const end = Date.now();
    if (reply.ok && end - start <= clock.current.trip + 20) clock.current = { trip: end - start, offset: reply.now - (start + end) / 2 };
    return reply;
  }, []);

  const release = useCallback(() => {
    run.current++;
    clearTimers();
    const held = seat.current;
    seat.current = null; local.current = null;
    if (held) void duelCall({ action: "leave", ...held }, true);
  }, [clearTimers]);

  // Leaving the page or the game frees the seat at once instead of after a timeout.
  useEffect(() => {
    const hide = () => { if (seat.current) { void duelCall({ action: "leave", ...seat.current }, true); } };
    window.addEventListener("pagehide", hide);
    return () => { window.removeEventListener("pagehide", hide); release(); };
  }, [release]);

  // ── GeoBot and recordings, played on this device ──
  const startLocal = useCallback((opts: { seed: string; me: DuelPlayer; rival: DuelPlayer; kind: RivalKind; answers: DuelAnswer[]; length: number; solo?: { id: string; token: string }; notice?: "no_server" | "nobody" }) => {
    clearTimers();
    const questions = buildDuel(opts.seed);
    const game = { core: newMatch(Date.now(), opts.length), answers: opts.answers, solo: opts.solo ?? null };
    local.current = game;
    const view = (core: MatchCore): Duel => ({
      key: `${opts.seed}:${run.current}`, rivalKind: opts.kind, me: opts.me, rival: opts.rival, questions, length: opts.length, q: core.q, qAt: core.qAt,
      mine: core.a, theirs: core.a.length > core.q || core.winner ? core.b : core.b.slice(0, core.q), rivalAnswered: core.b.length > core.q,
      outcome: core.winner ? outcomeFor(core.winner, "a") : null, rivalLeft: false, again: { me: false, rival: false },
    });
    show(view(game.core), opts.notice);
    const id = window.setInterval(() => {
      if (local.current !== game) return;
      const now = Date.now(), before = game.core;
      let core = before;
      const next = game.answers[core.q];
      if (!core.winner && core.b.length === core.q && next && now >= core.qAt + next[1]) core = { ...core, b: [...core.b, next] };
      core = settle(core, questions, now);
      if (core === before) return;
      game.core = core;
      if (core.winner) {
        window.clearInterval(id); timers.current.delete(id);
        if (game.solo) {
          const { solo } = game;
          seat.current = null;
          void duelCall({ action: "finish", ...solo, answers: core.a }).then((reply) => { if (reply.ok && "saved" in reply && reply.saved) rememberGhost(reply.saved); });
        }
      }
      show(view(core));
    }, 80);
    timers.current.add(id);
  }, [clearTimers, show]);

  const playBot = useCallback((strength: BotStrength, me: DuelPlayer, opts: { seed?: string; solo?: { id: string; token: string }; notice?: "no_server" | "nobody" } = {}) => {
    if (!opts.solo) release();
    const seed = opts.seed ?? newRunSeed();
    startLocal({ seed, me, rival: { name: "GeoBot", guest: false }, kind: strength, answers: botAnswers(seed, strength), length: 15, solo: opts.solo, notice: opts.notice });
  }, [release, startLocal]);

  // ── Live matches ──
  const liveDuel = useCallback((view: DuelView): Duel => {
    const key = `${view.id}:${view.game}`, old = current.current;
    const same = old?.key === key ? old : null;
    // An answer already given here counts even if this reply left the server before it arrived.
    const questions = view.asked!.map((asked, i): DuelQuestion => {
      const answer = asked.answer ?? same?.questions[i]?.answer ?? "";
      return { kind: asked.kind, options: asked.options, answer, correct: asked.options.indexOf(answer), prompt: (i === view.q ? view.prompt : undefined) ?? same?.questions[i]?.prompt };
    });
    const sent = same && same.q === view.q && same.mine.length > view.mine!.length ? same.mine : view.mine!;
    return {
      key, rivalKind: "live", me: view.me, rival: view.rival!, questions, length: DUEL_LENGTH,
      q: view.q!, qAt: view.qAt! - clock.current.offset, mine: sent, theirs: view.theirs!, rivalAnswered: Boolean(view.rivalAnswered),
      outcome: view.outcome ?? null, rivalLeft: Boolean(view.rivalLeft), again: view.again ?? { me: false, rival: false },
    };
  }, []);

  const watch = useCallback((id: number, token: string, me: DuelPlayer, since: number) => {
    let doneAt = 0, failures = 0;
    const loop = async () => {
      if (run.current !== id || !seat.current) return;
      const held = seat.current;
      const waiting = !current.current;
      const giveUp = since > 0 && waiting && Date.now() - since > SEARCH_MS;
      const reply = await send(giveUp ? { action: "solo", ...held, skip: seenGhosts() } : { action: "poll", ...held, ...promptHeld(current.current) });
      if (run.current !== id) return;
      if (!reply.ok) {
        failures++;
        if (failures >= 8 || (waiting && since > 0 && failures >= 3)) {
          seat.current = null;
          if (waiting && since > 0) playBot("medium", me, { notice: "no_server" });
          else setPhase({ name: "menu", error: "network" });
          return;
        }
        later(loop, POLL_MS * 1.5);
        return;
      }
      failures = 0;
      if ("solo" in reply) {
        const { solo } = reply, own = { id: solo.id, token: held.token };
        if (solo.ghost && solo.ghost.answers.length) {
          rememberGhost(solo.ghost.id);
          startLocal({ seed: solo.seed, me, rival: { name: solo.ghost.name, guest: solo.ghost.guest }, kind: "ghost", answers: solo.ghost.answers, length: solo.ghost.answers.length, solo: own, notice: "nobody" });
        } else playBot("medium", me, { seed: solo.seed, solo: own, notice: "nobody" });
        return;
      }
      if (!("match" in reply)) {
        seat.current = null;
        if (current.current?.outcome) show({ ...current.current, rivalLeft: true });
        else setPhase({ name: "menu", error: "network" });
        return;
      }
      const { match } = reply;
      seat.current = { id: match.id, token };
      if (match.status === "waiting") { later(loop, since > 0 ? POLL_MS + Math.random() * 150 : ROOM_POLL_MS); return; }
      show(liveDuel(match));
      if (match.status !== "done") doneAt = 0;
      else {
        doneAt ||= Date.now();
        if (match.rivalLeft || Date.now() - doneAt > REMATCH_MS) { if (!match.rivalLeft) { release(); show({ ...liveDuel(match), rivalLeft: true }); } return; }
      }
      later(loop, match.status === "done" ? POLL_MS * 1.5 : POLL_MS);
    };
    later(loop, since > 0 ? POLL_MS : ROOM_POLL_MS);
  }, [later, liveDuel, playBot, release, send, show, startLocal]);

  const enter = useCallback(async (action: Extract<DuelAction, { v: number }>, me: DuelPlayer) => {
    release();
    current.current = null;
    clock.current = { offset: 0, trip: Infinity };
    const id = run.current, since = Date.now();
    if (action.action !== "create") setPhase({ name: "searching", since });
    const reply = await send(action);
    if (run.current !== id) {
      if (reply.ok && "match" in reply && reply.token) void duelCall({ action: "leave", id: reply.match.id, token: reply.token }, true);
      return;
    }
    if (!reply.ok || !("match" in reply) || !reply.token) {
      const error = reply.ok ? "network" : reply.error;
      if (error === "invalid_name" || error === "room_not_found" || error === "rate_limited") setPhase({ name: "menu", error });
      else if (action.action === "find") playBot("medium", me, { notice: "no_server" });
      else setPhase({ name: "menu", error: !reply.ok && !reply.configured ? "offline" : "network" });
      return;
    }
    const { match, token } = reply;
    seat.current = { id: match.id, token };
    if (match.status === "active") show(liveDuel(match));
    else if (match.code) setPhase({ name: "hosting", code: match.code });
    watch(id, token, match.me, action.action === "find" ? since : 0);
  }, [liveDuel, playBot, release, send, show, watch]);

  const answer = useCallback((choice: number) => {
    const duel = current.current, now = Date.now();
    if (!duel || duel.outcome || duel.mine.length > duel.q || now < duel.qAt || now > duel.qAt + ANSWER_MS) return;
    const ms = Math.round(now - duel.qAt);
    if (duel.rivalKind !== "live") {
      const game = local.current;
      if (!game) return;
      const result = submit(game.core, "a", duel.q, choice, ms, now);
      if ("error" in result) return;
      game.core = result.match;
      show({ ...duel, mine: result.match.a, theirs: game.core.b });
      return;
    }
    show({ ...duel, mine: [...duel.mine, [choice, ms]] });
    const id = run.current, held = seat.current;
    if (!held) return;
    const game = Number(duel.key.split(":").pop());
    const attempt = async (left: number) => {
      const reply = await send({ action: "answer", ...held, game, q: duel.q, choice, ms, ...promptHeld(current.current) });
      if (run.current !== id) return;
      if (reply.ok && "match" in reply) { if (`${reply.match.id}:${reply.match.game}` === current.current?.key) show(liveDuel(reply.match)); }
      else if (left > 0) later(() => void attempt(left - 1), 400);
    };
    void attempt(3);
  }, [later, liveDuel, send, show]);

  const askAgain = useCallback(async () => {
    const held = seat.current, id = run.current, duel = current.current;
    if (!held || !duel) return;
    show({ ...duel, again: { ...duel.again, me: true } });
    const reply = await send({ action: "again", ...held });
    if (run.current === id && reply.ok && "match" in reply && reply.match.status !== "waiting") show(liveDuel(reply.match));
  }, [liveDuel, send, show]);

  const toMenu = useCallback(() => { release(); current.current = null; setPhase({ name: "menu" }); }, [release]);

  return { phase, find: (me: DuelPlayer) => enter({ action: "find", v: PROTOCOL, name: me.name }, me), host: (me: DuelPlayer) => enter({ action: "create", v: PROTOCOL, name: me.name }, me), join: (me: DuelPlayer, code: string) => enter({ action: "join", v: PROTOCOL, name: me.name, code }, me), playBot, answer, askAgain, toMenu };
}
