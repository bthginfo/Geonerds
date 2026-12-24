"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Bot, Check, ChevronDown, Link2, Loader2, Play, Send, UsersRound } from "lucide-react";
import { CHALLENGE_GAME_IDS, CHALLENGE_ROUND_COUNTS, type GeoChallengeGameId, type GeoChallengeInviteType } from "@/lib/challenges";
import { BOT_CHALLENGE_GAME_IDS } from "@/lib/challenge-bots";
import { apiCreateGeoChallenge } from "@/lib/challenge-online";
import type { AnswerMode, Difficulty } from "@/lib/types";
import { getGame } from "@/games/registry";
import { useT } from "@/i18n/I18nProvider";
import { useAuth } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { validateName } from "@/lib/validate";
import { cn } from "@/lib/utils";
import { CoverArt } from "@/components/home/game-art";
import { challengeError } from "./challenge-ui";
import { ChallengeRules } from "./challenge-summary";
import { ChallengeShareLink } from "./challenge-share-link";
import { OpponentPicker } from "./opponent-picker";

const inputClass = "geo-control mt-2 w-full min-w-0 disabled:cursor-not-allowed disabled:opacity-65";
type CreatedInvite = { id: string; method: GeoChallengeInviteType; gameId: GeoChallengeGameId; opponentName?: string; sharePath?: string };

export function ChallengeForm({ initialOpponent = "", initialBot = false, onCreated }: { initialOpponent?: string; initialBot?: boolean; onCreated: (id: string, method: GeoChallengeInviteType) => void }) {
  const { t, locale } = useT();
  const id = useId();
  const [method, setMethod] = useState<GeoChallengeInviteType>(initialBot || !initialOpponent ? "bot" : "direct");
  const [opponent, setOpponent] = useState(initialOpponent);
  const [gameId, setGameId] = useState<GeoChallengeGameId>("flags");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [botDifficulty, setBotDifficulty] = useState<Difficulty>("medium");
  const [mode, setMode] = useState<AnswerMode>("choice");
  const [rounds, setRounds] = useState<number>(10);
  const [timed, setTimed] = useState(false);
  const [variant, setVariant] = useState("world");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [created, setCreated] = useState<CreatedInvite | null>(null);
  const submitLock = useRef(false);
  const createdRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!created) return;
    const node = createdRef.current;
    if (node && node.getBoundingClientRect().bottom > window.innerHeight) node.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [created]);
  const config = getGame(gameId)!;
  const modes = config.modes ?? ["choice"];
  const roundCounts = CHALLENGE_ROUND_COUNTS.filter((count) => count !== 0 || config.countOptions?.includes(0));
  const de = locale === "de";
  const METHODS: Record<GeoChallengeInviteType, { name: string; text: string; action: string }> = {
    bot: { name: "GeoBot", action: de ? "Duell starten" : "Start duel", text: de ? "GeoBot spielt sofort mit denselben Einstellungen. Zählt nicht für die Bestenliste." : "GeoBot plays right away with the same settings. Does not count for the leaderboard." },
    random: { name: de ? "Zufälliger GeoNerd" : "Random GeoNerd", action: de ? "GeoNerd einladen" : "Invite a GeoNerd", text: de ? "Wir laden jemanden für dich ein. Die Einladung gilt drei Tage." : "We invite somebody for you. The invitation lasts three days." },
    direct: { name: de ? "Bestimmter Name" : "A certain name", action: de ? "Einladung senden" : "Send invitation", text: de ? "Du kennst schon jemanden hier? Die Einladung gilt drei Tage." : "Know somebody here? The invitation lasts three days." },
    open: { name: de ? "Offen für alle" : "Open to everyone", action: de ? "Duell öffnen" : "Open the duel", text: de ? "Dein Duell erscheint drei Tage lang auf dieser Seite. Wer zuerst annimmt, spielt." : "Your duel appears on this page for three days. The first to accept plays." },
    link: { name: de ? "Per Link" : "By link", action: de ? "Link erstellen" : "Create link", text: de ? "Schick den Link, wem du willst. Mitspielen geht auch ohne Konto." : "Send the link to anyone. They can join without an account." },
  };
  const gameOptions = method === "bot" ? CHALLENGE_GAME_IDS.filter((value) => BOT_CHALLENGE_GAME_IDS.some((supported) => supported === value)) : CHALLENGE_GAME_IDS;

  function chooseMethod(nextMethod: GeoChallengeInviteType) {
    setMethod(nextMethod);
    if (nextMethod === "bot" && !BOT_CHALLENGE_GAME_IDS.some((value) => value === gameId)) chooseGame("flags");
    setError(undefined);
  }

  function chooseGame(nextId: GeoChallengeGameId) {
    const next = getGame(nextId);
    if (!next) return;
    setGameId(nextId);
    setMode(next.modes?.includes("choice") ? "choice" : next.modes?.[0] ?? "choice");
    setVariant(next.variants?.default ?? "");
    setTimed(false);
    setDifficulty("medium");
    if (rounds === 0 && !next.countOptions?.includes(0)) setRounds(10);
    setError(undefined);
  }

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const owner = useAuth.getState().user;
    if (submitLock.current || !owner) return;
    const name = method === "direct" ? validateName(opponent) : null;
    if (method === "direct" && !name) { setError("invalid_request"); return; }
    if (name?.toLocaleLowerCase() === owner.name.toLocaleLowerCase()) { setError("self_challenge"); return; }
    submitLock.current = true;
    setBusy(true);
    setError(undefined);
    setCreated(null);
    try {
      const result = await apiCreateGeoChallenge({ invitationType: method, ...(name ? { opponentName: name } : {}), ...(method === "bot" ? { botDifficulty } : {}), gameId, difficulty, mode, rounds, timed, variant });
      if (useAuth.getState().user?.id !== owner.id) return;
      if (!result.ok || !result.id) {
        setError(result.error ?? "request_failed");
        if (result.error === "unauthorized") await useAuth.getState().refresh();
      } else {
        setCreated({ id: result.id, method, gameId, opponentName: result.opponentName ?? name ?? undefined, sharePath: result.sharePath });
        onCreated(result.id, method);
      }
    } catch { if (useAuth.getState().user?.id === owner.id) setError("network_error"); }
    finally { submitLock.current = false; setBusy(false); }
  }

  const group = method === "bot" ? "bot" : method === "link" ? "link" : "people";
  const smallLabel = "block text-sm font-semibold";
  const segment = "geo-segment relative min-w-0 cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary";
  const levels = ["easy", "medium", "hard"] as const;
  const settings = [t(`difficulty.${difficulty}`), modes.length > 1 && t(`mode.${mode}`), config.variants && t(`scope.${variant}`), timed && (de ? "mit Zeitlimit" : "against the clock")].filter(Boolean).join(", ");

  return <section className="min-w-0 rounded-3xl bg-card p-5 ring-1 ring-inset ring-border/60 sm:p-6" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} className="geo-section-title">{de ? "Neues Duell" : "New duel"}</h2>
    <form onSubmit={send} className="mt-4">
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <fieldset className="min-w-0"><legend className="sr-only">{de ? "Gegen wen möchtest du spielen?" : "Who would you like to play?"}</legend>
          <div className="geo-segmented !grid grid-cols-3">
            {([["bot", "GeoBot", Bot], ["people", "GeoNerds", UsersRound], ["link", de ? "Freunde" : "Friends", Link2]] as const).map(([value, label, Icon]) => (
              <button key={value} type="button" aria-pressed={group === value} onClick={() => { if (group !== value) chooseMethod(value === "people" ? "random" : value); }} className="geo-segment min-w-0 !flex-col !gap-1 !px-1 !py-2.5"><Icon className="h-5 w-5" aria-hidden />{label}</button>
            ))}
          </div>
          {group === "people" && <div className="mt-3 grid gap-1.5 sm:grid-cols-3">{(["random", "direct", "open"] as const).map((value) => <label key={value} className={cn("flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium leading-snug has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary", method === value ? "bg-primary/10 text-foreground" : "bg-muted/60 hover:bg-muted")}><input type="radio" name="invitationType" value={value} checked={method === value} onChange={() => chooseMethod(value)} className="h-4 w-4 shrink-0 accent-primary" />{METHODS[value].name}</label>)}</div>}
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{METHODS[method].text}</p>
        </fieldset>

        {method === "direct" && <OpponentPicker value={opponent} onChange={(name) => { setOpponent(name); setError(undefined); }} disabled={busy} />}
        {method === "bot" && <fieldset><legend className={smallLabel}>{de ? "Stärke von GeoBot" : "GeoBot’s strength"}</legend><div className="geo-segmented mt-2 !grid grid-cols-3">{levels.map((value) => <label key={value} data-active={botDifficulty === value} className={segment}><input type="radio" name="botDifficulty" value={value} checked={botDifficulty === value} onChange={() => setBotDifficulty(value)} className="sr-only" />{t(`difficulty.${value}`)}</label>)}</div></fieldset>}

        <fieldset className="min-w-0"><legend className={smallLabel}>{de ? "Spiel" : "Game"}</legend>
          <div className="-mx-5 mt-2 flex snap-x gap-3 overflow-x-auto px-5 pb-2 pt-1 [scroll-padding-inline:1.25rem] sm:-mx-6 sm:px-6">
            {gameOptions.map((value) => getGame(value)).filter((game) => game).map((game) => (
              <label key={game!.id} className="group relative w-[7.75rem] shrink-0 cursor-pointer snap-start text-sm font-semibold leading-tight">
                <input type="radio" name="gameId" value={game!.id} checked={gameId === game!.id} onChange={() => chooseGame(game!.id as GeoChallengeGameId)} className="peer sr-only" />
                <span className={cn("relative block overflow-hidden rounded-2xl ring-offset-2 ring-offset-card peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-primary", gameId === game!.id && "ring-[3px] ring-primary")}>
                  <CoverArt id={game!.id} gradient={game!.gradient} sizes="124px" className="block aspect-[8/5] w-full" />
                  {gameId === game!.id && <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="h-4 w-4" strokeWidth={3} aria-hidden /></span>}
                </span>
                <span className="mt-2 block">{t(`games.${game!.id}.name`)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset><legend className={smallLabel}>{t("setup.rounds")}</legend><div className="geo-segmented mt-2 !grid grid-flow-col auto-cols-fr">{roundCounts.map((count) => <label key={count} data-active={rounds === count} className={segment}><input type="radio" name="rounds" value={count} checked={rounds === count} onChange={() => setRounds(count)} className="sr-only" />{count === 0 ? t("setup.all") : count}</label>)}</div></fieldset>

        <details className="group rounded-2xl bg-muted/60 px-4">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden"><span className="min-w-0">{de ? "Mehr Einstellungen" : "More settings"}<span className="block font-normal text-muted-foreground">{settings}</span></span><ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden /></summary>
          <div className="space-y-4 pb-4 pt-1">
            {config.supportsDifficulty && <fieldset><legend className={smallLabel}>{method === "bot" ? (de ? "Schwierigkeit der Fragen" : "Question difficulty") : t("common.difficulty")}</legend><div className="geo-segmented mt-2 !grid grid-cols-3">{levels.map((value) => <label key={value} data-active={difficulty === value} className={segment}><input type="radio" name="difficulty" value={value} checked={difficulty === value} onChange={() => setDifficulty(value)} className="sr-only" />{t(`difficulty.${value}`)}</label>)}</div></fieldset>}
            {modes.length > 1 && <fieldset><legend className={smallLabel}>{t("common.mode")}</legend><div className="geo-segmented mt-2 !grid grid-flow-col auto-cols-fr">{modes.map((value) => <label key={value} data-active={mode === value} className={segment}><input type="radio" name="mode" value={value} checked={mode === value} onChange={() => setMode(value)} className="sr-only" />{t(`mode.${value}`)}</label>)}</div></fieldset>}
            {config.variants && <label className={smallLabel}>{t(config.variants.labelKey)}<select name="variant" value={variant} onChange={(event) => setVariant(event.target.value)} className={inputClass}>{config.variants.options.map((value) => <option key={value} value={value}>{t(`scope.${value}`)}</option>)}</select></label>}
            {config.supportsTimed && <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-semibold">{t("setup.timed")}<input type="checkbox" checked={timed} onChange={(event) => setTimed(event.target.checked)} className="h-5 w-5 shrink-0 accent-primary" /></label>}
            {!config.supportsDifficulty && modes.length === 1 && !config.variants && !config.supportsTimed && <p className="text-sm text-muted-foreground">{de ? "Dieses Spiel hat feste Regeln." : "This game has fixed rules."}</p>}
          </div>
        </details>

        {error && <div className="rounded-2xl bg-danger/10 p-4"><p role="alert" className="text-sm leading-relaxed text-danger">{challengeError(error, locale)}</p>{error === "no_random_opponents" && <Button type="button" variant="secondary" onClick={() => chooseMethod("bot")} className="mt-3 w-full">{de ? "Gegen GeoBot spielen" : "Play GeoBot"}</Button>}</div>}
        <Button type="submit" size="lg" className="w-full !rounded-2xl" disabled={busy}>{busy ? <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden /> : method === "bot" ? <Play className="h-5 w-5 shrink-0 fill-current" aria-hidden /> : method === "link" ? <Link2 className="h-5 w-5 shrink-0" aria-hidden /> : <Send className="h-5 w-5 shrink-0" aria-hidden />}{busy ? (de ? "Einen Moment …" : "One moment …") : METHODS[method].action}</Button>
      </fieldset>
    </form>
    {created && <div ref={createdRef} className="mt-4 scroll-mt-24 rounded-2xl bg-success/10 p-4">
      <p role="status" className="flex items-start gap-2 font-semibold leading-snug"><Check className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden /><span className="min-w-0 break-words">{created.method === "bot" ? (de ? "GeoBot ist bereit." : "GeoBot is ready.") : created.method === "link" ? (de ? "Dein Link ist fertig." : "Your link is ready.") : created.method === "open" ? (de ? "Dein Duell ist offen." : "Your duel is open.") : (de ? `${created.opponentName ?? "Dein Gegenüber"} ist eingeladen.` : `${created.opponentName ?? "Your opponent"} is invited.`)}</span></p>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{created.method === "bot" ? (de ? "Ein Versuch, dann siehst du den Vergleich." : "One attempt, then you see the comparison.") : created.method === "link" ? (de ? "Wer ihn zuerst öffnet und annimmt, ist dein Gegenüber." : "Whoever opens it and accepts first is your opponent.") : created.method === "open" ? (de ? "Es steht jetzt für alle auf dieser Seite. Teilen kannst du es auch." : "It is now listed here for everyone. You can share it too.") : (de ? "Drei Tage Zeit zum Annehmen. Du bekommst eine Nachricht." : "Three days to accept. You will be notified.")}</p>
      {created.sharePath && <div className="mt-3"><ChallengeShareLink key={created.id} path={created.sharePath} /></div>}
      {created.method === "bot"
        ? <Link href={`/play/${created.gameId}?challenge=${encodeURIComponent(created.id)}`} className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 font-semibold text-primary-foreground"><Play className="h-4 w-4 shrink-0 fill-current" aria-hidden />{de ? "Jetzt spielen" : "Play now"}</Link>
        : <Link href={`/challenges?invite=${encodeURIComponent(created.id)}`} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">{de ? "Einladung ansehen" : "View invitation"}</Link>}
    </div>}
    <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-muted-foreground hover:text-foreground">{de ? "So läuft ein Duell" : "How a duel works"}</summary><ChallengeRules bot={method === "bot"} /></details>
  </section>;
}
