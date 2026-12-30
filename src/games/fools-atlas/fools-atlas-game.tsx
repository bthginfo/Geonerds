"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Eye } from "lucide-react";
import { AnswerDock } from "@/components/game/answer-dock";
import { usePracticeRounds } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { GameLoadState } from "@/games/load-state";
import { useRunLog } from "@/games/season-kit";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { newRunSeed } from "@/lib/random";
import type { Locale } from "@/lib/types";
import { Cover } from "./book";
import { Catch } from "./catch";
import { centresOf, explain } from "./explain";
import { paperOf, type Size } from "./ground";
import { LaidPage, type Laid } from "./laid-page";
import { TITLES } from "./names";
import { loadWorld, openPage, windowFor, type World } from "./open-page";
import type { Point } from "./plane";
import { FRESH, settled, turnPage, type PageAction, type PageState } from "./play";
import { subjectOf } from "./pranks";
import { makeRun, type Round } from "./run";
import { pointsFor, triesFor } from "./score";
import { atlasSound } from "./sounds";
import { playSpring } from "./spring";
import { spotOf } from "./stick";
import { nameThing, tell } from "./tell";
import { TEXTS } from "./texts";
import { thingAt, thingsOf, type Thing } from "./touch";
import css from "./atlas.module.css";

/** Milliseconds: the cover lies still, opens; a page turns; a mistake is circled before it is put right. */
const PAUSE = 260, OPENING = 880, TURNING = 470, CIRCLED = 900;
/** Air between the page and the edges of its place; below it lie the edges of the other pages. */
const AIR: Size = { width: 16, height: 20 };

export function FoolsAtlasGame(handlers: PlayHandlers) {
  const { t, locale } = useT(), [world, setWorld] = useState<World | null>(null), [failed, setFailed] = useState(false);
  const [dealt] = useState(() => makeRun(handlers.seed ?? newRunSeed(), handlers.difficulty, handlers.recent?.seen)), rounds = usePracticeRounds(dealt, (round) => round.key);
  useEffect(() => {
    let gone = false;
    loadWorld().then((data) => { if (!gone) setWorld(data); }).catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, []);
  if (failed || !rounds.length) return <><GameTopBar title={t("games.fools-atlas.name")} onExit={handlers.onExit} /><GameLoadState onExit={handlers.onExit} failed={failed} empty={!failed} /></>;
  return <Atlas handlers={handlers} rounds={rounds} world={world} locale={locale} />;
}

function Atlas({ handlers, rounds, world, locale }: { handlers: PlayHandlers; rounds: readonly Round[]; world: World | null; locale: Locale }) {
  const { t } = useT(), x = TEXTS[locale], reduced = useReducedMotion() ?? false, { difficulty, practice } = handlers;
  const log = useRunLog(handlers, rounds.length, { name: t("games.fools-atlas.name"), icon: "🐟" }), { begin } = log;
  const [index, setIndex] = useState(0), [state, setState] = useState<PageState>(FRESH), [size, setSize] = useState<Size | null>(null);
  const [book, setBook] = useState<"shut" | "opening" | "open" | "closed">(reduced ? "open" : "shut"), [leaving, setLeaving] = useState<Laid | null>(null);
  const latest = useRef(state), desk = useRef<HTMLDivElement>(null), sheet = useRef<HTMLElement>(null), byKey = useRef(false);
  const round = rounds[index], pranks = round.pranks.length, tries = practice ? Infinity : triesFor(difficulty, pranks), last = index === rounds.length - 1;

  /** Taps can come faster than renders, so the state of the page is kept in a ref as well. */
  const act = useCallback((action: PageAction) => { latest.current = turnPage(latest.current, action); setState(latest.current); return latest.current; }, []);

  // The atlas takes the room that is left over on the desk.
  useEffect(() => {
    const element = desk.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setSize((old) => {
      const next = windowFor({ width: element.clientWidth, height: element.clientHeight }, AIR);
      return old && old.width === next.width && old.height === next.height ? old : next;
    }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const scene = useMemo(() => (world && size ? openPage(round, size, locale, world) : null), [round, size, locale, world]), ready = scene !== null;
  const things = useMemo(() => (scene ? thingsOf(scene, new Set(state.solved)) : []), [scene, state.solved]);
  const facts = useMemo(() => (world ? round.pranks.map((prank) => explain(prank, round.page, locale, centresOf(world.countries))) : []), [world, round, locale]);

  useEffect(() => { if (ready) begin(); }, [ready, begin]);
  useEffect(() => {
    if (!ready || (book !== "shut" && book !== "opening")) return;
    const timer = setTimeout(() => { if (book === "shut") { setBook("opening"); atlasSound.open(); } else setBook("open"); }, book === "shut" ? PAUSE : OPENING);
    return () => clearTimeout(timer);
  }, [ready, book]);
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), TURNING);
    return () => clearTimeout(timer);
  }, [leaving]);

  // While the player reads, the next page is drawn.
  const over = settled(state, pranks);
  useEffect(() => {
    if (!world || !size || last || !over) return;
    const timer = setTimeout(() => openPage(rounds[index + 1], size, locale, world), 120);
    return () => clearTimeout(timer);
  }, [world, size, last, over, rounds, index, locale]);

  // A prank springs back. One that had to be given away is circled first, so that everybody looks at the right spot.
  const { busy, given } = state;
  useEffect(() => {
    if (busy === null || !scene) return;
    let stop = () => {};
    const done = () => { act({ type: "sprung" }); if (!latest.current.given) { atlasSound.stick(); haptic.tap(); } };
    const timer = setTimeout(() => {
      atlasSound.spring(scene.pranks[busy].kind);
      if (reduced || !sheet.current) done(); else stop = playSpring(sheet.current, scene, new Set(latest.current.solved), busy, done);
    }, given ? CIRCLED : 90);
    return () => { clearTimeout(timer); stop(); };
  }, [busy, given, scene, reduced, act]);

  // Whoever plays with the keyboard goes on with the keyboard on the new page.
  useEffect(() => { if (index && byKey.current) sheet.current?.querySelector<HTMLElement>("[data-thing][tabindex='0']")?.focus({ preventScroll: true }); }, [index]);

  /** Writes the page into the run at the moment it is decided. */
  const note = (before: PageState, after: PageState, picked: Thing | null) => {
    const decided = (one: PageState) => one.given || one.caught.length >= pranks;
    if (decided(before) || !decided(after) || !scene) return;
    const good = after.caught.length >= pranks, [lng, lat] = scene.ground.invert(spotOf(scene, 0));
    log.add({
      key: round.key, good, answer: facts.map((fact) => fact.right).join(" "), subject: `${TITLES[round.page.id].name[locale]}: ${facts.map((fact) => fact.what).join(", ")}`,
      picked: good || !picked ? undefined : nameThing(picked, round.page.id, locale), at: [lat, lng], cca3: subjectOf(round.pranks[0]),
      points: practice ? 0 : pointsFor(after.caught.map(({ wrong }) => wrong), pranks, log.streak, difficulty),
    });
  };
  const pick = (thing: Thing | null, point: Point = [0, 0]) => {
    if (!size || book === "shut" || book === "closed") return;
    const before = latest.current;
    if (thing && thing.prank >= 0) { note(before, act({ type: "hit", prank: thing.prank }), thing); return; }
    // Open water counts once for every sixth of the page in each direction.
    const id = thing?.id ?? `water:${Math.floor((point[0] * 6) / size.width)}:${Math.floor((point[1] * 6) / size.height)}`, after = act({ type: "miss", id, tries, pranks });
    if (after.wrong > before.wrong && !after.given) haptic.tap();
    note(before, after, thing);
  };
  const give = () => { const before = latest.current; note(before, act({ type: "give", pranks }), null); };
  const next = () => {
    if (last) { if (practice) log.finish(); else { setBook("closed"); atlasSound.close(); } return; }
    if (scene && !reduced) { setLeaving({ index, scene, state }); atlasSound.turn(); }
    byKey.current = document.activeElement?.matches(":focus-visible") ?? false;
    setIndex(index + 1);
    act({ type: "turn" });
  };

  const paper = size && paperOf(size), closed = book === "closed", good = state.caught.length >= pranks, mark = log.marks[index], left = Math.max(0, tries - state.wrong), tapped = state.last;
  const hint = !given && busy === null && difficulty === "easy" && state.wrong > 0 && (practice ? state.wrong % 2 === 0 : left === 1) ? x.hint[round.pranks[0].kind] : null;
  const caught = log.marks.flatMap((one, i) => (one.good ? [i] : []));
  const pages: Laid[] = !scene || closed ? [] : leaving && leaving.index !== index ? [{ index, scene, state }, leaving] : [{ index, scene, state }];

  return (
    <>
      <GameTopBar title={t("games.fools-atlas.name")} onExit={handlers.onExit} leave={log.leave}>
        <RoundPill current={index + 1} total={rounds.length} />
        <StreakPill value={log.streak} />
        {!practice && <ScorePill value={log.score} />}
      </GameTopBar>
      <ProgressBar value={log.marks.length / rounds.length} />
      <div className={`${css.stage} ${css.atlas}`}>
        <div className={css.ask}>
          <h1 className="min-w-0 text-balance font-display text-[19px] font-bold leading-tight lg:text-[30px]">{closed ? x.end(caught.length, rounds.length) : pranks === 1 ? x.ask : state.solved.length === 1 && !over ? x.askLast : x.askTwo}</h1>
          {!practice && !closed && <Tries left={left} total={tries} label={x.tries(left)} />}
        </div>
        <div ref={desk} className={css.desk}>
          {size && paper && (
            <div className={css.book} style={{ width: size.width + 2 * paper.rim, height: size.height + paper.head + paper.rim }}>
              <Pile left={rounds.length - index - 1} />
              {pages.map((page) => <LaidPage key={page.index} page={page} locale={locale} sheetRef={page.index === index ? sheet : undefined} disabled={page.index !== index || over || busy !== null || book === "shut"} turning={page.index !== index} onTap={(point) => pick(thingAt(things, point), point)} onPick={pick} />)}
              {(book === "shut" || book === "opening") && <Cover texts={x} className={book === "opening" ? css.opening : undefined} />}
              {closed && <Cover texts={x} catches={caught} className={css.closing} />}
            </div>
          )}
          {!world && <p role="status" className="sr-only">{t("common.loading")}</p>}
        </div>
        <div className={css.side}>
          {closed ? <>
            <p className="text-[15px] leading-relaxed text-muted-foreground">{x.custom}</p>
            <Button autoFocus size="lg" className="mt-1 w-full" onClick={log.finish}>{x.result}</Button>
          </> : <>
            <p aria-live="polite" className={css.note} data-off={over || undefined}>
              {tapped ? <span key={`${tapped.id}${tapped.again}`} className="prompt-in">{tapped.again ? x.known : tell(things.find((thing) => thing.id === tapped.id) ?? null, round.page.id, locale)}</span> : index === 0 && busy === null && <span className="text-muted-foreground">{x.look}</span>}
              {hint && <span className="prompt-in block text-muted-foreground">{hint}</span>}
            </p>
            <Catch marks={log.marks.map((one) => one.good)} total={rounds.length} texts={x} />
            {practice && state.wrong > 0 && !given && busy === null && !over && <Button variant="outline" onClick={give}><Eye className="h-4.5 w-4.5" aria-hidden />{x.solve}</Button>}
            {over && mark && facts[0] && (
              <div className={css.dock}>
                <AnswerDock key={index} good={good} title={good ? x.caught : state.caught.length ? x.half : x.fooled} answer={`${facts[0].what}: ${facts[0].right}`} points={practice ? undefined : mark.points} streak={log.streak} last={last} onNext={next} nextLabel={last ? (practice ? x.result : x.close) : x.turn}>
                  {facts[1] && <p className="text-[15px] font-bold leading-snug text-foreground">{facts[1].what}: {facts[1].right}</p>}
                </AnswerDock>
              </div>
            )}
          </>}
        </div>
      </div>
    </>
  );
}

/** The edges of the pages that are still to come. */
function Pile({ left }: { left: number }) {
  return <div aria-hidden className={css.pile}>{[3, 2, 1].filter((n) => left >= [0, 1, 4, 7][n]).map((n) => <i key={n} style={{ "--n": n } as React.CSSProperties} />)}</div>;
}

/** What is left of the tries, one dot each. */
function Tries({ left, total, label }: { left: number; total: number; label: string }) {
  return <span role="img" aria-label={label} className="flex shrink-0 items-center gap-1.5">{Array.from({ length: total }, (_, i) => <span key={i} className={i < left ? "h-3 w-3 rounded-full bg-primary" : "h-3 w-3 rounded-full border-2 border-muted-foreground/45"} />)}</span>;
}
