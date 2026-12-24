"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Loader2, Play, RefreshCw, Trophy, Zap } from "lucide-react";
import { useT } from "@/i18n/I18nProvider";
import { useAuth } from "@/store/auth";
import { AuthForm } from "@/components/account/auth-form";
import { CoverArt } from "@/components/home/game-art";
import { PageHead } from "@/components/layout/page-head";
import { Button } from "@/components/ui/button";
import { getGame } from "@/games/registry";
import { gameStyle } from "@/games/look";
import { apiActGeoChallenge, apiGeoChallenges, apiGeoOpenChallenges } from "@/lib/challenge-online";
import type { GeoChallenge, GeoChallengeAction } from "@/lib/challenges";
import { cn, dateLocale } from "@/lib/utils";
import { CHALLENGE_CHANGED_EVENT, notifyChallengeMutation } from "@/hooks/use-challenge-notifications";
import { challengeBotLabel, challengeError, challengeRoundsLabel, isBotChallenge } from "./challenge-ui";
import { ChallengeForm } from "./challenge-form";
import { ChallengeInvite } from "./challenge-invite";
import { ChallengeSummary } from "./challenge-summary";
import { ChallengeShareLink } from "./challenge-share-link";

type Tab = "incoming" | "active" | "sent" | "results";
const TAB_NAMES = { incoming: { de: "Neu", en: "New" }, active: { de: "Laufend", en: "Running" }, sent: { de: "Gesendet", en: "Sent" }, results: { de: "Verlauf", en: "History" } };
const linkClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground";
const PANEL = "min-w-0 rounded-3xl bg-card p-5 ring-1 ring-inset ring-border/60 sm:p-6";

function matchesTab(challenge: GeoChallenge, tab: Tab) {
  return tab === "incoming" ? challenge.status === "pending" && challenge.direction === "received" : tab === "sent" ? challenge.status === "pending" && challenge.direction === "sent" : tab === "active" ? challenge.status === "active" : !["pending", "active"].includes(challenge.status);
}

export function ChallengeDashboard() {
  const { locale } = useT();
  const { user, loaded, configured } = useAuth();
  const searchParams = useSearchParams();
  const initialOpponent = (searchParams.get("opponent") ?? "").slice(0, 20);
  const initialBot = searchParams.get("opponentType") === "bot";
  const inviteId = searchParams.get("invite") || searchParams.get("challenge");

  const de = locale === "de";
  return (
    <div className="geo-page flex-1">
      <PageHead
        title={de ? "Duelle" : "Duels"}
        text={de ? "Gleiche Fragen für beide. Live gegeneinander oder jeder, wann es passt." : "The same questions for both. Play live, or each in your own time."}
        action={<Link href="/leaderboard?scope=duels" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-4 text-sm font-semibold ring-1 ring-inset ring-border/60 hover:bg-muted"><Trophy className="h-4 w-4 text-amber-500" aria-hidden />{de ? "Duell-Bestenliste" : "Duel leaderboard"}</Link>}
      />
      <div className="mt-6 space-y-8 lg:space-y-10">
        {inviteId && <ChallengeInvite key={`invitation:${inviteId}:${user?.id ?? "guest"}`} challengeId={inviteId} />}
        {!inviteId && !initialOpponent && <LiveDuel />}
        {/* Sibling keys include section identity; an account ID alone collides with the lobby. */}
        {!loaded ? <Loading label={de ? "Konto wird geladen …" : "Loading account …"} />
          : !configured ? (
            <section className={PANEL}><h2 className="geo-section-title">{de ? "Einladungen sind gerade nicht möglich" : "Invitations are not available right now"}</h2><p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{challengeError("not_configured", locale)}</p><Button variant="secondary" onClick={() => void useAuth.getState().refresh().catch(() => undefined)} className="mt-4">{de ? "Erneut prüfen" : "Check again"}</Button></section>
          ) : user ? <MyChallenges key={`my-challenges:${user.id}`} ownerId={user.id} initialOpponent={initialOpponent} initialBot={initialBot} />
            : !inviteId && <GuestIntro />}
        {loaded && configured && <OpenChallengeLobby key={`open-lobby:${user?.id ?? "guest"}`} ownerId={user?.id} />}
      </div>
    </div>
  );
}

/** The quickest way to a rival: no account, about a minute. */
function LiveDuel() {
  const { t, locale } = useT();
  const de = locale === "de";
  return (
    <section aria-labelledby="live-duel" className="game-scope relative isolate overflow-hidden rounded-[28px] bg-[#0d2136] text-white sm:flex sm:min-h-80 sm:items-center" style={gameStyle("speed-duel")}>
      <div className="relative aspect-[2/1] sm:absolute sm:inset-y-0 sm:right-0 sm:-z-10 sm:aspect-auto sm:w-[62%]">
        <CoverArt eager id="speed-duel" gradient="from-orange-500 via-rose-500 to-fuchsia-600" sizes="(min-width: 640px) 690px, 96vw" className="!absolute inset-0 [&>img]:object-[50%_22%]" />
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#0d2136] to-transparent sm:inset-y-0 sm:left-0 sm:h-auto sm:w-1/2 sm:bg-gradient-to-r" />
      </div>
      <div className="p-5 pt-0 sm:w-[46%] sm:max-w-lg sm:py-8 sm:pl-8 sm:pr-0">
        <h2 id="live-duel" className="font-display text-3xl font-bold leading-none sm:text-4xl">{t("games.speed-duel.name")}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-white/90 sm:text-base">{de ? "Live gegen echte Menschen, mit Freunden über einen Raumcode oder gegen GeoBot. Dauert etwa eine Minute, ohne Konto." : "Live against real people, with friends through a room code, or against GeoBot. Takes about a minute, no account needed."}</p>
        <Link href="/play/speed-duel" className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-white px-6 font-semibold text-slate-950 hover:bg-white/90"><Zap className="h-4 w-4 fill-current" aria-hidden />{de ? "Gegner finden" : "Find an opponent"}</Link>
      </div>
    </section>
  );
}

function GuestIntro() {
  const { locale } = useT();
  const de = locale === "de";
  const steps = de
    ? ["Such dir eines der Duell-Spiele aus und lade jemanden ein, per Link, Namen oder Zufall.", "Beide bekommen dieselben Fragen und spielen, wann es passt.", "Wer mehr Punkte holt, gewinnt. Siege zählen für die Duell-Bestenliste."]
    : ["Pick one of the duel games and invite somebody by link, by name or at random.", "Both of you get the same questions and play whenever it suits.", "The higher score wins, and wins count for the duel leaderboard."];
  return (
    <section aria-labelledby="own-pace" className="grid items-start gap-6 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
      <div>
        <h2 id="own-pace" className="font-display text-3xl font-bold leading-tight">{de ? "Im eigenen Tempo" : "In your own time"}</h2>
        <ol className="mt-5 space-y-4">
          {steps.map((step, index) => <li key={step} className="flex gap-4"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary font-display text-lg font-bold text-primary-foreground" aria-hidden>{index + 1}</span><span className="pt-1.5 text-base leading-relaxed">{step}</span></li>)}
        </ol>
        <p className="mt-5 text-[15px] leading-relaxed text-muted-foreground">{de ? "Dafür brauchst du ein kostenloses Konto. Wer deinen Link bekommt, kann auch ohne Konto mitspielen." : "This needs a free account. Whoever gets your link can join without one."}</p>
      </div>
      <div className={PANEL}><AuthForm initialMode="signup" /></div>
    </section>
  );
}

function MyChallenges({ ownerId, initialOpponent, initialBot }: { ownerId: string; initialOpponent: string; initialBot: boolean }) {
  const { locale } = useT();
  const [challenges, setChallenges] = useState<GeoChallenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [success, setSuccess] = useState("");
  const [tab, setTab] = useState<Tab>("incoming");
  const [limit, setLimit] = useState(6);
  const [busyId, setBusyId] = useState<string>();
  const sequence = useRef(0);
  const mounted = useRef(true);
  const mutationLock = useRef(false);
  const userSelectedTab = useRef(false);
  const initialTabSet = useRef(false);

  const load = useCallback(async (quiet = false) => {
    if (useAuth.getState().user?.id !== ownerId) return;
    const request = ++sequence.current;
    const current = () => mounted.current && request === sequence.current && useAuth.getState().user?.id === ownerId;
    if (!quiet) setLoading(true);
    try {
      const data = await apiGeoChallenges();
      if (!current()) return;
      setError(!data.configured ? "not_configured" : data.error);
      if (!data.error) {
        const entries = data.challenges.slice(0, 100);
        setChallenges(entries);
        if (!initialTabSet.current && !userSelectedTab.current) {
          setTab((Object.keys(TAB_NAMES) as Tab[]).find((item) => entries.some((entry) => matchesTab(entry, item))) ?? "incoming");
          initialTabSet.current = true;
        }
      }
      if (data.error === "unauthorized") void useAuth.getState().refresh().catch(() => undefined);
    } catch { if (current()) setError("network_error"); }
    finally { if (current()) setLoading(false); }
  }, [ownerId]);

  useEffect(() => {
    mounted.current = true;
    void load();
    const refresh = () => { if (document.visibilityState === "visible" && !mutationLock.current) void load(true); };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    window.addEventListener(CHALLENGE_CHANGED_EVENT, refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { mounted.current = false; sequence.current += 1; clearInterval(timer); window.removeEventListener("focus", refresh); window.removeEventListener(CHALLENGE_CHANGED_EVENT, refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [load]);

  async function act(id: string, action: GeoChallengeAction) {
    if (mutationLock.current || useAuth.getState().user?.id !== ownerId) return;
    mutationLock.current = true;
    sequence.current += 1;
    setBusyId(id);
    setError(undefined);
    setSuccess("");
    try {
      const data = await apiActGeoChallenge(id, action);
      if (!mounted.current || useAuth.getState().user?.id !== ownerId) return;
      if (!data.ok) {
        setError(data.error ?? "request_failed");
        if (data.error === "unauthorized") void useAuth.getState().refresh().catch(() => undefined);
      } else {
        setSuccess(action === "accept" ? (locale === "de" ? "Angenommen. Du kannst deinen Versuch jetzt spielen." : "Accepted. You can play your attempt now.") : action === "decline" ? (locale === "de" ? "Einladung abgelehnt." : "Invitation declined.") : (locale === "de" ? "Einladung zurückgezogen." : "Invitation cancelled."));
        if (action === "accept") { setTab("active"); setLimit(6); }
        await load(true);
        notifyChallengeMutation();
      }
    } catch { if (mounted.current) setError("network_error"); }
    finally { mutationLock.current = false; if (mounted.current) setBusyId(undefined); }
  }

  const visible = challenges.filter((entry) => matchesTab(entry, tab));
  const results = challenges.filter((entry) => entry.status === "resolved" && !entry.viewerIsGuest && !entry.opponentIsGuest && !isBotChallenge(entry));
  const de = locale === "de";
  const empty = tab === "incoming" ? (de ? "Keine neuen Einladungen. GeoBot ist jederzeit bereit." : "No new invitations. GeoBot is always ready.")
    : tab === "active" ? (de ? "Gerade läuft kein Duell. Eins gegen GeoBot kannst du sofort spielen." : "No duel is running. One against GeoBot can start right away.")
      : tab === "sent" ? (de ? "Keine Einladung wartet auf eine Antwort." : "No invitation is waiting for an answer.")
        : (de ? "Hier sammeln sich deine beendeten Duelle." : "Your finished duels collect here.");
  const tally = (["win", "loss", "draw"] as const).map((outcome) => results.filter((entry) => entry.viewerOutcome === outcome).length);

  return <div className="grid min-w-0 grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-10">
    <div id="challenge-launcher" key={`challenge-launcher:${ownerId}`} className="min-w-0 scroll-mt-24"><ChallengeForm key={`challenge-form:${ownerId}:${initialOpponent}:${initialBot}`} initialOpponent={initialOpponent} initialBot={initialBot} onCreated={(_id, method) => { userSelectedTab.current = true; setTab(method === "bot" ? "active" : "sent"); setLimit(6); void load(true); notifyChallengeMutation(); }} /></div>
    <section key={`my-challenges-list:${ownerId}`} aria-labelledby="my-challenges-title" className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="my-challenges-title" className="geo-section-title">{de ? "Deine Duelle" : "Your duels"}</h2>
          {results.length > 0 && <p className="mt-1 text-sm text-muted-foreground">{de ? `${tally[0]} gewonnen, ${tally[1]} verloren, ${tally[2]} unentschieden` : `${tally[0]} won, ${tally[1]} lost, ${tally[2]} drawn`}</p>}
        </div>
        <Button variant="secondary" size="icon" className="rounded-full" disabled={loading || busyId !== undefined} onClick={() => void load()} aria-label={de ? "Duelle neu laden" : "Reload duels"}><RefreshCw className={cn("h-4 w-4", loading && "animate-spin motion-reduce:animate-none")} aria-hidden /></Button>
      </div>
      <div className="geo-segmented mt-4 !grid grid-cols-4" role="group" aria-label={de ? "Duelle filtern" : "Filter duels"}>
        {(Object.keys(TAB_NAMES) as Tab[]).map((item) => {
          const count = challenges.filter((entry) => matchesTab(entry, item)).length;
          return <button key={item} type="button" aria-pressed={tab === item} onClick={() => { userSelectedTab.current = true; setTab(item); setLimit(6); }} className="geo-segment min-w-0 !gap-1 !px-1 !text-[13px] sm:!text-sm">{TAB_NAMES[item][locale]}{count > 0 && <span className={cn("tabular-nums", item === "incoming" ? "grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-xs text-primary-foreground" : "text-muted-foreground")}>{count}</span>}</button>;
        })}
      </div>
      {success && <p role="status" className="mt-4 flex items-start gap-2 text-[15px] leading-relaxed"><Check className="mt-1 h-4 w-4 shrink-0 text-success" aria-hidden />{success}</p>}
      {error && <div className="mt-4 rounded-2xl bg-danger/10 p-4"><p role="alert" className="text-sm leading-relaxed text-danger">{challengeError(error, locale)}</p><Button variant="secondary" disabled={loading} onClick={() => void load()} className="mt-3">{de ? "Erneut laden" : "Try again"}</Button></div>}
      {loading && !challenges.length ? <Loading label={de ? "Duelle werden geladen …" : "Loading duels …"} />
        : visible.length ? <ul className="mt-4 space-y-3">{visible.slice(0, limit).map((entry) => <li key={entry.id}><ChallengeCard challenge={entry} busy={busyId !== undefined} busyHere={busyId === entry.id} onAct={act} /></li>)}</ul>
          : !error && <p className="mt-4 rounded-3xl bg-muted px-5 py-8 text-center text-[15px] leading-relaxed text-muted-foreground">{empty}</p>}
      {visible.length > limit && <Button variant="secondary" className="mt-4 w-full" onClick={() => setLimit((value) => Math.min(value + 6, 100))}>{de ? "Weitere anzeigen" : "Show more"}</Button>}
    </section>
  </div>;
}

function ChallengeCard({ challenge, busy, busyHere, onAct }: { challenge: GeoChallenge; busy: boolean; busyHere: boolean; onAct: (id: string, action: GeoChallengeAction) => Promise<void> }) {
  const { t, locale } = useT();
  const [expanded, setExpanded] = useState(false);
  const expired = Date.parse(challenge.expiresAt) <= Date.now() || challenge.status === "expired";
  const resolved = challenge.status === "resolved";
  const bot = isBotChallenge(challenge);
  const status = expired && !resolved ? (locale === "de" ? "Abgelaufen" : "Expired") : challenge.status === "pending" ? challenge.direction === "received" ? (locale === "de" ? "Neue Einladung" : "New invitation") : (locale === "de" ? "Wartet auf Annahme" : "Awaiting acceptance") : challenge.status === "active" ? challenge.viewerAttempted ? bot ? (locale === "de" ? "Gespielt, Vergleich wird geladen" : "Played, loading the comparison") : (locale === "de" ? "Gespielt, dein Gegenüber ist dran" : "Played, your opponent is up") : challenge.viewerStarted ? (locale === "de" ? "Versuch begonnen" : "Attempt started") : (locale === "de" ? "Dein Versuch ist bereit" : "Your attempt is ready") : resolved ? challenge.viewerOutcome === "win" ? (locale === "de" ? "Gewonnen" : "You won") : challenge.viewerOutcome === "loss" ? bot ? (locale === "de" ? "GeoBot gewinnt" : "GeoBot won") : (locale === "de" ? "Dein Gegenüber gewinnt" : "Opponent won") : (locale === "de" ? "Unentschieden" : "Draw") : challenge.status === "declined" ? (locale === "de" ? "Abgelehnt" : "Declined") : (locale === "de" ? "Zurückgezogen" : "Cancelled");
  const rival = challenge.opponentName;
  const de = locale === "de";
  const unranked = bot ? `${de ? "Stärke" : "Strength"} ${challengeBotLabel(challenge, locale).toLocaleLowerCase(locale)}` : challenge.viewerIsGuest || challenge.opponentIsGuest ? (de ? "Gastspiel ohne Wertung" : "Unranked guest game") : "";
  const due = new Date(challenge.expiresAt).toLocaleDateString(dateLocale(locale), { day: "numeric", month: "short" });
  return <article className="min-w-0 rounded-3xl bg-card p-4 ring-1 ring-inset ring-border/60">
    <div className="flex min-w-0 items-start gap-3">
      <CoverArt id={challenge.gameId} gradient={getGame(challenge.gameId)?.gradient} sizes="112px" className="h-16 w-[6.4rem] shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <h3 className="break-words font-semibold leading-snug">{rival ? <>{de ? "Gegen" : "Against"} {bot || challenge.opponentIsGuest ? rival : <Link href={`/u/${encodeURIComponent(rival)}`} className="text-primary hover:underline">{rival}</Link>}{challenge.opponentIsGuest && ` (${de ? "Gast" : "guest"})`}</> : (de ? "Wartet auf ein Gegenüber" : "Waiting for an opponent")}</h3>
        <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{t(`games.${challenge.gameId}.name`)}, {challengeRoundsLabel(challenge.rounds, locale)}</p>
        <p className={cn("mt-1.5 text-sm font-semibold leading-snug", challenge.status === "active" && !expired ? "text-primary" : challenge.viewerOutcome === "win" ? "text-success" : "text-foreground")}>{status}</p>
        {(unranked || (["pending", "active"].includes(challenge.status) && !expired)) && <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{[unranked, ["pending", "active"].includes(challenge.status) && !expired && (challenge.status === "pending" ? (de ? `offen bis ${due}` : `open until ${due}`) : (de ? `spielbar bis ${due}` : `playable until ${due}`))].filter(Boolean).join(", ")}</p>}
      </div>
    </div>
    {challenge.status === "pending" && !expired && <div className="mt-3 flex flex-wrap gap-2">{challenge.direction === "received" ? <><Button className="flex-1" disabled={busy} onClick={() => void onAct(challenge.id, "accept")}>{busyHere && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{de ? "Annehmen" : "Accept"}</Button><Button className="flex-1" variant="secondary" disabled={busy} onClick={() => void onAct(challenge.id, "decline")}>{de ? "Ablehnen" : "Decline"}</Button></> : <Button variant="secondary" disabled={busy} onClick={() => void onAct(challenge.id, "cancel")}>{de ? "Zurückziehen" : "Withdraw"}</Button>}</div>}
    {challenge.status === "active" && !expired && !challenge.viewerAttempted && <Link href={`/play/${challenge.gameId}?challenge=${encodeURIComponent(challenge.id)}`} className={cn("mt-3 w-full", linkClass)}><Play className="h-4 w-4 fill-current" aria-hidden />{challenge.viewerStarted ? (de ? "Stand ansehen" : "See your run") : (de ? "Jetzt spielen" : "Play now")}</Link>}
    <div className="mt-1 flex flex-wrap gap-x-5"><Link href={`/challenges?invite=${encodeURIComponent(challenge.id)}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">{resolved ? (de ? "Ergebnisse vergleichen" : "Compare results") : (de ? "Details" : "Details")}</Link>{!resolved && <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className="min-h-11 rounded text-sm font-semibold text-muted-foreground hover:text-foreground">{expanded ? (de ? "Einstellungen ausblenden" : "Hide settings") : (de ? "Einstellungen" : "Settings")}</button>}</div>
    {expanded && <div className="mt-2"><ChallengeSummary challenge={challenge} />{challenge.sharePath && challenge.status === "pending" && !expired && <div className="mt-3"><ChallengeShareLink path={challenge.sharePath} /></div>}</div>}
  </article>;
}

function OpenChallengeLobby({ ownerId }: { ownerId?: string }) {
  const { locale, t } = useT();
  const [entries, setEntries] = useState<GeoChallenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [limit, setLimit] = useState(8);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setLoading(true);
    try {
      const data = await apiGeoOpenChallenges(request.signal);
      if (request.signal.aborted || useAuth.getState().user?.id !== ownerId) return;
      setError(!data.configured ? "not_configured" : data.error);
      if (!data.error) setEntries(data.challenges.filter((entry) => entry.status === "pending" && Date.parse(entry.expiresAt) > Date.now()).slice(0, 50));
    } catch { if (!request.signal.aborted) setError("network_error"); }
    finally { if (!request.signal.aborted) setLoading(false); }
  }, [ownerId]);

  useEffect(() => {
    void load();
    const refresh = () => { if (document.visibilityState === "visible") void load(); };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    window.addEventListener(CHALLENGE_CHANGED_EVENT, refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { controller.current?.abort(); clearInterval(timer); window.removeEventListener("focus", refresh); window.removeEventListener(CHALLENGE_CHANGED_EVENT, refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [load]);

  const de = locale === "de";
  // Guests cannot take an open seat, so an empty list would only be noise for them.
  if (!ownerId && !entries.length) return null;
  return <section id="open-challenges" aria-labelledby="open-challenges-title" className="min-w-0 scroll-mt-24">
    <div className="flex items-center justify-between gap-3"><div className="min-w-0"><h2 id="open-challenges-title" className="geo-section-title">{de ? "Offene Duelle" : "Open duels"}</h2><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{ownerId ? (de ? "Hier sucht jemand ein Gegenüber." : "Somebody here is looking for an opponent.") : (de ? "Melde dich an, um einen freien Platz zu übernehmen." : "Sign in to take an open seat.")}</p></div><Button variant="secondary" size="icon" className="rounded-full" disabled={loading} onClick={() => void load()} aria-label={de ? "Offene Duelle neu laden" : "Reload open duels"}><RefreshCw className={cn("h-4 w-4", loading && "animate-spin motion-reduce:animate-none")} aria-hidden /></Button></div>
    {error && <div className="mt-4 rounded-2xl bg-danger/10 p-4"><p role="alert" className="text-sm text-danger">{challengeError(error, locale)}</p><Button variant="secondary" disabled={loading} onClick={() => void load()} className="mt-3">{de ? "Erneut laden" : "Try again"}</Button></div>}
    {loading && !entries.length ? <Loading label={de ? "Offene Duelle werden geladen …" : "Loading open duels …"} /> : entries.length ? (
      <ul className="mt-4 grid gap-3 md:grid-cols-2">{entries.slice(0, limit).map((entry) => (
        <li key={entry.id} className="flex min-w-0 items-center gap-3 rounded-3xl bg-card p-3 pr-4 ring-1 ring-inset ring-border/60">
          <CoverArt id={entry.gameId} gradient={getGame(entry.gameId)?.gradient} sizes="112px" className="h-14 w-[5.6rem] shrink-0 rounded-xl max-[420px]:w-16" />
          <div className="min-w-0 flex-1"><h3 className="break-words font-semibold leading-snug [overflow-wrap:anywhere]">{entry.challengerName}</h3><p className="mt-0.5 text-sm leading-snug text-muted-foreground">{t(`games.${entry.gameId}.name`)}, {challengeRoundsLabel(entry.rounds, locale)}, {t(`difficulty.${entry.difficulty}`)}</p></div>
          <Link href={`/challenges?invite=${encodeURIComponent(entry.id)}`} className={linkClass}>{de ? "Ansehen" : "View"}<span className="sr-only">: {entry.challengerName}</span></Link>
        </li>
      ))}</ul>
    ) : !error && <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">{de ? "Gerade wartet niemand. Öffne selbst ein Duell, dann erscheint es hier für andere." : "Nobody is waiting right now. Open a duel yourself and it appears here for others."}</p>}
    {entries.length > limit && <Button variant="secondary" onClick={() => setLimit((value) => Math.min(value + 8, 50))} className="mt-4">{de ? "Weitere anzeigen" : "Show more"}</Button>}
  </section>;
}

function Loading({ label }: { label: string }) {
  return <p role="status" className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{label}</p>;
}
