"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Check, Loader2, Play } from "lucide-react";
import { getGame } from "@/games/registry";
import { apiActGeoChallenge, apiGeoChallenge } from "@/lib/challenge-online";
import type { GeoChallenge, GeoChallengeAction } from "@/lib/challenges";
import { useAuth } from "@/store/auth";
import { useT } from "@/i18n/I18nProvider";
import { dateLocale } from "@/lib/utils";
import { validateName } from "@/lib/validate";
import { AuthForm } from "@/components/account/auth-form";
import { CoverArt } from "@/components/home/game-art";
import { Button } from "@/components/ui/button";
import { CHALLENGE_CHANGED_EVENT, notifyChallengeMutation } from "@/hooks/use-challenge-notifications";
import { challengeError, challengeRoundsLabel, isBotChallenge } from "./challenge-ui";
import { ChallengeSummary } from "./challenge-summary";
import { ChallengeResultPanel } from "./challenge-result";
import { ChallengeShareLink } from "./challenge-share-link";

export function ChallengeInvite({ challengeId }: { challengeId: string }) {
  const { locale, t } = useT();
  const { user, loaded } = useAuth();
  const ownerId = user?.id ?? "guest";
  const id = useId();
  const [record, setRecord] = useState<GeoChallenge | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<GeoChallengeAction | null>(null);
  const [guestName, setGuestName] = useState("");
  const [success, setSuccess] = useState("");
  const sequence = useRef(0);
  const mounted = useRef(true);
  const lock = useRef(false);

  const load = useCallback(async (quiet = false) => {
    if (!loaded) return;
    const request = ++sequence.current;
    const current = () => mounted.current && request === sequence.current && (useAuth.getState().user?.id ?? "guest") === ownerId;
    if (!quiet) setLoading(true);
    try {
      const response = await apiGeoChallenge(challengeId);
      if (!current()) return;
      if (response.challenge) {
        setRecord(response.challenge);
        setError(response.error);
      } else {
        setRecord(null);
        setError(!response.configured ? "not_configured" : response.error ?? "not_found");
      }
    } catch { if (current()) setError("network_error"); }
    finally { if (current()) setLoading(false); }
  }, [loaded, ownerId, challengeId]);

  useEffect(() => {
    mounted.current = true;
    void load();
    const refresh = () => { if (document.visibilityState === "visible" && !lock.current) void load(true); };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    window.addEventListener(CHALLENGE_CHANGED_EVENT, refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      mounted.current = false;
      sequence.current += 1;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(CHALLENGE_CHANGED_EVENT, refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  async function act(action: GeoChallengeAction, asGuest = false) {
    if (lock.current || !record) return;
    const name = asGuest ? validateName(guestName) : null;
    if (asGuest && !name) { setError("invalid_guest_name"); return; }
    lock.current = true;
    sequence.current += 1;
    setBusy(action);
    setError(undefined);
    setSuccess("");
    try {
      const response = await apiActGeoChallenge(challengeId, action, name ?? undefined);
      if (!mounted.current || (useAuth.getState().user?.id ?? "guest") !== ownerId) return;
      if (!response.ok) {
        setError(response.error ?? "request_failed");
        if (["invitation_taken", "invalid_transition", "expired"].includes(response.error ?? "")) await load(true);
      } else {
        setSuccess(action === "accept" ? (locale === "de" ? "Angenommen, los geht’s." : "Accepted, off you go.") : action === "cancel" ? (locale === "de" ? "Einladung zurückgezogen." : "Invitation withdrawn.") : (locale === "de" ? "Einladung abgelehnt." : "Invitation declined."));
        // Only the fresh authorized response may expose the shared seed or Play action.
        setRecord((previous) => previous ? { ...previous, canAccept: false } : null);
        await load(true);
        notifyChallengeMutation();
      }
    } catch { if (mounted.current) setError("network_error"); }
    finally { lock.current = false; if (mounted.current) setBusy(null); }
  }

  const expired = record && record.status !== "resolved" ? !Number.isFinite(Date.parse(record.expiresAt)) || Date.parse(record.expiresAt) <= Date.now() || record.status === "expired" : false;
  const creator = Boolean(record && (record.viewerRole === "challenger" || (!record.viewerRole && user && record.direction === "sent")));
  const participant = Boolean(record && (record.viewerRole === "challenger" || record.viewerRole === "opponent" || (!record.viewerRole && user && record.direction !== "open")));
  const canAccept = Boolean(record && record.status === "pending" && !expired && !creator && record.canAccept);
  const canPlay = Boolean(record && participant && record.seed && record.status === "active" && !expired && !record.viewerAttempted);
  const guest = Boolean(record?.viewerIsGuest);
  const bot = Boolean(record && isBotChallenge(record));
  const closed = Boolean(record && (expired || ["declined", "cancelled", "expired"].includes(record.status) || (!participant && record.status !== "pending")));
  const de = locale === "de";
  const title = !record ? (de ? "Deine Einladung" : "Your invitation")
    : bot ? (de ? "Du gegen GeoBot" : "You against GeoBot")
      : !creator ? (de ? `${record.challengerName} fordert dich heraus` : `${record.challengerName} challenges you`)
        : record.opponentName ? (de ? `Du gegen ${record.opponentName}` : `You against ${record.opponentName}`) : (de ? "Dein Duell sucht ein Gegenüber" : "Your duel is looking for an opponent");
  const due = record && new Date(record.expiresAt).toLocaleString(dateLocale(locale), { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

  return <section aria-labelledby={`${id}-title`} aria-busy={loading} className="min-w-0 overflow-hidden rounded-[28px] bg-card ring-1 ring-inset ring-border/60 md:grid md:grid-cols-2">
    <div className="relative isolate flex min-h-52 flex-col justify-end overflow-hidden text-white md:min-h-80">
      {record ? <CoverArt id={record.gameId} gradient={getGame(record.gameId)?.gradient} sizes="(min-width: 768px) 560px, 96vw" className="!absolute inset-0 -z-10" /> : <span className="player-card absolute inset-0 -z-10" />}
      <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
      <div className="p-5 sm:p-7">
        <h2 id={`${id}-title`} className="break-words font-display text-3xl font-bold leading-none [overflow-wrap:anywhere] sm:text-4xl">{title}</h2>
        {record && <p className="mt-2 text-[15px] text-white/90 sm:text-base">{t(`games.${record.gameId}.name`)}, {challengeRoundsLabel(record.rounds, locale)}</p>}
      </div>
    </div>
    <div className="min-w-0 p-5 sm:p-7">
      {loading && !record && <p role="status" className="flex items-center gap-2 text-[15px] text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{de ? "Einladung wird geladen …" : "Loading invitation …"}</p>}
      {record && <>
        {closed ? <div><p className="font-display text-xl font-bold leading-tight">{expired ? (de ? "Dieses Duell ist abgelaufen." : "This duel has expired.") : record.status === "cancelled" ? (de ? "Diese Einladung wurde zurückgezogen." : "This invitation was withdrawn.") : record.status === "declined" ? (de ? "Diese Einladung wurde abgelehnt." : "This invitation was declined.") : (de ? "Jemand anderes war schneller." : "Somebody else was faster.")}</p><Link href="/play/speed-duel" className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-primary px-5 font-semibold text-primary-foreground"><Play className="h-4 w-4 fill-current" aria-hidden />{de ? "Sofort ein Speed-Duell spielen" : "Play a speed duel now"}</Link></div>
          : record.status !== "resolved" && !(record.status === "active" && participant && record.viewerAttempted) && <>
            <p className="text-[15px] leading-relaxed">{bot ? (de ? "Gleiche Fragen, ein Versuch. Danach siehst du, wer besser war." : "The same questions, one attempt. Then you see who did better.") : (de ? "Gleiche Fragen, ein Versuch pro Person. Ihr müsst nicht gleichzeitig spielen." : "The same questions, one attempt each. You do not have to play at the same time.")}</p>
            <div className="mt-4"><ChallengeSummary challenge={record} /></div>
          </>}

        {canAccept && user && <div className="mt-5 flex flex-wrap gap-2"><Button type="button" size="lg" disabled={busy !== null} onClick={() => void act("accept")} className="flex-1 !rounded-2xl">{busy === "accept" ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Check className="h-5 w-5" aria-hidden />}{de ? "Annehmen" : "Accept"}</Button>{record.direction === "received" && <Button type="button" size="lg" variant="secondary" disabled={busy !== null} onClick={() => void act("decline")} className="!rounded-2xl">{de ? "Ablehnen" : "Decline"}</Button>}</div>}
        {canAccept && !user && record.invitationType === "link" && !guest && <form className="mt-5" onSubmit={(event) => { event.preventDefault(); void act("accept", true); }}>
          <label htmlFor={`${id}-guest`} className="text-sm font-semibold">{de ? "Wie sollen wir dich nennen?" : "What should we call you?"}</label>
          <input id={`${id}-guest`} name="guestName" value={guestName} onChange={(event) => setGuestName(event.target.value)} disabled={busy !== null} required minLength={2} maxLength={20} autoComplete="nickname" autoCapitalize="none" aria-invalid={error === "invalid_guest_name"} aria-describedby={`${id}-guest-help${error ? ` ${id}-error` : ""}`} placeholder={de ? "Dein Name für dieses Duell" : "Your name for this duel"} className="geo-control mt-2 w-full min-w-0" />
          <Button type="submit" size="lg" disabled={busy !== null} className="mt-3 w-full !rounded-2xl">{busy === "accept" ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Play className="h-5 w-5 fill-current" aria-hidden />}{de ? "Duell annehmen" : "Accept the duel"}</Button>
          <p id={`${id}-guest-help`} className="mt-3 text-sm leading-relaxed text-muted-foreground">{de ? "Ohne Anmeldung. Bleib in diesem Browser, dann findest du dein Duell wieder. Gastspiele zählen nicht für die Duell-Bestenliste." : "No sign-up. Stay in this browser to find your duel again. Guest games do not count for the duel leaderboard."}</p>
        </form>}
        {canPlay && <Link href={`/play/${record.gameId}?challenge=${encodeURIComponent(record.id)}`} className="mt-5 inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-3 font-semibold text-primary-foreground"><Play className="h-5 w-5 fill-current" aria-hidden />{record.viewerStarted ? (de ? "Stand ansehen" : "See your run") : (de ? "Jetzt spielen" : "Play now")}</Link>}
        {["pending", "active"].includes(record.status) && !expired && due && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{record.status === "pending" ? (de ? "Annehmen bis " : "Accept by ") : (de ? "Spielen bis " : "Play by ")}<time dateTime={record.expiresAt}>{due}</time>{guest && participant && (de ? ". Merk dir diesen Link und komm im selben Browser zurück." : ". Keep this link and return in the same browser.")}</p>}
        {(record.status === "resolved" || (record.status === "active" && record.viewerAttempted)) && participant && <div className="[&>section]:mb-0 [&>section]:bg-transparent [&>section]:p-0 [&>section]:ring-0"><ChallengeResultPanel challenge={record} status="saved" onRetry={() => undefined} /></div>}
        {creator && record.status === "pending" && !expired && <>
          {record.sharePath && <div className="mt-5"><ChallengeShareLink path={record.sharePath} /></div>}
          <button type="button" disabled={busy !== null} onClick={() => void act("cancel")} className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground">{busy === "cancel" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{de ? "Einladung zurückziehen" : "Withdraw invitation"}</button>
        </>}
        {!user && !guest && !closed && (record.invitationType === "link"
          ? <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">{de ? "Lieber mit Konto spielen" : "Play with an account instead"}</summary><div className="mt-2"><AuthForm /></div></details>
          : <div className="mt-5"><p className="mb-4 text-[15px] font-medium leading-relaxed">{de ? "Offene Duelle spielst du mit einem kostenlosen Konto." : "Open duels are played with a free account."}</p><AuthForm /></div>)}
      </>}
      {success && <p role="status" className="mt-3 text-[15px] font-semibold text-success">{success}</p>}
      {error && <div className="mt-3 rounded-2xl bg-danger/10 p-4"><p id={`${id}-error`} role="alert" className="text-sm leading-relaxed text-danger">{challengeError(error, locale)}</p>{error !== "invalid_guest_name" && <Button type="button" variant="secondary" disabled={loading || busy !== null} onClick={() => void load()} className="mt-3">{de ? "Erneut laden" : "Try again"}</Button>}</div>}
      {!record && error && !user && error === "unauthorized" && <div className="mt-5"><AuthForm /></div>}
      {!record && error && <Link href="/challenges" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">{de ? "Alle Duelle ansehen" : "See all duels"}</Link>}
    </div>
  </section>;
}
