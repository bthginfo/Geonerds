"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { useReducedMotion } from "framer-motion";
import { Minus, Plus } from "lucide-react";
import { AnswerDock } from "@/components/game/answer-dock";
import { AnswerTiles } from "@/components/game/answers";
import { usePracticeRounds } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { useRunLog } from "@/games/season-kit";
import { useT } from "@/i18n/I18nProvider";
import { newRunSeed } from "@/lib/random";
import { cn } from "@/lib/utils";
import { STEP } from "./dial";
import { DateLeaf } from "./date-leaf";
import { HintGlobe, preloadGlobe } from "./hint-globe";
import { layoutOf } from "./layout";
import { flagOf, regionName, whereIn, type Place } from "./places";
import { makeRounds, minutesAt, roundKey, type Round } from "./rounds";
import { difference, gradeOf, guessPoints, pickPoints } from "./score";
import { Stage, type Phase, type StageHandle } from "./stage";
import { TEXTS } from "./texts";

/** Heights on an upright screen: the question above the wreath, the buttons below it. */
const CARD: Record<Round["kind"], number> = { wreath: 112, duel: 74, find: 74 };
const FOOT: Record<Round["kind"], number> = { wreath: 82, duel: 90, find: 154 };

/** How a round was answered: minutes for the wreath, the id of a city for the rounds with buttons. */
interface Answer { key: string; minutes: number; pick: string | null }

export function MidsummerSunGame(handlers: PlayHandlers) {
  const { t, locale } = useT(), x = TEXTS[locale], reduced = useReducedMotion() ?? false;
  const { difficulty, practice } = handlers;
  const [all] = useState(() => makeRounds(handlers.seed ?? newRunSeed(), difficulty, handlers.recent));
  const rounds = usePracticeRounds(all, roundKey), title = t("games.midsummer-sun.name");
  const log = useRunLog(handlers, rounds.length, { name: title, icon: "🌼" });
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("ask");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const stage = useRef<StageHandle>(null);
  const round = rounds[index], next = rounds[index + 1];

  const root = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null), inset = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState<{ width: number; height: number; top: number; below: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const now = { width: root.current?.clientWidth ?? 0, height: root.current?.clientHeight ?? 0, top: bar.current?.offsetHeight ?? 56, below: inset.current?.offsetHeight ?? 0 };
      setScreen((old) => (old && old.width === now.width && old.height === now.height && old.top === now.top && old.below === now.below ? old : now));
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const element of [root.current, bar.current]) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // One layout for each kind of round. As long as the screen keeps its size they stay the same objects.
  const layouts = useMemo(() => screen && Object.fromEntries((["wreath", "duel", "find"] as const).map((kind) => [kind, layoutOf({ ...screen, card: CARD[kind], foot: FOOT[kind] + screen.below })])) as Record<Round["kind"], ReturnType<typeof layoutOf>>, [screen]);

  useEffect(() => {
    preloadGlobe();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  const given = answer?.key === round.key ? answer : null, streak = log.streak;
  const result = given && judge(round, given, difficulty, phase === "told" ? 0 : streak);
  const reveal = (minutes: number, pick: string | null) => { if (phase !== "ask") return; setAnswer({ key: round.key, minutes, pick }); setPhase("show"); };
  const confirm = () => reveal(stage.current?.minutes() ?? 0, null);
  const [won, setWon] = useState({ points: 0, streak: 0 });
  /** The day has played: now the answer counts. */
  const settle = () => {
    if (!given || !result || phase !== "show") return;
    const place = subjectOf(round);
    log.add({
      key: round.key, good: result.good, points: result.points, cca3: place.cca3, flag: flagOf(place), at: [place.lat, place.lng],
      subject: round.kind === "wreath" ? `${place.name[locale]}${round.day === "december" ? `, ${x.date.december}` : ""}` : round.kind === "duel" ? round.places.map((one) => one.name[locale]).join(" / ") : x.clock(round.minutes),
      answer: round.kind === "wreath" ? x.clock(round.minutes) : place.name[locale],
      picked: round.kind === "wreath" ? x.clock(given.minutes) : given.pick ? optionsOf(round).find((one) => one.id === given.pick)?.name[locale] : undefined,
    });
    setWon({ points: result.points, streak: result.good ? streak + 1 : 0 });
    setPhase("told");
  };
  const last = index + 1 >= rounds.length;
  const forward = () => { if (last) { log.finish(); return; } setIndex(index + 1); setPhase("ask"); setAnswer(null); };

  const layout = layouts?.[round.kind] ?? null, side = layout?.side ?? false, small = side && (screen?.height ?? 0) < 560;
  const place = subjectOf(round), told = phase === "told";
  const question = <Question round={round} locale={locale} large={side && !small} />;
  // Easy shows day and night, medium only the place. Afterwards everybody sees why it was so.
  const light = told || (difficulty === "easy" && round.kind === "wreath");
  const globe = (size: number) => (round.kind === "wreath" && difficulty !== "hard") || told ? <HintGlobe place={place} minutes={round.kind === "duel" ? round.minutes[round.longer] : round.minutes} day={round.kind === "wreath" ? round.day : "june"} light={light} size={size} label={x.globe(place.name[locale], light)} /> : null;

  const leaf = round.kind === "wreath" && difficulty === "hard" && !told && <DateLeaf day={round.day} month={x.month[round.day]} large={side && !small} />;

  // In a search the times of the other cities appear at once: one can compare them while the day plays.
  const open = told || (round.kind === "find" && phase === "show");
  const tiles = round.kind !== "wreath" && (
    <AnswerTiles
      options={optionsOf(round).map((one) => ({ id: one.id, label: one.name[locale], flag: flagOf(one), flagFirst: true, detail: open ? x.clock(minutesAt(one)) : regionName(one, locale) }))}
      correctId={place.id} picked={given?.pick ?? null} answered={open} disabled={phase !== "ask"} onPick={(id) => reveal(0, id)}
      // Half transparent, the other options would be hard to read on top of a landscape.
      className={side ? undefined : "[&>button:not(.tile-pop):not(.animate-shake)]:bg-card/92"}
    />
  );
  const controls = round.kind === "wreath" ? <Turner x={x} disabled={phase !== "ask"} onTurn={(by) => stage.current?.nudge(by)} onDone={confirm} /> : tiles;
  const dock = told && given && result && (
    <AnswerDock
      className="mx-0 sm:mb-0" good={result.good} title={titleOf(round, result, x)} points={practice ? undefined : won.points} streak={won.streak} last={last} onNext={forward}
      answer={round.kind === "wreath" ? x.answer(round.minutes) : round.kind === "duel" ? x.longer(place.name[locale], Math.abs(Math.round(round.minutes[0]) - Math.round(round.minutes[1]))) : place.name[locale]}
      flag={round.kind === "wreath" ? undefined : flagOf(place)}
      picked={round.kind === "wreath" ? { label: `${x.clock(given.minutes)}${x.apart(result.off)}` } : { label: optionsOf(round).find((one) => one.id === given.pick)?.name[locale] ?? "" }}
    >
      {/* The dock itself names the player's answer only when it was wrong. */}
      {round.kind === "wreath" && result.good && <p className="-mt-1.5 leading-snug">{x.guess(given.minutes, result.off)}</p>}
      <div className="flex items-center gap-3">
        {(!side || small) && globe(68)}
        <p className="min-w-0 flex-1 leading-snug">{whyOf(round, locale)}</p>
      </div>
    </AnswerDock>
  );

  return (
    <div ref={root} className="fixed inset-0 z-[45] flex select-none flex-col overflow-hidden bg-background text-foreground">
      {layout && layouts && (
        <Stage
          ref={stage} round={round} layout={layout} next={next && { round: next, layout: layouts[next.kind] }} phase={phase} exact={round.kind === "wreath" && result?.grade === "exact"} reduced={reduced}
          names={round.kind === "duel" ? round.places.map((one) => one.name[locale]) : [place.name[locale]]} picked={round.kind === "duel" && given ? round.places.findIndex((one) => one.id === given.pick) : undefined}
          hint={index === 0 ? x.drag : undefined} spoken={x.spoken}
          label={round.kind === "wreath" ? x.slider(whereIn(place, locale)) : round.kind === "duel" ? x.split(round.places[0].name[locale], round.places[1].name[locale]) : x.shows(round.minutes)}
          onConfirm={confirm} onRest={settle} onSide={(half) => { if (round.kind === "duel") reveal(0, round.places[half].id); }}
        />
      )}
      <div ref={bar} className="relative z-30 pt-[env(safe-area-inset-top,0px)]">
        <GameTopBar title={t("games.midsummer-sun.name")} onExit={log.complete ? log.finish : handlers.onExit} leave={log.complete ? undefined : log.leave}>
          <RoundPill current={index + 1} total={rounds.length} />
          <StreakPill value={streak} />
          {!practice && <ScorePill value={log.score} />}
        </GameTopBar>
        <ProgressBar value={log.marks.length / rounds.length} />
      </div>
      <div ref={inset} aria-hidden className="pointer-events-none absolute bottom-0 h-[env(safe-area-inset-bottom,0px)]" />
      {layout && screen && (side ? (
        <aside className={cn("absolute bottom-0 right-0 z-10 flex flex-col border-l border-border/60 bg-background", small ? "gap-2 p-3" : "gap-5 p-6")} style={{ top: screen.top, width: layout.panel }}>
          {/* On a phone held sideways the answer needs the whole panel. */}
          {!(small && told) && (
            <div className={cn("flex items-center gap-3", !small && "flex-col items-start gap-5")}>
              <div className="min-w-0 flex-1">{question}</div>
              {small ? leaf || globe(76) : <div className="grid w-full place-items-center" style={{ minHeight: 196 }}>{leaf || globe(196)}</div>}
            </div>
          )}
          <div className="min-h-0 flex-1" />
          {dock || controls}
        </aside>
      ) : (
        <>
          <div className={cn("pointer-events-none absolute inset-x-0 z-10 px-3 transition-[opacity,transform] duration-300 motion-reduce:transition-none", phase !== "ask" && "-translate-y-2 opacity-0")} style={{ top: screen.top + 8 }} aria-hidden={phase !== "ask"}>
            <div className="mx-auto flex max-w-md items-center gap-3 rounded-3xl bg-card px-4 shadow-[0_6px_20px_-8px_oklch(0.3_0.08_270/.55)]" style={{ minHeight: CARD[round.kind] - 14 }}>
              <div className="min-w-0 flex-1 py-2">{question}</div>
              {leaf || (phase === "ask" && globe(screen.width < 380 ? 72 : 84))}
            </div>
          </div>
          {!told && <div className={cn("absolute inset-x-0 bottom-0 z-10 mx-auto w-full max-w-md px-3 pb-[calc(14px+env(safe-area-inset-bottom,0px))] transition-opacity duration-200", phase === "show" && round.kind === "wreath" && "pointer-events-none opacity-0")}>{controls}</div>}
          {told && <div className="absolute inset-x-0 bottom-0 z-20 mx-auto w-full max-w-md sm:pb-4">{dock}</div>}
        </>
      ))}
    </div>
  );
}

const subjectOf = (round: Round): Place => (round.kind === "duel" ? round.places[round.longer] : round.place);
const optionsOf = (round: Round): readonly Place[] => (round.kind === "duel" ? round.places : round.kind === "find" ? round.options : [round.place]);

function judge(round: Round, answer: Answer, difficulty: PlayHandlers["difficulty"], streak: number) {
  if (round.kind !== "wreath") { const good = answer.pick === subjectOf(round).id; return { good, off: 0, grade: null, points: pickPoints(difficulty, good, streak) }; }
  const off = difference(answer.minutes, round.minutes), grade = gradeOf(difficulty, off);
  return { good: grade !== "off", off: answer.minutes < Math.round(round.minutes) ? -off : off, grade, points: guessPoints(difficulty, off, streak) };
}

function titleOf(round: Round, { grade, off }: ReturnType<typeof judge>, x: (typeof TEXTS)["en"]) {
  if (round.kind !== "wreath" || !grade) return undefined;
  return grade === "exact" ? (off === 0 ? x.minute : x.exact) : grade === "close" ? x.close : grade === "good" ? x.good : off < 0 ? x.short : x.long;
}

function whyOf(round: Round, locale: "en" | "de") {
  const x = TEXTS[locale];
  if (round.kind === "duel") return x.north(round.places[round.longer].name[locale], round.places[1 - round.longer].name[locale]);
  return round.kind === "wreath" && round.day === "december" ? x.winter(minutesAt(round.place), round.place.lat > 0) : round.place.why[locale];
}

/** The question stays the same from round to round; what changes is the place, so that is what one sees. */
function Question({ round, locale, large }: { round: Round; locale: "en" | "de"; /** Beside the picture on a big screen. */ large: boolean }) {
  const x = TEXTS[locale];
  if (round.kind !== "wreath") return <h2 className={cn("text-balance font-display font-bold leading-tight", large ? "text-3xl" : "text-xl sm:text-2xl")}>{round.kind === "duel" ? x.askDuel : x.askFind}</h2>;
  const { place, day } = round, flag = flagOf(place), name = place.name[locale];
  return (
    <h2>
      <span className={cn("block text-pretty font-semibold leading-tight", large ? "text-base" : "text-sm", day === "december" ? "text-foreground" : "text-muted-foreground")}>{x.ask[day]}</span>
      <span className={cn("mt-0.5 block hyphens-auto break-words font-display font-bold leading-[1.05]", large ? (name.length > 15 ? "text-[36px]" : "text-[44px]") : name.length > 15 ? "text-[23px]" : "text-[28px]")}>{name}</span>
      <span className={cn("mt-1 flex items-center gap-1.5 font-medium leading-tight text-muted-foreground", large ? "text-base" : "text-[13px]")}>{flag && <FlagImage code={flag} className={cn("shrink-0 rounded-[3px]", large ? "w-7" : "w-5.5")} />}<span className="min-w-0">{regionName(place, locale)}</span></span>
    </h2>
  );
}

/** Without dragging: five minutes less, five minutes more, and done. A held button keeps turning. */
function Turner({ x, disabled, onTurn, onDone }: { x: (typeof TEXTS)["en"]; disabled: boolean; onTurn: (by: number) => void; onDone: () => void }) {
  const timer = useRef(0), turn = useRef(onTurn);
  useEffect(() => { turn.current = onTurn; });
  const stop = () => window.clearTimeout(timer.current);
  useEffect(() => stop, []);
  const hold = (by: number) => (event: PointerEvent) => {
    if (event.button !== 0) return;
    const again = (wait: number) => { timer.current = window.setTimeout(() => { turn.current(by); again(70); }, wait); };
    turn.current(by);
    again(380);
  };
  const step = (by: number, label: string, Icon: typeof Plus) => (
    // A click without a pointer comes from the keyboard.
    <Button variant="outline" disabled={disabled} aria-label={label} title={label} className="min-h-13 w-15 shrink-0 touch-manipulation border-transparent px-0 shadow-[0_2px_10px_-3px_oklch(0.3_0.08_270/.45)] dark:border-border" onPointerDown={hold(by)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(event) => event.preventDefault()} onClick={(event) => { if (event.detail === 0) onTurn(by); }}><Icon className="h-5.5 w-5.5" strokeWidth={2.6} aria-hidden /></Button>
  );
  return (
    <div className="flex gap-2.5">
      {step(-STEP, x.less, Minus)}
      <Button size="lg" disabled={disabled} className="flex-1 shadow-[0_2px_10px_-3px_oklch(0.3_0.08_270/.45)]" onClick={onDone}>{x.done}</Button>
      {step(STEP, x.more, Plus)}
    </div>
  );
}
