import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowRight, Bot, Check, History, Loader2, Radio, RotateCcw, Swords, Trophy, UserRound, X, Zap, type LucideIcon } from "lucide-react";
import { tileClass, KeyHint, useNumberKeys } from "@/components/game/answers";
import { RoundPill } from "@/components/game/hud";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { countryName } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sound";
import { cn, formatNumber } from "@/lib/utils";
import { Arena, type ArenaHandle } from "./arena";
import { ASK } from "./ask";
import { ANSWER_MS, INTRO_MS, WIN_AT, evaluate, pullOf, questionCountry, type DuelAnswer, type DuelQuestion } from "./engine";
import type { DuelPlayer } from "./protocol";
import { QuestionVisual } from "./question-visual";
import { playedOf, seconds, type Tally } from "./tally";
import type { Duel } from "./use-duel";

type T = ReturnType<typeof useT>["t"];

const displayName = (player: DuelPlayer, t: T) => player.name || t("speedduel.guest");
const RIVAL = { live: [Radio, "speedduel.live"], ghost: [History, "speedduel.ghost"], bot: [Bot, "speedduel.botTag"] } as const;
const rivalOf = (duel: Duel) => RIVAL[duel.rivalKind === "live" || duel.rivalKind === "ghost" ? duel.rivalKind : "bot"];

/** Re-renders when the clock passes one of these moments. */
function useMoments(moments: readonly number[]): number {
  const [now, setNow] = useState(() => Date.now());
  const next = Math.min(...moments.filter((at) => at > now));
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, next - Date.now()));
    return () => clearTimeout(timer);
  }, [next, now]);
  return now;
}

/** Time until `end`, several times a second. Give it a key per countdown. */
function useLeft(end: number, span: number, running: boolean): number {
  const [left, setLeft] = useState(span);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setLeft(Math.min(span, Math.max(0, end - Date.now()))), 100);
    return () => clearInterval(timer);
  }, [end, span, running]);
  return left;
}

/** Number of the question on the screen: the next one counts only once it opens. */
export function QuestionPill({ duel }: { duel: Duel }) {
  const now = useMoments(duel.outcome ? [] : [duel.qAt]);
  const shown = duel.outcome ? playedOf(duel) : now < duel.qAt ? duel.q : duel.q + 1;
  return <RoundPill current={Math.min(duel.length, Math.max(1, shown))} total={duel.length} />;
}

const RING = 2 * Math.PI * 29;
/** The stopwatch between both teams. */
function Watch({ end, running, urgent, children }: { end: number; running: boolean; urgent: boolean; children?: React.ReactNode }) {
  const { t } = useT();
  const left = useLeft(end, ANSWER_MS, running), count = Math.ceil(left / 1000), hurry = running && count <= 3;
  useEffect(() => { if (hurry && urgent && count > 0) sound.tick(); }, [hurry, urgent, count]);
  return (
    <span role="timer" aria-label={running ? `${t("speedduel.timeLeft")}: ${count}` : undefined} className="relative grid h-17 w-17 place-items-center rounded-full bg-[#0b1020] text-white shadow-[0_6px_18px_-6px_rgb(0_0_0/.6)] lg:h-20 lg:w-20">
      <svg viewBox="0 0 68 68" aria-hidden className="absolute inset-0 -rotate-90">
        <circle cx="34" cy="34" r="29" fill="none" stroke="currentColor" strokeOpacity=".18" strokeWidth="5" />
        {running && <circle cx="34" cy="34" r="29" fill="none" stroke={hurry ? "#ff5d5d" : "#ffd34d"} strokeWidth="5" strokeLinecap="round" strokeDasharray={RING} strokeDashoffset={RING * (1 - left / ANSWER_MS)} className="transition-[stroke-dashoffset] duration-100 ease-linear" />}
      </svg>
      {running ? <span key={hurry ? count : "calm"} className={cn("font-display text-3xl font-bold leading-none tabular-nums lg:text-4xl", hurry && "tile-pop text-[#ff9c9c]")}>{count}</span> : children}
    </span>
  );
}

/** One team on the scoreboard: name, right answers and a bar per heave, growing towards the middle. */
function Team({ mine, name, Icon, answers, questions, length, ready }: { mine: boolean; name: string; Icon: LucideIcon; answers: readonly DuelAnswer[]; questions: readonly DuelQuestion[]; length: number; ready: boolean }) {
  const { t, locale } = useT();
  const right = answers.filter(([choice], i) => questions[i].correct >= 0 && choice === questions[i].correct).length;
  return (
    <div aria-label={`${name}: ${right} ${locale === "de" ? "richtig" : "right"}`} role="group" className={cn("flex min-w-0 flex-col gap-1.5 px-3 pb-2.5 pt-2 text-white lg:px-5 lg:pb-3.5 lg:pt-3", mine ? "bg-[linear-gradient(90deg,#1b46b4,#2563eb)] pr-10 lg:pr-14" : "bg-[linear-gradient(270deg,#a62d0c,#c2410c)] pl-10 lg:pl-14")}>
      <p aria-hidden className={cn("flex items-center gap-1.5 font-display font-bold leading-none lg:gap-2.5", !mine && "flex-row-reverse")}>
        {ready ? <Zap key="ready" className="tile-pop h-4.5 w-4.5 shrink-0 fill-[#ffd34d] text-[#ffd34d] lg:h-6 lg:w-6" /> : <Icon className="h-4.5 w-4.5 shrink-0 lg:h-6 lg:w-6" />}
        <span className={cn("min-w-0 flex-1 truncate text-base lg:text-xl", !mine && "text-right")}>{name || t("speedduel.you")}</span>
        <span key={right} className={cn("text-[26px] tabular-nums lg:text-4xl", right > 0 && "tile-pop")}>{right}</span>
      </p>
      <span aria-hidden className={cn("flex h-4 items-end gap-[2px] lg:h-6 lg:gap-1", !mine && "flex-row-reverse")}>
        {Array.from({ length }, (_, i) => {
          const answer = answers[i], known = answer && questions[i].correct >= 0, pull = known ? pullOf(questions[i], answer) : 0;
          return <span key={i} className={cn("min-w-0 flex-1 rounded-[2px] transition-[height] duration-300", pull > 0 ? "bg-white" : pull < 0 ? "bg-black/50" : answer ? "bg-black/25" : "bg-white/30")} style={{ height: pull > 0 ? `${40 + (pull - 8) * 6}%` : "20%" }} />;
        })}
      </span>
    </div>
  );
}

function describe(question: DuelQuestion, answer: DuelAnswer | undefined, t: T, locale: "de" | "en"): string {
  if (!answer || answer[0] < 0) return t("speedduel.noAnswer");
  return answer[0] === question.correct ? t("speedduel.rightIn", { s: seconds(answer[1], locale) }) : t("speedduel.wrong");
}

/** Who tapped this answer, and how fast. */
function Pick({ mine, Icon, ms }: { mine: boolean; Icon: LucideIcon; ms: number }) {
  const { locale } = useT();
  return <span aria-hidden className={cn("tile-pop absolute -top-2 flex h-5 items-center gap-1 rounded-full px-1.5 text-[11px] font-bold tabular-nums text-white shadow-md ring-2 ring-background lg:h-6 lg:px-2 lg:text-xs", mine ? "left-1.5 bg-[#1b4fc4]" : "right-1.5 bg-[#b5380f]")}><Icon className="h-3 w-3" />{seconds(ms, locale)}</span>;
}

export function DuelView({ duel, notice, onAnswer, finale }: { duel: Duel; notice?: "no_server" | "nobody"; onAnswer: (choice: number) => void; finale: React.ReactNode }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const still = Boolean(useReducedMotion());
  const arena = useRef<ArenaHandle>(null);
  const { q, qAt, mine, theirs, questions, outcome } = duel;
  const now = useMoments(outcome ? [] : [qAt, qAt + ANSWER_MS]);

  const intro = !outcome && q === 0 && now < qAt;
  const reveal = Boolean(outcome) || (!intro && now < qAt);
  const played = playedOf(duel);
  const index = outcome ? Math.max(0, played - 1) : reveal ? q - 1 : q;
  const question = questions[Math.min(index, questions.length - 1)];
  const myAnswer = mine[index], rivalAnswer = theirs[index];
  const late = !intro && !reveal && now >= qAt + ANSWER_MS;
  const open = !intro && !reveal && !late && !myAnswer;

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

  useNumberKeys((i) => { if (i < 4) onAnswer(i); }, open);

  // A pressed answer goes grey and drops the focus; the next question takes it up again.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (!document.querySelector('[role="dialog"]')) heading.current?.focus({ preventScroll: true }); }, [index, intro]);

  const lead = Math.abs(position) < 0.5 ? "speedduel.level" : position > 0 ? "speedduel.ahead" : "speedduel.behind";
  const [RivalIcon, tag] = rivalOf(duel);
  const rivalName = `${displayName(duel.rival, t)}${duel.rival.guest && duel.rival.name ? ` (${t("speedduel.guestTag")})` : ""}`;
  const introText = duel.rivalKind === "live" ? t("speedduel.introLive") : duel.rivalKind === "ghost" ? t("speedduel.introGhost", { name: displayName(duel.rival, t), n: duel.length })
    : t(notice === "nobody" ? "speedduel.introNobody" : notice === "no_server" ? "speedduel.introNoServer" : "speedduel.introBot");
  const mark = myAnswer && question.correct >= 0 && myAnswer[0] >= 0 ? (myAnswer[0] === question.correct ? "right" : "wrong") : "none";

  return (
    // A phone on its side has the teams on the left and the question on the right.
    <div className="play-stage sm:max-lg:landscape:grid! sm:max-lg:landscape:max-w-[58rem]! sm:max-lg:landscape:grid-cols-2 sm:max-lg:landscape:gap-4 lg:gap-y-6!">
      <div className="flex flex-col overflow-hidden rounded-3xl shadow-lg ring-1 ring-black/10 lg:col-span-2 dark:ring-white/10">
        <div className="relative h-[clamp(96px,22dvh,230px)] sm:max-lg:landscape:h-auto sm:max-lg:landscape:flex-1 lg:h-[min(24dvh,15rem)]">
          <div className="absolute inset-0">
            <Arena
              ref={arena} position={position} finale={outcome === "win" ? "me" : outcome === "loss" ? "rival" : outcome} reducedMotion={still}
              rival={duel.rivalKind === "live" ? "human" : duel.rivalKind === "ghost" ? "ghost" : "bot"} label={t("speedduel.arena", { state: t(lead) })}
            />
          </div>
        </div>
        <div className="relative grid grid-cols-2">
          <Team mine name={duel.me.name || t("speedduel.you")} Icon={UserRound} answers={mine} questions={questions} length={duel.length} ready={false} />
          <Team mine={false} name={rivalName} Icon={duel.rivalKind === "live" ? UserRound : RivalIcon} answers={reveal ? theirs : theirs.slice(0, q)} questions={questions} length={duel.length} ready={!reveal && !intro && duel.rivalAnswered} />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[62%]">
            <Watch key={intro ? "intro" : `${q}:${reveal}`} end={qAt + ANSWER_MS} running={!intro && !reveal && !late} urgent={open}>
              {outcome ? (outcome === "win" ? <Trophy className="h-7 w-7 text-[#ffd34d]" aria-hidden /> : <Swords className="h-7 w-7" aria-hidden />)
                : intro ? <span aria-hidden className="font-display text-lg font-bold lg:text-xl">{t("speedduel.vs")}</span>
                  : mark === "right" ? <Check className="tile-pop h-8 w-8 text-[#5fe39a]" strokeWidth={3.4} aria-hidden /> : mark === "wrong" ? <X className="tile-pop h-8 w-8 text-[#ff8b8b]" strokeWidth={3.4} aria-hidden /> : <span aria-hidden className="font-display text-2xl font-bold text-white/60">0</span>}
            </Watch>
          </div>
        </div>
      </div>

      {outcome ? finale : intro ? (
        <Versus me={duel.me.name || t("speedduel.you")} rival={rivalName} RivalIcon={RivalIcon} tag={t(tag)} text={introText} start={qAt} />
      ) : (
        <div className="contents sm:max-lg:landscape:flex sm:max-lg:landscape:flex-col">
          <div className="flex min-h-0 flex-1 flex-col sm:max-lg:landscape:flex-row sm:max-lg:landscape:items-center sm:max-lg:landscape:gap-4 lg:flex-none">
            <h2 ref={heading} tabIndex={-1} className="mt-3 text-center font-display text-[22px] font-bold leading-tight outline-none sm:max-lg:landscape:order-2 sm:max-lg:landscape:mt-0 sm:max-lg:landscape:flex-1 sm:max-lg:landscape:text-left lg:mt-0 lg:text-left lg:text-4xl">{t(ASK[question.kind])}</h2>
            <div key={index} className="prompt-in relative my-1.5 min-h-24 flex-1 sm:max-lg:landscape:my-0 sm:max-lg:landscape:min-h-20 sm:max-lg:landscape:self-stretch lg:mb-0 lg:mt-4 lg:h-[min(30dvh,18rem)] lg:flex-none"><div className="absolute inset-0 flex items-center justify-center"><QuestionVisual question={question} /></div></div>
          </div>
          <div className="flex flex-col gap-2 pt-2 lg:pt-0">
            <div role="group" aria-label={de ? "Antworten" : "Answers"} className="grid auto-rows-fr grid-cols-2 gap-2.5 lg:gap-3">
              {question.options.map((code, i) => {
                const known = question.correct >= 0, right = i === question.correct, chosen = myAnswer?.[0] === i;
                const shown = Boolean(myAnswer) || reveal || late;
                return (
                  <button
                    key={code} type="button" disabled={!open} onClick={() => onAnswer(i)}
                    className={cn(
                      tileClass(!shown ? "open" : known && right ? "right" : known && chosen ? "wrong" : "rest"),
                      "min-h-[4.6rem] justify-center rounded-3xl px-2 text-center text-[17px] sm:max-lg:landscape:min-h-14 sm:max-lg:landscape:text-[15px] lg:min-h-[5.6rem] lg:text-xl",
                      shown && !known && chosen && "border-primary bg-primary/12 text-foreground dark:border-primary",
                    )}
                  >
                    <span className="absolute left-3 top-3 max-lg:hidden"><KeyHint index={i} plain={shown && known && (right || chosen)} /></span>
                    <span lang={locale} className="min-w-0 hyphens-auto break-words">{countryName(questionCountry(code), locale)}</span>
                    {shown && chosen && <Pick mine Icon={UserRound} ms={myAnswer[1]} />}
                    {reveal && rivalAnswer?.[0] === i && <Pick mine={false} Icon={duel.rivalKind === "live" ? UserRound : RivalIcon} ms={rivalAnswer[1]} />}
                  </button>
                );
              })}
            </div>
            <p role="status" className="flex min-h-5 items-center justify-center gap-1.5 text-center text-[13px] font-semibold leading-tight text-muted-foreground lg:text-base">
              {reveal ? (de ? `Du: ${describe(question, myAnswer, t, locale)}. Gegenüber: ${describe(question, rivalAnswer, t, locale)}.` : `You: ${describe(question, myAnswer, t, locale)}. Rival: ${describe(question, rivalAnswer, t, locale)}.`)
                : myAnswer ? t(duel.rivalAnswered ? "speedduel.rivalAnswered" : "speedduel.waiting")
                  : late ? t("speedduel.timeUp")
                    : duel.rivalAnswered ? <><Zap className="h-4 w-4 fill-current text-amber-600 dark:text-amber-400" aria-hidden />{t("speedduel.rivalAnswered")}</> : null}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** Both sides line up: names on their colours, the countdown between them. */
function Versus({ me, rival, RivalIcon, tag, text, start }: { me: string; rival: string; RivalIcon: LucideIcon; tag: string; text: string; start: number }) {
  const left = useLeft(start, INTRO_MS, true), count = Math.min(3, Math.max(1, Math.ceil(left / 1000)));
  useEffect(() => { sound.tick(); }, [count]);
  return (
    <section className="mt-3 flex min-h-56 flex-1 flex-col gap-3 sm:max-lg:landscape:mt-0 sm:max-lg:landscape:min-h-0 lg:col-span-2 lg:mt-0 lg:min-h-[min(40dvh,22rem)]">
      <div className="relative isolate flex-1 overflow-hidden rounded-3xl text-white">
        <div aria-hidden className="absolute inset-y-0 left-0 -z-10 w-[57%] bg-[linear-gradient(120deg,#1b46b4,#3b82f6)] transition-transform duration-500 ease-out [clip-path:polygon(0_0,100%_0,76%_100%,0_100%)] starting:-translate-x-full" />
        <div aria-hidden className="absolute inset-y-0 right-0 -z-10 w-[57%] bg-[linear-gradient(300deg,#a62d0c,#ea580c)] transition-transform duration-500 ease-out [clip-path:polygon(24%_0,100%_0,100%_100%,0_100%)] starting:translate-x-full" />
        <p className="absolute left-4 top-4 max-w-[46%] break-words font-display text-2xl font-bold leading-tight [text-shadow:0_1px_6px_rgb(0_0_0/.35)] lg:left-8 lg:top-8 lg:text-5xl">{me}</p>
        <p className="absolute bottom-4 right-4 max-w-[50%] break-words text-right font-display text-2xl font-bold leading-tight [text-shadow:0_1px_6px_rgb(0_0_0/.35)] lg:bottom-8 lg:right-8 lg:text-5xl">{rival}<span className="mt-1 flex items-center justify-end gap-1.5 font-sans text-sm font-semibold lg:text-lg"><RivalIcon className="h-4 w-4 lg:h-5 lg:w-5" aria-hidden />{tag}</span></p>
        <span key={count} aria-hidden className="animate-pop absolute left-1/2 top-1/2 -ml-12 -mt-12 grid h-24 w-24 place-items-center rounded-full bg-white font-display text-7xl font-bold tabular-nums text-[#0b1020] shadow-[0_10px_30px_-8px_rgb(0_0_0/.55)] lg:-ml-16 lg:-mt-16 lg:h-32 lg:w-32 lg:text-8xl">{count}</span>
      </div>
      <p role="status" className="mx-auto max-w-md text-center text-[15px] font-medium leading-snug text-muted-foreground lg:max-w-none lg:text-lg">{text}</p>
    </section>
  );
}

export function Finale({ duel, result, practice, single, onAgain, onNewRival, onMenu, onFinish }: { duel: Duel; result: Tally; practice: boolean; single: boolean; onAgain: () => void; onNewRival: () => void; onMenu: () => void; onFinish: () => void }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { const timer = setTimeout(() => first.current?.focus({ preventScroll: true }), 650); return () => clearTimeout(timer); }, []);
  const played = playedOf(duel);
  const { position } = evaluate(duel.questions, duel.mine, duel.theirs, duel.length);
  const rivalRight = duel.theirs.slice(0, played).filter(([choice], i) => choice === duel.questions[i].correct).length;
  const live = duel.rivalKind === "live", won = duel.outcome === "win";
  const walkover = won && duel.rivalLeft && played < duel.length && Math.abs(position) < WIN_AT;
  const title = won ? "speedduel.win" : duel.outcome === "draw" ? "speedduel.draw" : Math.abs(position) >= WIN_AT ? "speedduel.loss" : "speedduel.lossClose";
  const list = duel.questions.slice(0, played);
  const missed = list.filter((question, i) => duel.mine[i][0] !== question.correct);
  const fastest = list.map((question, i) => ({ question, ms: duel.mine[i][0] === question.correct ? duel.mine[i][1] : Infinity })).sort((a, b) => a.ms - b.ms)[0];
  const again = !single && (live ? !duel.rivalLeft : duel.rivalKind !== "ghost");
  const main = "col-span-full min-h-14 rounded-2xl text-lg", small = "min-h-12 rounded-2xl px-1.5 text-[13px] leading-tight lg:px-3 lg:text-[15px]";
  return (
    <section className="dock-in mt-3 flex flex-1 flex-col justify-between gap-3 rounded-3xl bg-card p-3.5 shadow-[0_6px_22px_-12px_oklch(0.2_0.02_255/.3)] sm:max-lg:portrait:max-h-[32rem] sm:max-lg:landscape:mt-0 lg:col-span-2 lg:mt-0 lg:grid lg:min-h-[min(40dvh,22rem)] lg:grid-cols-[1.2fr_1fr] lg:items-center lg:gap-12 lg:p-8 dark:border dark:border-border dark:shadow-none">
      <div className="flex flex-1 flex-col justify-center gap-2 text-center lg:gap-4 lg:text-left">
        <div role="status">
          <h2 className={cn("flex items-center justify-center gap-2 font-display text-3xl font-bold leading-tight lg:justify-start lg:text-6xl", won && "text-success")}>{won && <Trophy className="h-7 w-7 shrink-0 lg:h-12 lg:w-12" aria-hidden />}{t(title)}</h2>
          {walkover && <p className="mt-1 text-[15px] font-medium">{t("speedduel.winLeft")}</p>}
          <p className="sr-only">{t("speedduel.score", { me: result.correct, rival: rivalRight, n: played })}</p>
          {!practice && result.score > 0 && (
            <p className="mt-1 flex flex-wrap items-baseline justify-center gap-x-2 text-lg font-bold tabular-nums lg:justify-start lg:text-2xl">
              {t("speedduel.points", { n: formatNumber(result.score, locale) })}{result.bonus > 0 && <span className="text-[13px] font-medium text-muted-foreground lg:text-base">{t("speedduel.bonus", { n: formatNumber(result.bonus, locale) })}</span>}
            </p>
          )}
        </div>
        {fastest && Number.isFinite(fastest.ms) && (
          <p className="flex items-center justify-center gap-1.5 text-sm sm:max-lg:landscape:hidden lg:justify-start lg:text-lg"><Zap className="h-4 w-4 shrink-0 fill-current text-amber-600 lg:h-5 lg:w-5 dark:text-amber-400" aria-hidden />{de ? "Dein schnellster Zug:" : "Your fastest pull:"} <strong className="truncate">{countryName(questionCountry(fastest.question.answer), locale)}</strong> {seconds(fastest.ms, locale)} s</p>
        )}
        {missed.length > 0 && (
          <div className="sm:max-lg:landscape:hidden">
            <h3 className="text-[13px] font-semibold text-muted-foreground lg:text-base">{de ? "Fürs nächste Mal merken" : "Worth remembering for next time"}</h3>
            {/* Two rows on a phone; the list of answers at the end holds them all. */}
            <ul className="mt-1.5 flex flex-wrap justify-center gap-1.5 max-lg:max-h-[3.9rem] max-lg:overflow-hidden lg:justify-start">
              {missed.slice(0, 8).map((question) => { const country = questionCountry(question.answer); return <li key={question.answer} className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-muted py-1 pl-1.5 pr-2.5 text-[13px] font-semibold lg:text-[15px]"><FlagImage code={country.flag} className="w-6 shrink-0 rounded-[3px]" /><span className="min-w-0 truncate">{countryName(country, locale)}</span></li>; })}
            </ul>
          </div>
        )}
      </div>
      <div className={cn("grid gap-2", again ? "grid-cols-3" : "grid-cols-2")}>
        {!single && live && (duel.rivalLeft ? !walkover && <p role="status" className="col-span-full text-center text-sm font-medium text-muted-foreground">{t("speedduel.rematchGone")}</p> : duel.again.rival && !duel.again.me ? <p role="status" className="tile-pop col-span-full text-center text-[15px] font-bold text-primary">{t("speedduel.rematchWanted")}</p> : null)}
        {again && <Button ref={first} size="lg" className={cn(main, live && duel.again.me && "px-3 text-[15px]")} onClick={onAgain} disabled={live && duel.again.me}>{live && duel.again.me ? <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden /> : <RotateCcw className="h-5 w-5" aria-hidden />}{t(live && duel.again.me ? "speedduel.rematchAsked" : "speedduel.rematch")}</Button>}
        {!single && (again
          ? <Button variant="secondary" className={small} onClick={onNewRival}>{t("speedduel.newRival")}</Button>
          : <Button ref={first} size="lg" className={main} onClick={onNewRival}><Swords className="h-5 w-5" aria-hidden />{t("speedduel.newRival")}</Button>)}
        {!single && <Button variant="secondary" className={small} onClick={onMenu}>{t("speedduel.otherMode")}</Button>}
        {single
          ? <Button ref={first} size="lg" className={main} onClick={onFinish}>{t("speedduel.finish")}<ArrowRight className="h-5 w-5" aria-hidden /></Button>
          : <Button variant="secondary" className={small} onClick={onFinish}>{t("speedduel.finish")}</Button>}
      </div>
    </section>
  );
}
