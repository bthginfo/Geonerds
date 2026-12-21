"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Bot, Check, Copy, History, Loader2, Radio, RotateCcw, Share2, Swords, Trophy, UserRound, Users, X, Zap } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, RoundPill, ScorePill } from "@/components/game/hud";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { countryName } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sound";
import { cn, formatNumber } from "@/lib/utils";
import { validateName } from "@/lib/validate";
import { useAuth } from "@/store/auth";
import { shareText } from "@/games/puzzle-kit";
import { Arena, type ArenaHandle } from "./arena";
import { ANSWER_MS, ROOM_LENGTH, answerPoints, bonusPoints, evaluate, normalizeRoom, pullOf, questionCountry, type BotStrength, type DuelAnswer, type DuelQuestion } from "./engine";
import type { DuelPlayer } from "./protocol";
import { QuestionVisual } from "./question-visual";
import { useDuel, type Duel } from "./use-duel";

const NAME_KEY = "geonerds-duel-name";
const ASK = { flag: "speedduel.askFlag", capital: "speedduel.askCapital", outline: "speedduel.askOutline", map: "speedduel.askMap" } as const;
const KIND = { flag: "speedduel.kindFlag", capital: "speedduel.kindCapital", outline: "speedduel.kindOutline", map: "speedduel.kindMap" } as const;
const ERRORS = { invalid_name: "speedduel.errInvalidName", room_not_found: "speedduel.errRoom", rate_limited: "speedduel.errRate", offline: "speedduel.errOffline", network: "speedduel.errNetwork" } as const;
type T = ReturnType<typeof useT>["t"];

function readName(): string { try { return validateName(localStorage.getItem(NAME_KEY)) ?? ""; } catch { return ""; } }
function readRoom(): string { try { return normalizeRoom(new URLSearchParams(window.location.search).get("room")) ?? ""; } catch { return ""; } }

function displayName(player: DuelPlayer, t: T): string { return player.name || t("speedduel.guest"); }

// ── Menu ──────────────────────────────────────────────────────────────

function Choice({ icon: Icon, title, hint, tone, children }: { icon: typeof Bot; title: string; hint: string; tone: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl bg-card p-4 shadow-sm ring-1 ring-border">
      <div className="mb-3 flex items-center gap-3">
        <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white", tone)}><Icon className="h-5 w-5" aria-hidden /></span>
        <div className="min-w-0"><h2 className="font-bold leading-tight">{title}</h2><p className="text-xs leading-snug text-muted-foreground">{hint}</p></div>
      </div>
      {children}
    </section>
  );
}

function Menu({ error, onFind, onHost, onJoin, onBot }: {
  error?: keyof typeof ERRORS; onFind: (me: DuelPlayer) => void; onHost: (me: DuelPlayer) => void; onJoin: (me: DuelPlayer, code: string) => void; onBot: (strength: BotStrength, me: DuelPlayer) => void;
}) {
  const { t } = useT();
  const user = useAuth((s) => s.user);
  const [name, setName] = useState(readName);
  const [invited] = useState(readRoom);
  const [code, setCode] = useState(invited);
  const [strength, setStrength] = useState<BotStrength>("medium");
  const [problem, setProblem] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  // The message sits above the choices, which may be scrolled out of view on a phone.
  useEffect(() => { if (error) window.scrollTo({ top: 0 }); }, [error]);

  function withPlayer(go: (me: DuelPlayer) => void) {
    if (user) { go({ name: user.name, guest: false }); return; }
    const trimmed = name.trim(), valid = trimmed ? validateName(trimmed) : "";
    if (valid === null) { setProblem(true); nameRef.current?.focus(); return; }
    try { if (valid) localStorage.setItem(NAME_KEY, valid); else localStorage.removeItem(NAME_KEY); } catch { /* The name simply is not remembered. */ }
    go({ name: valid, guest: true });
  }

  const friend = (
    <Choice icon={Users} title={t("speedduel.friend")} hint={t("speedduel.friendHint")} tone="bg-emerald-600">
      {invited && <p className="mb-3 rounded-xl bg-success/10 px-3 py-2 text-sm font-medium">{t("speedduel.invited")}</p>}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const room = normalizeRoom(code); if (room) withPlayer((me) => onJoin(me, room)); }}>
        <input
          value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, ROOM_LENGTH))} placeholder={t("speedduel.roomCode")} aria-label={t("speedduel.roomCode")}
          autoCapitalize="characters" autoComplete="off" spellCheck={false} className="geo-control min-w-0 flex-1 font-mono font-bold tracking-widest placeholder:font-sans placeholder:font-normal placeholder:tracking-normal"
        />
        <Button type="submit" variant={invited ? "primary" : "secondary"} disabled={!normalizeRoom(code)}>{t("speedduel.join")}</Button>
      </form>
      <div className="my-2 text-center text-xs text-muted-foreground">{t("speedduel.or")}</div>
      <Button variant="outline" className="w-full" onClick={() => withPlayer(onHost)}>{t("speedduel.createRoom")}</Button>
    </Choice>
  );

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-center text-xl font-extrabold">{t("speedduel.menuTitle")}</h1>
      {error && <p role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm font-medium">{t(ERRORS[error])}</p>}
      <div className="rounded-3xl bg-card p-4 ring-1 ring-border">
        {user ? <p className="text-sm font-semibold">{t("speedduel.playingAs", { name: user.name })}</p> : <>
          <label htmlFor="duel-name" className="text-sm font-semibold">{t("speedduel.nickname")}</label>
          <input id="duel-name" ref={nameRef} value={name} maxLength={20} autoComplete="nickname" aria-invalid={problem} aria-describedby="duel-name-hint" onChange={(e) => { setName(e.target.value); setProblem(false); }} className="geo-control mt-1.5 w-full" />
          <p id="duel-name-hint" className={cn("mt-1.5 text-xs", problem ? "font-semibold text-danger" : "text-muted-foreground")}>{t(problem ? "speedduel.errInvalidName" : "speedduel.nicknameHint")}</p>
        </>}
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t("speedduel.recordNote")}</p>
      </div>
      {invited && friend}
      <Choice icon={Radio} title={t("speedduel.find")} hint={t("speedduel.findHint")} tone="bg-blue-600">
        <Button size="lg" variant={invited ? "secondary" : "primary"} className="w-full" onClick={() => withPlayer(onFind)}><Swords className="h-5 w-5" aria-hidden />{t("speedduel.find")}</Button>
      </Choice>
      {!invited && friend}
      <Choice icon={Bot} title={t("speedduel.bot")} hint={t("speedduel.botHint")} tone="bg-orange-700">
        <div role="group" aria-label={t("speedduel.strength")} className="geo-segmented mb-3 [&>button]:flex-1">
          {(["easy", "medium", "hard"] as const).map((level) => <button key={level} type="button" aria-pressed={strength === level} onClick={() => setStrength(level)} className="geo-segment px-1">{t(`speedduel.${level}`)}</button>)}
        </div>
        <Button variant="secondary" className="w-full" onClick={() => withPlayer((me) => onBot(strength, me))}>{t("speedduel.bot")}</Button>
      </Choice>
    </div>
  );
}

function Searching({ since, onCancel }: { since: number; onCancel: () => void }) {
  const { t } = useT();
  const reducedMotion = useReducedMotion();
  const [progress, setProgress] = useState(0);
  useEffect(() => { const id = window.setInterval(() => setProgress(Math.min(1, (Date.now() - since) / 8000)), 100); return () => window.clearInterval(id); }, [since]);
  return (
    <div className="flex flex-col items-center gap-5 py-8 text-center">
      <div className="relative flex h-44 w-44 items-center justify-center" aria-hidden>
        {!reducedMotion && [0, 1, 2].map((i) => <motion.span key={i} className="absolute h-24 w-24 rounded-full border-2 border-primary" animate={{ scale: [1, 1.85], opacity: [0.55, 0] }} transition={{ duration: 2.1, repeat: Infinity, delay: i * 0.7, ease: "easeOut" }} />)}
        <span className="flex h-24 w-24 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg"><Radio className="h-10 w-10" /></span>
      </div>
      <div role="status"><h1 className="text-lg font-bold">{t("speedduel.searching")}</h1><p className="mx-auto mt-1 max-w-xs text-sm leading-relaxed text-muted-foreground">{t("speedduel.searchingHint")}</p></div>
      <div className="h-1.5 w-48 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full rounded-full bg-primary transition-[width] duration-100" style={{ width: `${progress * 100}%` }} /></div>
      <Button variant="outline" onClick={onCancel}>{t("speedduel.cancel")}</Button>
    </div>
  );
}

function Hosting({ code, onCancel }: { code: string; onCancel: () => void }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/play/speed-duel?room=${code}`;
  return (
    <section className="flex flex-col items-center gap-4 rounded-3xl bg-card p-6 text-center ring-1 ring-border">
      <h1 className="text-lg font-bold">{t("speedduel.hostTitle")}</h1>
      <p className="select-all rounded-2xl bg-muted px-5 py-3 font-mono text-4xl font-black tracking-[0.2em]">{code}</p>
      <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{t("speedduel.hostHint")}</p>
      <p className="max-w-full break-all text-xs text-muted-foreground">{link}</p>
      <Button size="lg" onClick={async () => setCopied((await shareText(`${t("speedduel.shareText", { code })}\n${link}`)) !== "failed")}>
        {copied ? <Check className="h-5 w-5" aria-hidden /> : "share" in navigator ? <Share2 className="h-5 w-5" aria-hidden /> : <Copy className="h-5 w-5" aria-hidden />}{t(copied ? "speedduel.copied" : "speedduel.shareLink")}
      </Button>
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />{t("speedduel.waiting")}</p>
      <Button variant="ghost" onClick={onCancel}>{t("speedduel.cancel")}</Button>
    </section>
  );
}

// ── Duel ──────────────────────────────────────────────────────────────

function RivalTag({ duel }: { duel: Duel }) {
  const { t } = useT();
  const [Icon, key, tone] = duel.rivalKind === "live" ? [Radio, "speedduel.live", "bg-emerald-700"] as const : duel.rivalKind === "ghost" ? [History, "speedduel.ghost", "bg-violet-700"] as const : [Bot, "speedduel.botTag", "bg-slate-700"] as const;
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold text-white", tone)}><Icon className="h-3 w-3" aria-hidden />{t(key)}</span>;
}

function describe(question: DuelQuestion, answer: DuelAnswer | undefined, t: T, locale: string): string {
  if (!answer || answer[0] < 0) return t("speedduel.noAnswer");
  return answer[0] === question.correct ? t("speedduel.rightIn", { s: new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(answer[1] / 1000) }) : t("speedduel.wrong");
}

function DuelView({ duel, notice, onAnswer, finale }: { duel: Duel; notice?: "no_server" | "nobody"; onAnswer: (choice: number) => void; finale: React.ReactNode }) {
  const { t, locale } = useT();
  const reducedMotion = Boolean(useReducedMotion());
  const arena = useRef<ArenaHandle>(null);
  const [now, setNow] = useState(() => Date.now());
  const { q, qAt, mine, theirs, questions, outcome } = duel;

  useEffect(() => {
    if (outcome) return;
    const id = window.setInterval(() => setNow(Date.now()), 60);
    return () => window.clearInterval(id);
  }, [outcome]);

  const intro = q === 0 && now < qAt;
  const reveal = Boolean(outcome) || (!intro && now < qAt);
  const played = Math.min(mine.length, theirs.length);
  const index = outcome ? Math.max(0, played - 1) : reveal ? q - 1 : q;
  const question = questions[Math.min(index, questions.length - 1)];
  const myAnswer = mine[index], rivalAnswer = theirs[index];
  const open = !intro && !reveal && !myAnswer && now < qAt + ANSWER_MS;
  const left = intro ? 1 : Math.max(0, Math.min(1, 1 - (now - qAt) / ANSWER_MS));

  // The rope also shows an answer the other side has not matched yet.
  const settled = evaluate(questions, mine, theirs, duel.length).position;
  const position = settled + (mine.length > played && questions[played].correct >= 0 ? pullOf(questions[played], mine[played]) : 0);

  // Heaves and slips follow newly arrived answers.
  const seen = useRef({ me: mine.length, rival: theirs.length });
  useEffect(() => {
    for (const [side, list] of [["me", mine], ["rival", theirs]] as const) {
      for (let i = seen.current[side]; i < list.length; i++) {
        const [choice, ms] = list[i];
        // Live matches: whether it was right arrives with the server's reply a moment later.
        if (questions[i].correct < 0) break;
        seen.current[side] = i + 1;
        if (choice < 0) continue;
        const right = choice === questions[i].correct;
        if (right) arena.current?.tug(side, 1 - ms / ANSWER_MS); else arena.current?.slip(side);
        if (side === "me") { if (right) { sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); } }
      }
    }
  }, [mine, theirs, questions]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key) - 1;
      if (n >= 0 && n < 4) { e.preventDefault(); onAnswer(n); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onAnswer]);

  const count = Math.ceil((qAt - now) / 1000);
  const lead = Math.abs(position) < 0.5 ? "speedduel.level" : position > 0 ? "speedduel.ahead" : "speedduel.behind";
  const rivalName = displayName(duel.rival, t);
  const introText = duel.rivalKind === "live" ? t("speedduel.introLive") : duel.rivalKind === "ghost" ? t("speedduel.introGhost", { name: rivalName, n: duel.length })
    : t(notice === "nobody" ? "speedduel.introNobody" : notice === "no_server" ? "speedduel.introNoServer" : "speedduel.introBot");

  return (
    <div className="flex flex-col gap-3">
      <div className="relative h-[clamp(165px,30svh,300px)] overflow-hidden rounded-3xl shadow-lg ring-1 ring-black/10 dark:ring-white/10">
        <Arena
          ref={arena} position={position} finale={outcome === "win" ? "me" : outcome === "loss" ? "rival" : outcome} reducedMotion={reducedMotion}
          rival={duel.rivalKind === "live" ? "human" : duel.rivalKind === "ghost" ? "ghost" : "bot"} label={t("speedduel.arena", { state: t(lead) })}
        />
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-3">
          <span className="flex min-w-0 max-w-[48%] items-center gap-1.5 rounded-full bg-blue-700 py-1 pl-1.5 pr-3 text-xs font-bold text-white shadow"><UserRound className="h-4 w-4 shrink-0" aria-hidden /><span className="truncate">{duel.me.name || t("speedduel.you")}</span></span>
          <span className="flex min-w-0 max-w-[52%] flex-col items-end gap-1">
            <span className="flex max-w-full items-center gap-1.5 rounded-full bg-orange-800 py-1 pl-3 pr-1.5 text-xs font-bold text-white shadow"><span className="truncate">{rivalName}{duel.rival.guest && duel.rival.name ? ` (${t("speedduel.guestTag")})` : ""}</span>{duel.rivalKind === "live" ? <UserRound className="h-4 w-4 shrink-0" aria-hidden /> : duel.rivalKind === "ghost" ? <History className="h-4 w-4 shrink-0" aria-hidden /> : <Bot className="h-4 w-4 shrink-0" aria-hidden />}</span>
            <RivalTag duel={duel} />
          </span>
        </div>
      </div>

      {outcome ? finale : intro ? (
        <section className="flex min-h-72 flex-col items-center justify-center gap-4 rounded-3xl bg-card p-6 text-center ring-1 ring-border" role="status">
          <p className="max-w-sm text-balance text-sm font-medium leading-relaxed text-muted-foreground">{introText}</p>
          <p className="max-w-full break-words text-xl font-extrabold">{duel.me.name || t("speedduel.you")} <span className="font-medium text-muted-foreground">{t("speedduel.vs")}</span> {rivalName}</p>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={count} aria-hidden initial={reducedMotion ? false : { scale: 1.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-6xl font-black tabular-nums text-primary">{Math.min(3, Math.max(1, count))}</motion.span>
          </AnimatePresence>
        </section>
      ) : (
        <section className="flex flex-col gap-3">
          <div role="timer" aria-label={t("speedduel.timeLeft")} className="h-2 overflow-hidden rounded-full bg-muted">
            <div className={cn("mx-auto h-full rounded-full", left < 0.3 && !reveal ? "bg-danger" : "bg-primary")} style={{ width: `${(reveal || myAnswer ? 0 : left) * 100}%` }} />
          </div>
          <h1 className="text-center text-base font-bold sm:text-lg">{t(ASK[question.kind])}</h1>
          <motion.div key={index} initial={reducedMotion ? false : { opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.18 }} className="flex h-32 items-center justify-center sm:h-36"><QuestionVisual question={question} /></motion.div>
          <div className="grid grid-cols-2 gap-2">
            {question.options.map((code, i) => {
              const known = question.correct >= 0, right = i === question.correct, chosen = myAnswer?.[0] === i, rivalChose = reveal && rivalAnswer?.[0] === i;
              const shown = Boolean(myAnswer) || reveal || now >= qAt + ANSWER_MS;
              return (
                <button
                  key={code} type="button" disabled={!open} onClick={() => onAnswer(i)}
                  className={cn("relative flex min-h-15 items-center justify-center rounded-2xl border-2 px-2 py-2 text-center text-sm font-bold leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-safe:active:scale-[0.97]",
                    !shown && "border-border bg-card hover:border-primary",
                    shown && right && "border-success bg-success/15",
                    shown && known && !right && chosen && "border-danger bg-danger/10",
                    shown && !known && chosen && "border-primary bg-primary/10",
                    shown && !right && !chosen && "border-border bg-card text-muted-foreground")}
                >
                  <span lang={locale} className="min-w-0 hyphens-auto break-words px-3">{countryName(questionCountry(code), locale)}</span>
                  <span aria-hidden className="absolute left-2 top-1 text-[10px] font-semibold text-muted-foreground max-sm:hidden">{i + 1}</span>
                  {shown && right && <Check className="absolute right-1.5 top-1.5 h-4 w-4 text-success" aria-hidden />}
                  {shown && known && !right && chosen && <X className="absolute right-1.5 top-1.5 h-4 w-4 text-danger" aria-hidden />}
                  {rivalChose && <span className="absolute -bottom-2 right-2 rounded-full bg-orange-800 px-1.5 text-[10px] font-bold text-white">{t("speedduel.rivalShort")}</span>}
                </button>
              );
            })}
          </div>
          <p role="status" className="flex min-h-6 items-center justify-center gap-1.5 text-center text-sm font-semibold text-muted-foreground">
            {reveal ? t("speedduel.revealBoth", { me: describe(question, myAnswer, t, locale), rival: describe(question, rivalAnswer, t, locale) })
              : myAnswer ? <>{question.correct >= 0 && `${describe(question, myAnswer, t, locale)} · `}{t(duel.rivalAnswered ? "speedduel.rivalAnswered" : "speedduel.waiting")}</>
              : now >= qAt + ANSWER_MS ? t("speedduel.timeUp")
              : duel.rivalAnswered ? <><Zap className="h-4 w-4 text-warning" aria-hidden />{t("speedduel.rivalAnswered")}</> : null}
          </p>
        </section>
      )}
    </div>
  );
}

interface Tally { score: number; correct: number; total: number; bestStreak: number; hits: string[]; bonus: number; points: number }

/** What a finished duel is worth. Everything is derived from the two answer lists. */
function tally(duel: Duel): Tally {
  const played = Math.min(duel.mine.length, duel.theirs.length);
  let points = 0, correct = 0, streak = 0, bestStreak = 0;
  const hits: string[] = [];
  for (let i = 0; i < played; i++) {
    const question = duel.questions[i], ok = duel.mine[i][0] === question.correct;
    points += answerPoints(question, duel.mine[i]);
    if (ok) { correct++; hits.push(question.answer); }
    streak = ok ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
  }
  const bonus = duel.outcome && !(duel.rivalLeft && played < 5) ? bonusPoints(duel.outcome, duel.rivalKind) : 0;
  return { points, bonus, score: points + bonus, correct, total: Math.max(1, played), bestStreak, hits };
}

function Finale({ duel, practice, single, onAgain, onNewRival, onMenu, onFinish }: { duel: Duel; practice: boolean; single: boolean; onAgain: () => void; onNewRival: () => void; onMenu: () => void; onFinish: () => void }) {
  const { t, locale } = useT();
  const reducedMotion = Boolean(useReducedMotion());
  const result = tally(duel);
  const { position } = evaluate(duel.questions, duel.mine, duel.theirs, duel.length);
  const played = Math.min(duel.mine.length, duel.theirs.length);
  const rivalRight = duel.theirs.slice(0, played).filter(([choice], i) => choice === duel.questions[i].correct).length;
  const live = duel.rivalKind === "live";
  const walkover = duel.outcome === "win" && duel.rivalLeft && played < duel.length && Math.abs(position) < 48;
  const title = duel.outcome === "win" ? "speedduel.win" : duel.outcome === "draw" ? "speedduel.draw" : Math.abs(position) >= 48 ? "speedduel.loss" : "speedduel.lossClose";
  return (
    <motion.div initial={reducedMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reducedMotion ? 0 : 0.5 }} className="flex flex-col gap-3">
      <section className={cn("rounded-3xl border-2 p-5 text-center", duel.outcome === "win" ? "border-success/50 bg-success/10" : "border-border bg-card")}>
        <div role="status">
          <h1 className="flex items-center justify-center gap-2 text-2xl font-black">{duel.outcome === "win" && <Trophy className="h-6 w-6 text-warning" aria-hidden />}{t(title)}</h1>
          {walkover && <p className="mt-1 text-sm font-medium">{t("speedduel.winLeft")}</p>}
          <p className="mt-1 text-sm text-muted-foreground">{t("speedduel.score", { me: result.correct, rival: rivalRight, n: played })}</p>
          {!practice && <p className="mt-2 text-base font-bold tabular-nums">{t("speedduel.points", { n: formatNumber(result.score, locale) })}{result.bonus > 0 && <span className="ml-1.5 text-xs font-medium text-muted-foreground">({t("speedduel.bonus", { n: formatNumber(result.bonus, locale) })})</span>}</p>}
        </div>
        {!single && live && (duel.rivalLeft ? <p role="status" className="mt-3 text-sm font-medium text-muted-foreground">{t("speedduel.rematchGone")}</p> : duel.again.rival && !duel.again.me ? <p role="status" className="mt-3 text-sm font-bold text-primary">{t("speedduel.rematchWanted")}</p> : null)}
        <div className="mt-4 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
          {!single && (live
            ? !duel.rivalLeft && <Button size="lg" onClick={onAgain} disabled={duel.again.me}>{duel.again.me ? <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden /> : <RotateCcw className="h-5 w-5" aria-hidden />}{t(duel.again.me ? "speedduel.rematchAsked" : "speedduel.rematch")}</Button>
            : duel.rivalKind !== "ghost" && <Button size="lg" onClick={onAgain}><RotateCcw className="h-5 w-5" aria-hidden />{t("speedduel.rematch")}</Button>)}
          {!single && <Button size="lg" variant={duel.rivalKind === "ghost" || (live && duel.rivalLeft) ? "primary" : "secondary"} onClick={onNewRival}><Swords className="h-5 w-5" aria-hidden />{t("speedduel.newRival")}</Button>}
          {!single && <Button variant="ghost" onClick={onMenu}>{t("speedduel.otherMode")}</Button>}
          <Button variant="outline" onClick={onFinish}>{t("speedduel.finish")}<ArrowRight className="h-4 w-4" aria-hidden /></Button>
        </div>
      </section>
      {played > 0 && <section className="rounded-3xl bg-card p-4 ring-1 ring-border">
        <div className="mb-2 flex items-center gap-3 text-xs font-bold"><h2 className="flex-1 text-sm">{t("speedduel.review")}</h2><span className="w-12 text-center">{t("speedduel.youShort")}</span><span className="w-12 text-center">{t("speedduel.rivalShort")}</span></div>
        <ol className="flex flex-col divide-y divide-border">
          {duel.questions.slice(0, played).map((question, i) => {
            const country = questionCountry(question.answer);
            const cell = (answer: DuelAnswer) => <span className="flex w-12 flex-col items-center text-[11px] tabular-nums text-muted-foreground" title={describe(question, answer, t, locale)}>{answer[0] === question.correct ? <Check className="h-4 w-4 text-success" aria-hidden /> : <X className="h-4 w-4 text-danger" aria-hidden />}<span className="sr-only">{describe(question, answer, t, locale)}</span>{answer[0] >= 0 && <span aria-hidden>{new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(answer[1] / 1000)} s</span>}</span>;
            return <li key={question.answer} className="flex items-center gap-3 py-2">
              <FlagImage code={country.flag} className="w-9 shrink-0 rounded" />
              <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold leading-tight">{countryName(country, locale)}</span><span className="block text-xs text-muted-foreground">{t(KIND[question.kind])}{question.kind === "capital" && `: ${capitalLabel(country, locale)}`}</span></span>
              {cell(duel.mine[i])}{cell(duel.theirs[i])}
            </li>;
          })}
        </ol>
      </section>}
    </motion.div>
  );
}

// ── Game ──────────────────────────────────────────────────────────────

export function SpeedDuelGame(handlers: PlayHandlers) {
  const { t } = useT();
  const { practice, challenge, seed, onExit, onFinish } = handlers;
  const { phase, find, host, join, playBot, answer, askAgain, toMenu } = useDuel();
  const [startedAt] = useState(() => Date.now());
  const [bank, setBank] = useState<Record<string, Tally>>({});
  const finished = useRef(false);
  const locked = Boolean(challenge);
  const duel = phase.name === "duel" ? phase.duel : null;
  const over = duel?.outcome ? duel.key : null;

  // An asynchronous challenge has a fixed seed and one attempt: straight to GeoBot.
  const auto = useRef(false);
  useEffect(() => {
    if (!locked || auto.current) return;
    auto.current = true;
    playBot("medium", { name: "", guest: true }, { seed });
  }, [locked, playBot, seed]);

  useEffect(() => {
    if (!over) return;
    sound.finish();
    window.scrollTo({ top: 0 });
  }, [over]);

  // Bank each duel once, so a rematch adds to the run instead of replacing it.
  if (duel && over && !bank[over]) setBank({ ...bank, [over]: tally(duel) });

  const done = Object.values(bank);
  const score = done.reduce((sum, d) => sum + d.score, 0);

  function finish() {
    if (finished.current) return;
    if (!done.length) { onExit(); return; }
    finished.current = true;
    onFinish({
      score: practice ? 0 : score, correct: done.reduce((s, d) => s + d.correct, 0), total: done.reduce((s, d) => s + d.total, 0),
      bestStreak: Math.max(...done.map((d) => d.bestStreak)), durationMs: Math.max(500, Date.now() - startedAt), countryHits: done.flatMap((d) => d.hits),
    });
  }
  useCommitOnLeave(finish, { active: done.length > 0 });

  const running = duel && !duel.outcome ? tally(duel).points : 0;
  return <>
    {/* Leaving after at least one finished duel keeps its points. */}
    <GameTopBar title={t("games.speed-duel.name")} onExit={finish} compactMobileTitle>
      {duel && <RoundPill current={Math.min(duel.q + 1, duel.length)} total={duel.length} />}
      {!practice && <ScorePill value={score + running} />}
    </GameTopBar>
    <main className="mx-auto w-full max-w-xl px-4 pb-8 pt-3">
      {phase.name === "menu" ? !locked && <Menu error={phase.error} onFind={find} onHost={host} onJoin={join} onBot={playBot} />
        : phase.name === "searching" ? <Searching since={phase.since} onCancel={toMenu} />
        : phase.name === "hosting" ? <Hosting code={phase.code} onCancel={toMenu} />
        : <DuelView
          key={phase.duel.key}
          duel={phase.duel}
          notice={phase.notice}
          onAnswer={answer}
          finale={phase.duel.outcome && <Finale
            duel={phase.duel} practice={practice} single={locked}
            onAgain={() => { const { rivalKind, me } = phase.duel; if (rivalKind === "live") void askAgain(); else if (rivalKind !== "ghost") playBot(rivalKind, me); }}
            onNewRival={() => void find(phase.duel.me)} onMenu={toMenu} onFinish={finish}
          />}
        />}
    </main>
  </>;
}
