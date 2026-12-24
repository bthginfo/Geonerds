"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Loader2, LocateFixed, Map as MapIcon } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { AnswerDock } from "@/components/game/answer-dock";
import { usePracticeRounds } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { DailyGate } from "@/games/daily-gate";
import { dailyPuzzleNumber, isDailyVariant, puzzleSeed, writeDailyRecord } from "@/games/puzzle-kit";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sound";
import type { Locale } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";
import { buildRound, holePoints, isGood, loadCourse, shareText, verdict, type HoleResult, type Tee } from "./courses";
import type { CityRow } from "./physics";
import { HolePlay, compass, roughKm, type Compass, type Knowledge } from "./play";
import { golfSound } from "./sounds";
import { flagArt } from "./sprites";
import { GolfStage, loadFlag, type StageEvent } from "./stage";

const GAME_ID = "country-golf";
const TAUGHT = "geonerds-golf-taught";

const cityName = (city: CityRow, locale: Locale) => (locale === "de" && city[1]) || city[0];
/** A finished hole with what is only worth telling. */
interface Card extends HoleResult { from: string; to: string; longest: number }

function relative(results: readonly HoleResult[]) { return results.reduce((sum, result) => sum + result.strokes - result.par, 0); }

/** One ball per stroke; hollow ones are left until par. */
function Strokes({ n, par }: { n: number; par: number }) {
  return (
    <span className="flex max-w-[5.6rem] flex-wrap justify-end gap-1" aria-hidden>
      {Array.from({ length: Math.max(n, par) }, (_, i) => (
        <span key={i} className={cn("h-2.5 w-2.5 rounded-full border-2", i >= n ? "border-muted-foreground/45" : i < par ? "border-primary bg-primary" : "border-danger bg-danger")} />
      ))}
    </span>
  );
}

export function CountryGolfGame(handlers: PlayHandlers) {
  return <DailyGate gameId={GAME_ID} handlers={handlers}>{(active) => <GolfRun {...active} />}</DailyGate>;
}

function GolfRun({ difficulty, variant, practice, seed: givenSeed, recent, challenge, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const still = Boolean(useReducedMotion());
  const level: Knowledge = practice ? "easy" : difficulty;
  const daily = isDailyVariant(variant) && !challenge;
  const [startedAt] = useState(() => Date.now());
  const [seed] = useState(() => puzzleSeed(GAME_ID, { variant, difficulty, seed: givenSeed, challenge }));
  const all = useMemo(() => buildRound(difficulty, seed, daily || challenge ? undefined : recent), [difficulty, seed, daily, challenge, recent]);
  const tees = usePracticeRounds(all, (tee) => tee.id);

  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"load" | "failed" | "tour" | "play" | "over">("load");
  const [attempt, setAttempt] = useState(0);
  const [cards, setCards] = useState<Card[]>([]);
  const [play, setPlay] = useState<HolePlay | null>(null);
  const [hud, setHud] = useState({ strokes: 0, wide: false, zoomable: false, pulling: false });
  const [note, setNote] = useState<{ id: number; text: string } | null>(null);
  const [keys, setKeys] = useState<{ power: number; to: Compass } | null>(null);
  const [mouse, setMouse] = useState(false);

  const canvas = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<GolfStage | null>(null);
  const finished = useRef(false);

  const tee: Tee | undefined = tees[index];
  const country = tee && getCountryByCca3(tee.cca3);
  const named = country ? countryName(country, locale) : "";
  const from = play ? cityName(play.course.cities[play.hole.from], locale) : "", to = play ? cityName(play.course.cities[play.hole.to], locale) : "";
  const n = useCallback((value: number) => formatNumber(value, locale), [locale]);
  const dir = (way: Compass) => t(`countrygolf.dir.${way}`);
  const totalText = (over: number) => (over < 0 ? t("countrygolf.under", { n: -over }) : over > 0 ? t("countrygolf.over", { n: over }) : t("countrygolf.even"));
  const strokesText = (count: number) => t(count === 1 ? "countrygolf.strokes.one" : "countrygolf.strokes.other", { n: count });
  const resultText = ({ strokes, par }: Pick<HoleResult, "strokes" | "par">) => t("countrygolf.result", { strokes: strokesText(strokes), par });
  const card = phase === "over" ? cards[index] : undefined;
  const score = cards.reduce((sum, result) => sum + result.points, 0);
  let streak = 0;
  for (const result of cards) streak = isGood(result) ? streak + 1 : 0;

  // ── What happens on the course ──────────────────────────────────────

  const say = (text: string) => setNote({ id: Date.now(), text });
  const lastKnock = useRef(0);
  const onEvent = (event: StageEvent) => {
    const now = stage?.play;
    if (!stage || !now) return;
    const km = now.course.km, left = () => n(roughKm(now.left * km));
    if (event === "begin") setPhase("play");
    if (event === "aim") setKeys(stage.aimWords);
    if (event === "strike") {
      setNote(null); setKeys(null);
      golfSound.putt(Math.min(1, Math.hypot(now.ball.vx, now.ball.vy) / 150));
      haptic.tap();
      try { localStorage.setItem(TAUGHT, "1"); } catch { /* Then the hint simply comes again. */ }
    }
    if (event === "bounce" && performance.now() - lastKnock.current > 70) { lastKnock.current = performance.now(); golfSound.fence(); }
    if (event === "water") { golfSound.splash(); haptic.error(); say(t("countrygolf.after.water")); }
    if (event === "cup") { golfSound.cup(); haptic.success(); setNote(null); }
    if ((event === "rest" || event === "back") && now.phase === "aim") {
      const seen = now.level === "hard" && now.flag && !flagSeen.current;
      if (event === "rest" || now.level === "hard") say(
        now.level === "hard" && !now.flag ? t("countrygolf.after.hard", { left: left(), to: dir(compass(now.cup.x - now.ball.x, now.cup.y - now.ball.y)) })
          : seen ? t("countrygolf.after.seen", { left: left() })
            : t("countrygolf.after.rolled", { far: n(roughKm(Math.hypot(now.ball.x - now.lie.x, now.ball.y - now.lie.y) * km)), left: left() }),
      );
    }
    flagSeen.current = now.flag;
    setHud({ strokes: now.strokes, wide: stage.wide, zoomable: stage.wide || stage.zoomable, pulling: stage.pulling });
    if (event === "cup" || event === "pickedUp") window.setTimeout(() => settle.current(now), event === "cup" ? (still ? 350 : 1050) : 700);
  };
  const flagSeen = useRef(false);
  const handle = useRef(onEvent);
  /** Writes the hole on the card, once. */
  const settle = useRef<(done: HolePlay) => void>(() => {});
  const words = useRef<{ country: (cca3: string) => string; city: (city: CityRow) => string }>({ country: String, city: (city) => city[0] });
  useEffect(() => {
    handle.current = onEvent;
    words.current = { country: (cca3) => { const c = getCountryByCca3(cca3); return c ? countryName(c, locale) : ""; }, city: (city) => cityName(city, locale) };
    settle.current = (done) => {
      if (done !== stage?.play || !tee || cards.length > index) return;
      const { strokes, par, holed } = done, result = { strokes, par, holed }, good = isGood(result);
      setCards([...cards, { ...result, id: tee.id, cca3: tee.cca3, points: practice ? 0 : holePoints(strokes, par, holed, difficulty), from, to, longest: Math.round(done.longest * done.course.km) }]);
      setNote(null);
      setPhase("over");
      if (good) sound.correct(); else sound.wrong();
    };
  });

  // ── Canvas and loading ──────────────────────────────────────────────

  useEffect(() => {
    if (!canvas.current) return;
    setMouse(window.matchMedia("(pointer: fine)").matches);
    const next = new GolfStage(canvas.current, {
      still, font: getComputedStyle(top.current!).fontFamily,
      countryName: (cca3) => words.current.country(cca3), cityName: (city) => words.current.city(city), on: (event) => handle.current(event),
    });
    next.start();
    setStage(next);
    return () => { next.stop(); setStage(null); };
  }, [still]);

  const nextTee: Tee | undefined = tees[index + 1];
  const [size, setSize] = useState(0);
  useEffect(() => {
    if (!stage) return;
    const measure = () => {
      const bottom = dock.current ? dock.current.offsetHeight + 6 : 66;
      if (stage.measure({ top: (top.current?.getBoundingClientRect().bottom ?? 0) + 6, right: 8, bottom, left: 8 })) setSize((s) => s + 1);
      if (dock.current) stage.frameHole(0.7); else stage.reframe();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas.current!);
    if (top.current) observer.observe(top.current);
    if (dock.current) observer.observe(dock.current);
    return () => observer.disconnect();
  }, [stage, phase === "over"]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!stage || !tee || !country) return;
    let alive = true;
    stage.urgent = true;
    (async () => {
      const [course, flag] = await Promise.all([loadCourse(tee.cca3), loadFlag(country.flag)]);
      if (!alive) return;
      await stage.painter.paint(course, tee.look, true, () => alive);
      if (!alive) return;
      stage.urgent = false;
      stage.painter.keep([tee.cca3, nextTee?.cca3 ?? ""]);
      const hole = new HolePlay(course, course.holes[tee.index], level);
      flagSeen.current = hole.flag;
      let taught = index > 0;
      try { taught ||= Boolean(localStorage.getItem(TAUGHT)); } catch { /* Private mode: show it. */ }
      stage.teach = !taught;
      setPlay(hole);
      setHud({ strokes: 0, wide: false, zoomable: false, pulling: false });
      setKeys(null);
      setPhase("tour");
      stage.show(hole, flag && flagArt(flag));
    })().catch(() => { if (alive) setPhase("failed"); });
    return () => { alive = false; };
  }, [stage, index, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new screen size needs a finer or coarser picture of the course being played; the next course is painted while this one is on.
  const ready = phase === "tour" || phase === "play" || phase === "over";
  useEffect(() => {
    if (!stage || !ready || !play) return;
    let alive = true;
    (async () => {
      await stage.painter.paint(play.course, tee!.look, false, () => alive);
      if (!nextTee || !alive) return;
      const flag = getCountryByCca3(nextTee.cca3)?.flag;
      const [course] = await Promise.all([loadCourse(nextTee.cca3, () => stage.quiet()), flag ? loadFlag(flag) : null]);
      if (alive) await stage.painter.paint(course, nextTee.look, false, () => alive, () => stage.quiet());
    })().catch(() => { /* It is tried again, with a message, when its turn comes. */ });
    return () => { alive = false; };
  }, [stage, ready, play, size]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Keys, scrolling, tests ──────────────────────────────────────────

  useEffect(() => {
    if (!stage) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector('[role="dialog"]')) { stage.releaseKeys(); return; }
      if ((event.key === " " || event.key === "Enter") && (event.target as HTMLElement | null)?.closest?.("button, a")) return;
      if (event.repeat && event.key.startsWith("Arrow")) { event.preventDefault(); return; }
      if (!event.repeat && stage.key(event.key, event.type === "keydown", event.shiftKey)) event.preventDefault();
    };
    const release = () => stage.releaseKeys();
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", release);
    if (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("autotest")) (window as unknown as { __golf?: unknown }).__golf = { stage, tees };
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", release);
    };
  }, [stage, tees]);

  // ── The end ─────────────────────────────────────────────────────────

  const complete = cards.length >= tees.length;
  function finish() {
    if (finished.current || !cards.length) return;
    finished.current = true;
    const good = cards.filter(isGood), strokes = cards.reduce((sum, result) => sum + result.strokes, 0), par = strokes - relative(cards);
    let best = 0, run = 0;
    for (const result of cards) { run = isGood(result) ? run + 1 : 0; best = Math.max(best, run); }
    const title = totalText(relative(cards)), far = cards.reduce((a, b) => (b.longest > a.longest ? b : a));
    const farthest = getCountryByCca3(far.cca3), at = new Date(startedAt);
    const share = shareText(`GeoNerds ${t("games.country-golf.name")}${daily ? ` #${dailyPuzzleNumber(at)}` : ""} (${t(`difficulty.${difficulty}`)})`, cards, `${title}, ${strokesText(strokes)}`);
    if (daily && complete && !practice) writeDailyRecord(GAME_ID, difficulty, { solved: good.length >= 3, score, share, at: Date.now() }, at);
    sound.finish();
    onFinish({
      score, correct: good.length, total: tees.length, bestStreak: best, durationMs: Date.now() - startedAt,
      marks: cards.map(isGood), countryHits: good.map((result) => result.cca3),
      review: cards.map((result) => ({ key: result.id, good: isGood(result), answer: `${result.from}, ${result.to}`, subject: result.holed ? resultText(result) : t("countrygolf.end.pickedUp"), flag: getCountryByCca3(result.cca3)?.flag })),
      wrap: {
        title, share, daily,
        detail: `${resultText({ strokes, par })}.${far.longest > 0 && farthest ? ` ${t("countrygolf.longest", { km: n(far.longest), country: countryName(farthest, locale) })}` : ""}`,
      },
    });
  }
  useCommitOnLeave(finish, { active: complete, hiddenMs: 20_000 });

  function next() {
    if (complete) { finish(); return; }
    setPhase("load");
    setPlay(null);
    setIndex(index + 1);
  }

  const verdictOf = card && verdict(card);
  const hint = !play || phase !== "play" || hud.strokes > 0 ? null
    : stage?.teach ? t(mouse ? "countrygolf.hint.mouse" : "countrygolf.hint.touch")
      : level === "easy" ? null : t(index ? "countrygolf.hint.where" : `countrygolf.hint.${level}`, { to });
  const line = hud.pulling ? null : keys ? { id: 0, text: t("countrygolf.aim", { power: keys.power, to: dir(keys.to) }) } : note ?? (hint ? { id: 1, text: hint } : null);

  return (
    <div className="fixed inset-0 z-[45] flex select-none flex-col overflow-hidden bg-[#2a7d9b] text-foreground">
      <canvas
        ref={canvas} role="img" aria-label={play ? t("countrygolf.view", { country: named, from, to }) : t("games.country-golf.name")}
        className="absolute inset-0 h-full w-full touch-none"
        onPointerDown={(e) => { if (e.button > 0) return; e.currentTarget.setPointerCapture(e.pointerId); stage?.down(e.pointerId, e.clientX, e.clientY); }}
        onPointerMove={(e) => stage?.move(e.pointerId, e.clientX, e.clientY)}
        onPointerUp={(e) => { stage?.move(e.pointerId, e.clientX, e.clientY); stage?.up(e.pointerId); }}
        onPointerCancel={(e) => stage?.drop(e.pointerId)}
        onContextMenu={(e) => e.preventDefault()}
      />

      <div ref={top} className="pointer-events-none relative z-10 font-display">
        <div className="pointer-events-auto pt-[env(safe-area-inset-top,0px)] font-sans">
          <GameTopBar title={t("games.country-golf.name")} onExit={complete ? finish : onExit} leave={complete ? undefined : { done: cards.length, total: tees.length, practice, challenge, onFinish: daily ? undefined : finish }}>
            <RoundPill current={Math.min(index + 1, tees.length)} total={tees.length} />
            <StreakPill value={streak} />
            {!practice && <ScorePill value={score} />}
          </GameTopBar>
          <ProgressBar value={cards.length / tees.length} />
        </div>
        <div className="px-2 pt-2">
          <div className={cn("mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-card/95 py-2 pl-2.5 pr-3.5 shadow-[0_8px_22px_-10px_rgb(6_34_44/.65)] transition-opacity", !play && "opacity-0")}>
            {country && <FlagImage code={country.flag} className="w-10 shrink-0 rounded-[4px]" />}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold leading-tight text-muted-foreground">{t("countrygolf.from", { country: named, from })}</p>
              <p className="truncate text-[21px] font-bold leading-tight">{t("countrygolf.to", { to })}</p>
            </div>
            {play && (
              <div className="flex shrink-0 flex-col items-end gap-1.5" role="group" aria-label={t("countrygolf.count", { n: hud.strokes, par: play.par })}>
                <span className="text-[15px] font-bold leading-none" aria-hidden>{t("countrygolf.par", { n: play.par })}</span>
                <Strokes n={hud.strokes} par={play.par} />
              </div>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {phase === "tour" && play && !still && (
          <motion.div
            key={play.hole.id} aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#0b3a4c] via-[#0b3a4c]/75 to-transparent px-4 pb-[max(2.2rem,env(safe-area-inset-bottom))] pt-28 text-center font-display text-white"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }} transition={{ duration: 0.3, ease: "easeOut" }}
          >
            <motion.div initial={{ y: 22 }} animate={{ y: 0 }} transition={{ duration: 0.45, ease: [0.2, 0.9, 0.3, 1] }}>
              <p className="text-xl font-semibold text-[#bfe6ea]">{t("countrygolf.hole", { n: index + 1 })}</p>
              <p className="text-balance text-[clamp(2.7rem,13vw,5rem)] font-bold leading-[0.95]">{named}</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {phase !== "over" && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end gap-2 px-3 pb-[max(14px,env(safe-area-inset-bottom))]">
          {hud.zoomable && <span className="w-11 shrink-0" aria-hidden />}
          <div className="flex min-w-0 flex-1 justify-center" role="status" aria-live="polite">
            {/* No exit animation: with quick changes, as with keys, the old line would hang on. */}
            {line && <motion.p key={line.id} initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="text-balance rounded-2xl bg-card/95 px-4 py-2 text-center text-[15px] font-semibold leading-snug shadow-[0_8px_22px_-10px_rgb(6_34_44/.65)]">{line.text}</motion.p>}
          </div>
          {hud.zoomable && phase === "play" && (
            <button
              type="button" aria-label={t(hud.wide ? "countrygolf.near" : "countrygolf.wide")} title={t(hud.wide ? "countrygolf.near" : "countrygolf.wide")}
              onClick={(e) => { stage?.toggleWide(); if (e.detail) e.currentTarget.blur(); }}
              className="pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full bg-card/95 text-foreground shadow-[0_8px_22px_-10px_rgb(6_34_44/.65)] hover:bg-card focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >{hud.wide ? <LocateFixed className="h-5 w-5" aria-hidden /> : <MapIcon className="h-5 w-5" aria-hidden />}</button>
          )}
        </div>
      )}

      {card && play && (
        <div ref={dock} className="absolute inset-x-0 bottom-0 z-20 mx-auto w-full max-w-lg px-4">
          <AnswerDock
            good={isGood(card)} title={verdictOf === "over" ? t("countrygolf.end.over", { n: card.strokes - card.par }) : t(`countrygolf.end.${verdictOf}`)}
            answer={t("countrygolf.route", { country: named, from, to })} flag={country?.flag} points={card.points} streak={streak} last={complete} onNext={next} nextLabel={complete ? undefined : t("countrygolf.next")}
          >
            <p>
              {card.holed ? `${resultText(card)}.` : t("countrygolf.gaveUp", { n: card.strokes, par: card.par })}
              {cards.length > 1 && <> {relative(cards) ? t("countrygolf.total", { total: totalText(relative(cards)) }) : t("countrygolf.total.even")}</>}
            </p>
            <p>{t("countrygolf.fact.km", { km: n(play.hole.km) })} {t(play.hole.top >= 250 ? "countrygolf.fact.top" : "countrygolf.fact.flat", { top: n(play.hole.top) })}</p>
          </AnswerDock>
        </div>
      )}

      {(phase === "load" || phase === "failed") && (
        <div className={cn("absolute inset-0 z-20 grid place-items-center p-4", phase === "load" && "pointer-events-none")}>
          <motion.div key={phase} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: phase === "load" ? 0.35 : 0, duration: 0.2 }} className="rounded-3xl bg-card px-6 py-4 text-center shadow-xl" role="status">
            {phase === "failed" ? <><p className="text-[15px] font-semibold">{t("countrygolf.failed")}</p><Button className="mt-3 w-full" onClick={() => { setPhase("load"); setAttempt((a) => a + 1); }}>{t("countrygolf.retry")}</Button></>
              : <p className="flex items-center gap-2.5 text-[15px] font-semibold"><Loader2 className="h-5 w-5 animate-spin text-primary motion-reduce:animate-none" aria-hidden />{t("countrygolf.loading")}</p>}
          </motion.div>
        </div>
      )}
    </div>
  );
}
