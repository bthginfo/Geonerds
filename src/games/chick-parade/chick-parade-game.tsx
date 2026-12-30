"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Pause, Play, X } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { AnswerDock } from "@/components/game/answer-dock";
import { useGameInfo } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ScorePill } from "@/components/game/hud";
import { GlobeHost } from "@/components/globe/globe-host";
import { toLatLng } from "@/components/globe/math";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { newRunSeed } from "@/lib/random";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { ICING } from "./planet";
import { drawMap, ParadeScene, type ParadeHud } from "./scene";
import { autoplay, ParadeSim, type SimEvent } from "./sim";
import { paradeSound } from "./sounds";
import { EASTER_ISLAND } from "./world";

const GLASS = "rounded-3xl border border-white/15 bg-[#2a1846]/80 text-white shadow-2xl backdrop-blur-md";
/** Finger movement in pixels before a touch becomes a direction, and the size of the ring. */
const DEAD = 12, RING = 46;
/** On a phone held sideways the question sits in the corner, away from the bunny. */
const LOW_LEFT = "[@media(max-height:499px)]:mx-0 [@media(max-height:499px)]:max-w-[19rem]";

interface Toast { id: number; tone: "good" | "bad" | "info"; title: string; code?: string; points?: number }
interface Mark { code: string; good: boolean }

const flagOf = (code: string) => (code === EASTER_ISLAND ? "cl" : getCountryByCca3(code)?.flag ?? "");

export function ChickParadeGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reduced = useReducedMotion() ?? false;
  const only = useGameInfo()?.only;
  const { difficulty, practice, recent } = handlers;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [sim, setSim] = useState<ParadeSim | null>(null);
  const [phase, setPhase] = useState<"intro" | "play" | "finale" | "over">("intro");
  const [paused, setPaused] = useState(false);
  const [score, setScore] = useState(0);
  const [step, setStep] = useState(0);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [chicks, setChicks] = useState(0);
  const [place, setPlace] = useState<string | null | undefined>(undefined);
  const [toast, setToast] = useState<Toast | null>(null);
  const [hint, setHint] = useState(true);
  const [coarse, setCoarse] = useState(false);
  const [ring, setRing] = useState<{ x: number; y: number } | null>(null);
  const scene = useRef<ParadeScene | null>(null);
  const hud = useRef<ParadeHud>({ time: null, crack: null, fox: null, here: null, there: null });
  const knob = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const finished = useRef(false);
  const toastId = useRef(0);
  const keys = useRef({ left: false, right: false, up: false, down: false });
  const touch = useRef({ id: null as number | null, mouse: false, x: 0, y: 0, since: 0, dragged: false });

  const name = useCallback((code: string) => { if (code === EASTER_ISLAND) return t("chickparade.island"); const country = getCountryByCca3(code); return country ? countryName(country, locale) : ""; }, [locale, t]);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setCoarse(window.matchMedia("(pointer: coarse)").matches);
    return () => { document.body.style.overflow = overflow; };
  }, []);

  const say = useCallback((next: Omit<Toast, "id">) => setToast({ ...next, id: ++toastId.current }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast((current) => (current?.id === toast.id ? null : current)), toast.tone === "good" ? 1500 : 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const onEvent = useCallback((event: SimEvent) => {
    const run = scene.current?.sim;
    if (!run) return;
    setScore(run.score);
    setChicks(run.chicks.length);
    if (event.type === "quest") { setStep(run.quests.length); if (event.quest.clue === "golden" && run.quests.length > 1) say({ tone: "info", title: t("chickparade.toIsland") }); }
    else if (event.type === "hatch") {
      const { quest } = event, good = quest.done!.good;
      setMarks((all) => [...all, { code: quest.code, good }]);
      setHint(false);
      say({ tone: good ? "good" : "info", title: t(good ? "chickparade.found" : "chickparade.second"), code: quest.code, points: practice ? undefined : quest.done!.points });
      paradeSound.hatch(event.chick.id);
      if (good) { sound.correct(); haptic.success(); } else haptic.tap();
    } else if (event.type === "wrong") { say({ tone: "bad", title: t("chickparade.wrong", { country: name(event.egg.code) }) }); paradeSound.bonk(); sound.wrong(); haptic.error(); }
    else if (event.type === "late") { say({ tone: "bad", title: t("chickparade.late") }); sound.wrong(); haptic.error(); }
    else if (event.type === "carrot") { paradeSound.crunch(); haptic.tap(); }
    else if (event.type === "splash") paradeSound.splash();
    else if (event.type === "fox") { say({ tone: "info", title: t("chickparade.fox") }); paradeSound.fox(); }
    else if (event.type === "snatched") { say({ tone: "bad", title: t("chickparade.snatched", { country: name(event.code) }) }); paradeSound.snatch(); haptic.error(); }
    else if (event.type === "rescued") { say({ tone: "good", title: t("chickparade.rescued") }); sound.correct(); haptic.success(); }
    else if (event.type === "lost") say({ tone: "bad", title: t("chickparade.lost", { country: name(event.code) }) });
    else if (event.type === "scared") { say({ tone: "good", title: t("chickparade.scared") }); paradeSound.fox(); haptic.tap(); }
    else if (event.type === "finale") { setPhase("finale"); paradeSound.choir(run.chicks.length); }
    else if (event.type === "over") { setPhase("over"); setToast(null); sound.finish(); }
  }, [say, t, name, practice]);

  const create = useCallback((container: HTMLDivElement, events: { onContextLost: () => void; onContextRestored: () => void }) => {
    const next = new ParadeScene({
      container, hud: hud.current, reducedMotion: reduced, name, flag: (code) => `/flags-true/${flagOf(code)}.svg`,
      start: (world) => { const run = new ParadeSim(world, difficulty, seed, { practice, only, recent }); setSim(run); setStep(run.quests.length); setMarks([]); return run; },
      onEvent, onPlace: setPlace, onGo: () => setPhase((now) => (now === "intro" ? "play" : now)), ...events,
    });
    scene.current = next;
    if (process.env.NODE_ENV !== "production") (window as unknown as { __parade?: unknown }).__parade = { scene: next, autoplay };
    return next;
  }, [reduced, name, difficulty, seed, practice, only, recent, onEvent]);

  // ── Controls ──
  const steer = useCallback(() => {
    const target = scene.current, k = keys.current;
    if (!target) return;
    const x = +k.right - +k.left, y = +k.up - +k.down;
    if (x || y) { target.input.way = [x, y]; target.input.goal = null; target.pointer = null; } else if (touch.current.id === null) target.input.way = null;
  }, []);
  const release = useCallback(() => {
    keys.current = { left: false, right: false, up: false, down: false };
    touch.current.id = null;
    setRing(null);
    const target = scene.current;
    if (target) { target.input.way = null; target.pointer = null; }
  }, []);

  const canPause = phase === "play";
  useEffect(() => { if (scene.current) scene.current.paused = paused; if (paused) release(); }, [paused, release]);
  useEffect(() => {
    const hide = () => { if (document.hidden && canPause) setPaused(true); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", release);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("blur", release); };
  }, [canPause, release]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const down = event.type === "keydown", key = event.key.toLowerCase(), k = keys.current;
      if (event.metaKey || event.ctrlKey || event.altKey || phase === "over") return;
      if (down && document.querySelector('[role="dialog"]')) return;
      if (key === "arrowleft" || key === "a") k.left = down;
      else if (key === "arrowright" || key === "d") k.right = down;
      else if (key === "arrowup" || key === "w") k.up = down;
      else if (key === "arrowdown" || key === "s") k.down = down;
      else { if (down && !event.repeat && canPause && (key === "p" || key === "escape")) setPaused((now) => !now); return; }
      if (key.startsWith("arrow")) event.preventDefault();
      if (!paused) steer();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey); };
  }, [canPause, phase, paused, steer]);

  const press = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = scene.current, p = touch.current;
    if (!target || p.id !== null || event.button > 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    Object.assign(p, { id: event.pointerId, mouse: event.pointerType === "mouse", x: event.clientX, y: event.clientY, since: performance.now(), dragged: false });
    target.input.goal = null;
    if (p.mouse) target.pointer = { x: event.clientX, y: event.clientY };
  };
  const drag = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = scene.current, p = touch.current;
    if (!target || p.id !== event.pointerId) return;
    if (p.mouse) { target.pointer = { x: event.clientX, y: event.clientY }; return; }
    let dx = event.clientX - p.x, dy = event.clientY - p.y;
    const far = Math.hypot(dx, dy);
    if (!p.dragged && far < DEAD) return;
    if (!p.dragged) { p.dragged = true; setRing({ x: p.x, y: p.y }); }
    // The ring comes along, so that turning back works at once.
    if (far > RING * 1.5) { const pull = 1 - (RING * 1.5) / far; p.x += dx * pull; p.y += dy * pull; dx = event.clientX - p.x; dy = event.clientY - p.y; setRing({ x: p.x, y: p.y }); }
    if (knob.current) { const k = Math.min(1, RING / Math.max(1, Math.hypot(dx, dy))); knob.current.style.transform = `translate(${dx * k}px, ${dy * k}px)`; }
    target.input.way = [dx, -dy];
  };
  const lift = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = scene.current, p = touch.current;
    if (!target || p.id !== event.pointerId) return;
    const quick = performance.now() - p.since < 320 && !p.dragged && event.type === "pointerup";
    p.id = null;
    target.pointer = null;
    target.input.way = null;
    setRing(null);
    if (quick) target.input.goal = target.pick(event.clientX, event.clientY);
    steer();
  };

  // The bunny runs in the middle of what the panels leave free.
  useEffect(() => {
    const measure = () => {
      const low = window.innerHeight < 500, panel = card.current;
      scene.current?.setInsets(phase === "play" && panel && !low ? panel.offsetTop + panel.offsetHeight : 56, low ? 0 : phase === "over" ? dock.current?.offsetHeight ?? 0 : phase === "play" ? 76 : 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const element of [card.current, dock.current]) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, [phase]);

  // ── The end ──
  const finish = () => {
    if (finished.current || !sim) return;
    const done = sim.quests.filter((quest) => quest.done);
    if (!done.length) return;
    finished.current = true;
    let streak = 0, bestStreak = 0;
    for (const quest of done) { streak = quest.done!.good ? streak + 1 : 0; bestStreak = Math.max(bestStreak, streak); }
    const good = done.filter((quest) => quest.done!.good), spots = done.map((quest) => { const { lat, lng } = toLatLng(sim.eggs.find((egg) => egg.code === quest.code)!.at); return [lat, lng] as [number, number]; });
    handlers.onFinish({
      score: practice ? 0 : sim.score, correct: good.length, total: done.length, bestStreak, durationMs: Math.max(500, Math.round(sim.elapsed * 1000)),
      marks: done.map((quest) => quest.done!.good), countryHits: good.map((quest) => quest.code).filter((code) => code !== EASTER_ISLAND),
      review: done.map((quest, i) => ({ key: quest.code, good: quest.done!.good, answer: name(quest.code), flag: flagOf(quest.code), picked: quest.wrong[0] ? name(quest.wrong[0]) : undefined, at: spots[i] })),
      wrap: practice ? undefined : { path: spots, share: `GeoNerds ${t("games.chick-parade.name")} 🐣\n${done.map((quest) => (quest.done!.good ? "🐣" : "🥚")).join("")}\n${good.length}/${done.length}\ngeo-nerds.com` },
    });
  };
  useCommitOnLeave(finish, { active: phase === "finale" || phase === "over", hiddenMs: 20_000 });

  const quest = step && sim ? sim.quests[step - 1] : null, total = sim?.total ?? 12, running = phase === "intro" || phase === "play";
  const country = quest ? getCountryByCca3(quest.code) : undefined;
  const clue = !quest ? "" : quest.clue === "capital" && country ? capitalLabel(country, locale) : name(quest.code);
  const label = !quest ? "" : quest.clue === "golden" ? t("chickparade.golden") : quest.clue === "capital" ? t("chickparade.capital") : quest.clue === "flag" ? t("chickparade.flag") : t("chickparade.egg", { n: step, total });
  const arrived = sim?.chicks.length ?? 0, right = marks.filter((mark) => mark.good).length;

  return (
    <div className="dark fixed inset-0 z-[45] flex select-none flex-col bg-[#2a2566] text-foreground">
      <GlobeHost className="absolute inset-0" create={create} onExit={() => handlers.onExit()} label={t("chickparade.view")} background="#2a2566" />
      {running && <div aria-hidden className="absolute inset-0 touch-none" onPointerDown={press} onPointerMove={drag} onPointerUp={lift} onPointerCancel={lift} onContextMenu={(event) => event.preventDefault()} />}
      {ring && <span aria-hidden className="pointer-events-none fixed z-[6] -ml-12 -mt-12 grid h-24 w-24 place-items-center rounded-full border-2 border-white/60 bg-white/10" style={{ left: ring.x, top: ring.y }}><span ref={knob} className="h-11 w-11 rounded-full bg-white/80 shadow-lg" /></span>}

      <div className="relative z-30 pt-[env(safe-area-inset-top,0px)]">
        <GameTopBar title={t("games.chick-parade.name")} onExit={phase === "over" ? finish : handlers.onExit} leave={running ? { done: marks.length, total, practice, challenge: handlers.challenge, onFinish: finish } : undefined}>
          {chicks > 0 && (
            <motion.span key={chicks} initial={reduced ? false : { scale: 1.35 }} animate={{ scale: 1 }} aria-label={chicks === 1 ? t("chickparade.chick") : t("chickparade.chicks", { n: chicks })} className="order-2 flex min-h-7 items-center gap-1 rounded-full bg-amber-300 px-2.5 text-[13px] font-bold tabular-nums text-amber-950 sm:min-h-8 sm:text-sm">
              <ChickIcon className="h-4.5 w-4.5" />{chicks}
            </motion.span>
          )}
          {!practice && <ScorePill value={score} />}
          {running && <button type="button" aria-label={t(paused ? "chickparade.resume" : "chickparade.pause")} disabled={!canPause} onClick={() => setPaused((now) => !now)} className="order-6 grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary">{paused ? <Play className="h-5 w-5" aria-hidden /> : <Pause className="h-5 w-5" aria-hidden />}</button>}
        </GameTopBar>
      </div>

      {phase === "play" && quest && (
        <>
          <span ref={(el) => { hud.current.fox = el; }} aria-hidden className="pointer-events-none absolute left-0 top-0 z-[6] opacity-0 transition-opacity duration-200">
            <span className="absolute -left-7 -top-7 h-14 w-14 rotate-[var(--turn)]"><span className="absolute -right-1.5 top-1/2 -mt-2.5 border-y-[10px] border-l-[12px] border-y-transparent border-l-white" /></span>
            <FoxIcon className="absolute -left-[23px] -top-[23px] h-[46px] w-[46px] rounded-full border-[3px] border-white bg-[#5b2350] p-1 shadow-xl" />
          </span>
          <div ref={card} className={cn("pointer-events-none relative z-10 mx-auto w-full max-w-md px-3 pt-2", LOW_LEFT)}>
            <div className={cn(GLASS, "relative overflow-hidden pb-3 pl-2.5 pr-4 pt-2")} aria-live="polite">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={step} initial={reduced ? false : { opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0, y: -26 }} transition={{ duration: 0.26 }} className="flex min-h-[54px] items-center gap-2.5">
                  <EggClock golden={quest.clue === "golden"} crack={(el) => { hud.current.crack = el; }} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium leading-tight text-violet-100">{label}</p>
                    {quest.clue === "flag"
                      ? <FlagImage code={flagOf(quest.code)} alt="" className="mt-1 h-10 w-auto max-w-[84px] rounded-md" />
                      : <p className={cn("break-words font-display font-bold leading-[1.05]", clue.length > 20 ? "text-xl" : "text-[27px] [@media(max-height:499px)]:text-[22px]")}>{clue}</p>}
                  </div>
                </motion.div>
              </AnimatePresence>
              {!practice && <span className="absolute inset-x-0 bottom-0 h-1.5 bg-white/15" role="img" aria-label={t("chickparade.time")}><span ref={(el) => { hud.current.time = el; }} className="block h-full origin-left bg-amber-300 data-[low]:bg-rose-400" /></span>}
            </div>
            <ol className="mx-auto mt-1.5 [@media(max-height:499px)]:hidden flex w-fit items-center gap-0.5 rounded-full border border-white/15 bg-[#2a1846]/75 px-2 py-1 backdrop-blur-md sm:gap-1" aria-hidden>
              {Array.from({ length: total }, (_, i) => {
                const mark = marks[i];
                return (
                  <li key={i} className="grid h-6 w-6 place-items-center">
                    {mark ? (
                      <span className="tile-pop relative">
                        <FlagImage code={flagOf(mark.code)} className="w-[22px] rounded-[3px] shadow" />
                        <span className={cn("absolute -bottom-1.5 -right-1 grid h-3 w-3 place-items-center rounded-full text-white", mark.good ? "bg-emerald-600" : "bg-rose-600")}>{mark.good ? <Check className="h-2.5 w-2.5" strokeWidth={4} /> : <X className="h-2.5 w-2.5" strokeWidth={4} />}</span>
                      </span>
                    ) : <span className={cn("h-[19px] w-[15px] rounded-[50%_50%_50%_50%/60%_60%_40%_40%] border border-black/20 shadow", i === marks.length ? "bg-white ring-2 ring-amber-300" : i === total - 1 && sim?.quests.length !== undefined && total > 1 ? "bg-amber-300" : "bg-white/45")} />}
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="pointer-events-none absolute inset-x-0 top-[25%] z-10 flex justify-center px-4 [@media(max-height:499px)]:top-[17%]" aria-live="polite">
            <AnimatePresence>
              {toast && (
                <motion.div key={toast.id} initial={reduced ? false : { opacity: 0, scale: 0.7, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -24 }} transition={{ type: "spring", stiffness: 420, damping: 24 }} className={cn("absolute flex max-w-[min(92vw,24rem)] items-center gap-3 rounded-2xl px-4 py-2.5 font-bold shadow-2xl", toast.tone === "good" ? "bg-emerald-400 text-slate-950" : toast.tone === "bad" ? "bg-rose-700 text-white" : "bg-[#2a1846] text-white")}>
                  {toast.code && <FlagImage code={flagOf(toast.code)} alt="" className="w-11 shrink-0 rounded" />}
                  {toast.code ? <span className="min-w-0"><span className="block text-[13px]">{toast.title}</span><span className="block font-display text-xl leading-tight">{name(toast.code)}</span></span> : <span className="text-balance text-center text-[15px] leading-snug">{toast.title}</span>}
                  {toast.points !== undefined && toast.points > 0 && <span className="shrink-0 font-display text-3xl tabular-nums">+{toast.points}</span>}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end gap-3 px-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-5 sm:pb-5">
            {sim && <MiniMap sim={sim} hud={hud} label={t("chickparade.map")} />}
            <div className="flex min-w-0 flex-1 flex-col items-start gap-2 pb-0.5">
              {hint && !toast && <p className="max-w-[17rem] rounded-2xl bg-[#2a1846]/85 px-3 py-2 text-[13px] font-semibold leading-snug text-white">{t(coarse ? "chickparade.touch" : "chickparade.keys")}</p>}
              {difficulty !== "hard" && place !== undefined && place !== "" && (
                <div className="flex max-w-full items-center gap-2 rounded-2xl bg-[#2a1846]/85 px-3 py-1.5 text-white">
                  {place ? <><FlagImage code={flagOf(place)} alt="" className="w-7 shrink-0 rounded-[4px]" /><span className="min-w-0"><span className="block text-xs leading-tight text-violet-100">{t("chickparade.here")}</span><span className="block truncate text-[15px] font-bold leading-tight">{name(place)}</span></span></> : <span className="py-1 text-[15px] font-bold leading-tight">{t("chickparade.sea")}</span>}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {running && paused && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-[#160c2e]/60 p-4">
          <div className={cn(GLASS, "w-full max-w-xs p-5 text-center")}>
            <h2 className="font-display text-2xl font-bold">{t("chickparade.paused")}</h2>
            <Button autoFocus size="lg" className="mt-4 w-full" onClick={() => setPaused(false)}><Play className="h-5 w-5" aria-hidden />{t("chickparade.resume")}</Button>
          </div>
        </div>
      )}

      {phase === "over" && (
        <div ref={dock} className={cn("absolute inset-x-0 bottom-0 z-10 mx-auto w-full max-w-md lg:pb-4", LOW_LEFT)}>
          <p className="mx-auto mb-2 w-fit rounded-full bg-[#2a1846]/75 px-2.5 py-0.5 text-[11px] text-white [@media(max-height:499px)]:hidden">{t("chickparade.credit")}</p>
          <AnswerDock className="mx-0" good={right > 0} last onNext={finish}
            title={marks.at(-1)?.code !== EASTER_ISLAND ? t("chickparade.endPractice") : arrived === 0 ? t("chickparade.endNone") : arrived === 1 ? t("chickparade.endOne") : t("chickparade.end", { n: arrived })}
            answer={marks.length > 1 ? t("chickparade.first", { n: right, total: marks.length }) : t(right ? "chickparade.firstOne" : "chickparade.firstNot")}>
            {marks.at(-1)?.code === EASTER_ISLAND && <p>{t("chickparade.fact")}</p>}
          </AnswerDock>
        </div>
      )}
    </div>
  );
}

function ChickIcon({ className }: { className?: string }) {
  return <svg viewBox="0 0 20 20" className={className} aria-hidden><circle cx="9" cy="10.6" r="7.4" fill="currentColor" /><circle cx="9" cy="10.6" r="6.1" fill="#ffe14d" /><circle cx="11.2" cy="8.8" r="1.25" fill="currentColor" /><path d="M14.4 9.6 19 11l-4.4 1.7Z" fill="#ff7a1a" stroke="currentColor" strokeWidth=".9" strokeLinejoin="round" /><path d="M4.6 11.6c.6 2.6 3.6 3 4.8 1" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /></svg>;
}

function FoxIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M4 4.500 11.500 9h9L28 4.500 27.500 15c-.5 6-5.500 11-11.500 13.500C10 26 5 21 4.500 15Z" fill="#ff8a24" />
      <path d="M4.700 16.500C5.600 22 10.400 26.400 16 28.500c5.600-2.100 10.400-6.500 11.300-12-3 .3-7.300 1-8.800 6.500h-5C12 17.500 7.700 16.800 4.700 16.500Z" fill="#fff3df" />
      <path d="m6.300 7.700 3.900 2.500-3 2.600ZM25.700 7.700l-3.900 2.500 3 2.600Z" fill="#5b2350" /><circle cx="11.600" cy="15.200" r="1.700" fill="#2b0f28" /><circle cx="20.400" cy="15.200" r="1.700" fill="#2b0f28" /><ellipse cx="16" cy="25.300" rx="2.300" ry="1.700" fill="#2b0f28" />
    </svg>
  );
}

/** The egg cracks from left to right while the time runs. */
function EggClock({ golden, crack }: { golden: boolean; crack: (element: SVGPathElement | null) => void }) {
  return (
    <svg viewBox="0 0 48 56" className="h-[54px] w-[46px] shrink-0" aria-hidden>
      <defs><clipPath id="parade-egg"><path d="M24 3C34 3 44 20 44 33.500 44 45.500 35 53 24 53S4 45.500 4 33.500C4 20 14 3 24 3Z" /></clipPath></defs>
      <g clipPath="url(#parade-egg)">
        <rect width="48" height="56" fill={golden ? "#ffc531" : "#ff6f9c"} />
        <path d="M0 22h48v9H0z" fill={golden ? "#ffe48a" : "#fff"} /><path d="M0 40h48v4H0z" fill={golden ? "#ffe48a" : "#ffd23f"} />
        {[4, 14, 24, 34, 44].map((x) => <circle key={x} cx={x} cy="26.500" r="2.700" fill={golden ? "#f09a1a" : "#7b3ff2"} />)}
        <ellipse cx="16" cy="15" rx="5" ry="7.500" fill="#fff" opacity=".45" transform="rotate(24 16 15)" />
      </g>
      <path d="M24 3C34 3 44 20 44 33.500 44 45.500 35 53 24 53S4 45.500 4 33.500C4 20 14 3 24 3Z" fill="none" stroke="#3b1038" strokeWidth="2.500" />
      <path ref={crack} d="M4 35l6-4 5 7 6-8 5 8 6-7 5 6 7-5" pathLength="1" fill="none" stroke="#3b1038" strokeWidth="3.200" strokeLinejoin="round" strokeDasharray="1" strokeDashoffset="1" />
    </svg>
  );
}

function MiniMap({ sim, hud, label }: { sim: ParadeSim; hud: React.RefObject<ParadeHud>; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (canvas.current) drawMap(canvas.current, sim.world, ICING); }, [sim]);
  return (
    <div role="img" aria-label={label} className="relative aspect-[360/138] w-[142px] shrink-0 overflow-hidden rounded-xl border border-white/30 bg-[#0d6d86] shadow-xl [container-type:size] sm:w-[232px] [@media(max-height:499px)]:w-[142px]">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <span ref={(el) => { hud.current.there = el; }} className="absolute left-0 top-0 opacity-0"><span className="absolute -left-[5px] -top-[7px] h-[14px] w-[11px] rounded-[50%_50%_50%_50%/60%_60%_40%_40%] border-2 border-[#3b1038] bg-amber-300" /></span>
      <span ref={(el) => { hud.current.here = el; }} className="absolute left-0 top-0"><span className="absolute -left-[7px] -top-[7px] h-3.5 w-3.5 rounded-full border-2 border-white bg-[#7b3ff2] shadow-[0_0_0_2px_#3b1038]" /></span>
    </div>
  );
}
