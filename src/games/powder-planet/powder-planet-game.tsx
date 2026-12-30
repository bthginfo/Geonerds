"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Download, MapPin, Minus, Plus, Share2, X } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { KeyHint, useNumberKeys } from "@/components/game/answers";
import { usePracticeRounds } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, RoundPill, ScorePill } from "@/components/game/hud";
import { GlobeHost } from "@/components/globe/globe-host";
import { toVec3, type LatLng, type Vec3 } from "@/components/globe/math";
import { Button } from "@/components/ui/button";
import { getCountryByCca3 } from "@/data/countries";
import { useRunLog } from "@/games/season-kit";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { createSeededRandom, newRunSeed } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { judge } from "./aim";
import { PowderBowl } from "./bowl";
import { encore } from "./encore";
import { inTwoLines, nameOf } from "./names";
import { cloudSize } from "./paint";
import { canShare, composePicture, keepPicture } from "./picture";
import { closeness, planRun, startOf } from "./plan";
import { continentsOf } from "./pool";
import { BALL } from "./portrait";
import { colourAt, placeOf } from "./powders";
import { choose, isOver, passTime, RULES, sameView, startRun, throwFrom, viewBonus, type Outcome, type RunState } from "./rules";
import { PowderScene, type Stroke } from "./scene";
import { powderSound } from "./sounds";
import { TEXTS } from "./texts";

type Phase = "play" | "finale";
interface Spot { x: number; y: number }
/** What the caption says about the last throw. */
interface News { tone: "good" | "bad" | "here"; title: string; line: string }
/** A name on the globe. */
interface Label { id: number; tone: News["tone"]; text: string; points: number; at: Vec3 }

/** Seconds the globe takes for its last turn. */
const TURN = 9;
/** Height of the drawn bowl; the rows below it are as high as the longest name of the level needs. */
const ART = "h-[clamp(56px,calc(9.8vh+(100vh-664px)*0.11),112px)] lg:landscape:h-[132px] [@media(max-height:499px)]:h-[62px]";
const ROUND_BUTTON = "pointer-events-auto grid h-12 w-12 place-items-center rounded-full border border-white/20 bg-[#1d0c47]/80 text-white hover:bg-[#3a1d7c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
/** Powder pulled out of a bowl stays this far above the finger, so that the place under it can be seen. */
const LIFT = 62;

const css = (place: number) => `rgb(${colourAt(place).map((v) => Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255)).join(" ")})`;
const flagOf = (code: string) => getCountryByCca3(code)?.flag ?? "";

export function PowderPlanetGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const x = TEXTS[locale];
  const reduced = useReducedMotion() ?? false;
  const { difficulty, practice, recent } = handlers;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [plan] = useState(() => planRun(seed, difficulty, recent));
  const codes = usePracticeRounds(plan.codes, (code) => code);
  const [run, setRun] = useState<RunState>(() => startRun(codes, plan.powders, difficulty, practice, closeness));
  const [phase, setPhase] = useState<Phase>("play");
  const [busy, setBusy] = useState<readonly number[]>([]);
  const [news, setNews] = useState<News | null>(null);
  const [labels, setLabels] = useState<readonly Label[]>([]);
  const [hints, setHints] = useState<Readonly<Record<string, string>>>({});
  const [held, setHeld] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [coarse, setCoarse] = useState(false);
  const [thrown, setThrown] = useState(0);
  const [carried, setCarried] = useState<number | null>(null);
  const [picture, setPicture] = useState<{ way: "none" | "save" | "share"; state: "waiting" | "ready" | "saved" }>({ way: "save", state: "waiting" });
  const log = useRunLog(handlers, codes.length, { name: t("games.powder-planet.name"), icon: "🎨" });
  const { add, begin, finish } = log;
  const { schedule } = useGameTimeouts();

  const scene = useRef<PowderScene | null>(null);
  const strokes = useRef<Stroke[]>([]);
  const bar = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const crosshair = useRef<HTMLDivElement>(null);
  const puff = useRef<HTMLDivElement>(null);
  const bowls = useRef<(HTMLButtonElement | null)[]>([]);
  const pull = useRef<{ id: number; slot: number; x: number; y: number; on: boolean } | null>(null);
  const kept = useRef<Blob | null>(null);
  /** Pixels covered at the top, at the bottom and on the right. */
  const covered = useRef<[number, number, number]>([0, 0, 0]);
  /** What throws and clocks work on between two renders. */
  const live = useRef({ run, phase: "play" as Phase, busy: [] as readonly number[], held: false, clock: 0, news: 0, label: 0, keyboard: false, painted: [] as { at: Vec3; powder: number }[] });

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);
  useEffect(() => {
    const query = window.matchMedia("(pointer: coarse)"), read = () => setCoarse(query.matches);
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);

  // ── Telling what happened ──

  const commit = useCallback((next: RunState) => { live.current.run = next; setRun(next); }, []);
  const tell = useCallback((next: News | null, ms = 0) => {
    const id = ++live.current.news;
    setNews(next);
    if (next) schedule(() => { if (live.current.news === id) setNews(null); }, ms);
  }, [schedule]);
  const mark = useCallback((tone: Label["tone"], text: string, points: number, at: Vec3, ms: number) => {
    const id = ++live.current.label;
    setLabels((all) => [...all.slice(-2), { id, tone, text, points, at }]);
    schedule(() => setLabels((all) => all.filter((label) => label.id !== id)), ms);
  }, [schedule]);
  const showKeyboard = useCallback((on: boolean) => { live.current.keyboard = on; setKeyboard(on); }, []);

  // ── The end ──

  const compose = useCallback(async () => {
    const pictures = scene.current?.pictures(createSeededRandom(`${seed}:picture`)());
    const { done, codes: all } = live.current.run, line = x.pictureLine(done.filter((entry) => entry.good).length, all.length);
    const blob = pictures ? await composePicture({ ...pictures, ball: BALL, title: x.pictureTitle, line, site: "geo-nerds.com" }).catch(() => null) : null;
    kept.current = blob;
    setPicture((now) => (!blob ? { ...now, way: "none" } : now.state === "saved" ? now : { ...now, state: "ready" }));
  }, [seed, x]);

  const celebrate = useCallback(() => {
    const world = scene.current, now = live.current;
    if (now.phase === "finale") return;
    now.phase = "finale";
    setPhase("finale");
    setPicture({ way: canShare(x.file) ? "share" : "save", state: "waiting" });
    setLabels([]);
    tell(null);
    showKeyboard(false);
    if (!world) return;
    const hits = now.run.done.filter((entry) => entry.good).length;
    world.finale(encore(now.painted, hits, seed), TURN, () => { powderSound.burst(); }, () => { void compose(); });
    schedule(() => { void compose(); }, 1800);
  }, [compose, schedule, seed, showKeyboard, tell, x]);

  // ── Throwing ──

  /** Keeps the books after a throw, or after a bowl ran out. */
  const settle = useCallback((outcome: Outcome, hit: string | null, at: Vec3 | null, sight: { km: number; way: number } | null) => {
    const { bowl, done, state } = outcome, name = nameOf(bowl.code, locale), points = practice || !done ? 0 : done.points, world = scene.current;
    commit(state);
    if (outcome.kind === "again") {
      const other = hit ? nameOf(hit, locale) : null, rules = RULES[difficulty];
      const line = sight && rules.way ? (rules.distance ? x.wayFar(sight.way, sight.km) : x.way(sight.way)) : x.lastThrow;
      sound.wrong();
      haptic.error();
      setHints((all) => ({ ...all, [bowl.code]: line }));
      tell({ tone: "bad", title: other ? x.struck(other) : x.sea, line }, 2800);
      if (other && at) mark("bad", other.label, 0, at, 2400);
      return;
    }
    add({ key: bowl.code, good: Boolean(done?.good), answer: name.label, flag: flagOf(bowl.code), picked: done?.picked ? nameOf(done.picked, locale).label : undefined, points: done?.points ?? 0, cca3: bowl.code });
    if (outcome.kind === "hit" && done) {
      if (done.views > 1) powderSound.row(done.views);
      tell({ tone: "good", title: done.views > 1 ? x.row(done.views) : x.hit, line: practice ? "" : done.extra ? x.pointsExtra(points, done.extra) : x.points(points) }, 1600);
      if (at) mark("good", name.label, points, at, 2200);
    } else {
      const middle = world?.middle(bowl.code);
      setLabels((all) => all.filter((label) => label.tone === "good"));
      tell({ tone: "here", title: x.here(name), line: done?.end === "late" ? x.empty : done?.end === "near" ? x.close(points) : x.went(hit ? nameOf(hit, locale) : null) }, 3400);
      if (world && middle) {
        const place = toVec3(middle.lat, middle.lng);
        world.show(bowl.code);
        world.throwPowder({ splash: { at: place, size: cloudSize(world.breadth(bowl.code)) * 0.6, place: placeOf(bowl.powder), seed: (strokes.current.length * 0.618) % 1, strength: 0.4 }, dye: { key: bowl.code, amount: 0.42 } });
        mark("here", name.label, 0, place, 3400);
      }
    }
    if (isOver(state)) schedule(celebrate, outcome.kind === "hit" ? 1700 : 3200);
  }, [add, celebrate, commit, difficulty, locale, mark, practice, schedule, tell, x]);

  const throwAt = useCallback((point: LatLng, from?: Spot) => {
    const world = scene.current, now = live.current;
    if (!world?.atlas || now.phase !== "play") return;
    const { run: before } = now, open = before.bowls.map((bowl, slot) => (bowl && !now.busy.includes(slot) ? bowl.code : null));
    const aim = judge(world.tap(point), open, before.active), bowl = aim && before.bowls[aim.slot];
    if (!aim || !bowl) return;
    const { slot, good, hit } = aim, facing = world.facing, sight = world.sight(bowl.code, point), at = good ? sight.at : toVec3(point.lat, point.lng);
    const views = good && before.view && sameView(before.view.at, facing) ? before.view.hits + 1 : 1;
    const box = bowls.current[slot]?.getBoundingClientRect();
    // Land that was hit before keeps its colour, whatever falls on it.
    const coloured = before.done.some((entry) => entry.good && entry.code === hit);
    now.busy = [...now.busy, slot];
    setBusy(now.busy);
    setThrown((n) => n + 1);
    tell(null);
    haptic.tap();
    if (!reduced) powderSound.fly();
    if (good) now.painted.push({ at, powder: bowl.powder });
    world.throwPowder({
      from: from ?? (box ? { x: box.left + box.width / 2, y: box.top + Math.min(40, box.height * 0.3) } : undefined),
      splash: { at, size: good ? cloudSize(world.breadth(bowl.code), views) : cloudSize(hit ? world.breadth(hit) * 0.6 : 1.5), place: placeOf(bowl.powder), seed: (strokes.current.length * 0.618 + 0.21) % 1, strength: good ? 1 : 0.78 },
      // A miss stains the neighbour, but not half a continent.
      dye: !hit ? undefined : good ? { key: hit, amount: 1 } : coloured ? undefined : { key: hit, amount: 0.5, limit: 0.3 },
      onLand: () => {
        const later = live.current;
        later.busy = later.busy.filter((other) => other !== slot);
        setBusy(later.busy);
        powderSound.burst();
        const outcome = throwFrom(later.run, slot, { hit, good, km: sight.km }, facing, closeness);
        if (outcome) settle(outcome, hit, at, sight);
      },
    });
  }, [reduced, settle, tell]);

  const select = useCallback((slot: number) => {
    const now = live.current;
    if (now.phase !== "play" || !now.run.bowls[slot] || now.busy.includes(slot)) return;
    if (slot !== now.run.active) { powderSound.take(); haptic.tap(); commit(choose(now.run, slot)); }
    tell(null);
  }, [commit, tell]);
  useNumberKeys(select, phase === "play");

  /** Runs with every frame, but touches React only when something can be seen. */
  const tick = useCallback((dt: number) => {
    const world = scene.current, now = live.current;
    if (!world || now.phase !== "play") return;
    const still = Boolean(now.run.view && sameView(now.run.view.at, world.facing));
    if (still !== now.held) { now.held = still; setHeld(still); }
    now.clock += dt;
    if (!now.run.timed || now.clock < 0.2) return;
    const seconds = now.clock, { bowls: before } = now.run;
    now.clock = 0;
    // The powder waits while the help or the question about leaving is open.
    if (document.querySelector('[role="dialog"]')) return;
    const { state, gone } = passTime(now.run, seconds, now.busy, closeness);
    now.run = state;
    if (gone) settle(gone.outcome, null, null, null);
    else if (state.bowls.some((bowl, slot) => Math.ceil(bowl?.left ?? 0) !== Math.ceil(before[slot]?.left ?? 0))) commit(state);
  }, [commit, settle]);

  // ── The globe ──

  /** The scene outlives many renders and always calls the latest version. */
  const latest = useRef({ throwAt, tick, compose });
  useEffect(() => { latest.current = { throwAt, tick, compose }; });

  const create = useCallback((container: HTMLDivElement, events: { onContextLost: () => void; onContextRestored: () => void }) => {
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const world = new PowderScene({
      container, reducedMotion: reduced, start: live.current.run.done.length ? { lat: 15, lng: 10 } : startOf(live.current.run.codes), strokes: strokes.current,
      onTap: (point) => { showKeyboard(false); latest.current.throwAt(point); },
      onInteract: () => {
        // The picture shows the side the player turned to.
        if (live.current.phase !== "finale") return;
        clearTimeout(quiet);
        quiet = setTimeout(() => { if (scene.current === world) void latest.current.compose(); }, 450);
      },
      onFrame: (dt) => latest.current.tick(dt), ...events,
    });
    scene.current = world;
    world.setCrosshair(crosshair.current);
    world.setInsets(...covered.current);
    if (process.env.NODE_ENV !== "production") (window as unknown as { __powder?: unknown }).__powder = { scene: world, live: live.current };
    return world;
  }, [reduced, showKeyboard]);

  useEffect(() => {
    const wide = window.matchMedia("(orientation: landscape)");
    const measure = () => {
      const top = bar.current?.offsetHeight ?? 0, box = panel.current?.getBoundingClientRect();
      if (!box) return;
      covered.current = [top, wide.matches ? 0 : window.innerHeight - box.top, wide.matches ? window.innerWidth - box.left : 0];
      scene.current?.setInsets(...covered.current);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const element of [bar.current, panel.current]) if (element) observer.observe(element);
    window.addEventListener("resize", measure);
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [phase]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const world = scene.current, now = live.current;
      if (!world || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('[role="dialog"]')) return;
      const turn: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
      if (turn[event.key]) { event.preventDefault(); world.orbit.nudge(...turn[event.key]); if (now.phase === "play") showKeyboard(true); return; }
      if (event.key === "+" || event.key === "=") { world.orbit.zoomBy(0.72); return; }
      if (event.key === "-" || event.key === "_") { world.orbit.zoomBy(1.38); return; }
      if ((event.key !== "Enter" && event.key !== " ") || event.repeat || now.phase !== "play") return;
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>("button, a, input");
      // On a bowl the first press takes it in hand, the next one throws.
      if (target && target.dataset.bowl !== String(now.run.active)) return;
      event.preventDefault();
      if (!now.keyboard) { showKeyboard(true); return; }
      world.orbit.halt();
      throwAt(world.facing);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showKeyboard, throwAt]);

  // ── Pulling powder out of a bowl ──

  const above = (event: React.PointerEvent): Spot => ({ x: event.clientX, y: event.clientY - (event.pointerType === "mouse" ? 0 : LIFT) });
  const grab = (slot: number) => (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button > 0 || pull.current || busy.includes(slot) || !run.bowls[slot]) return;
    pull.current = { id: event.pointerId, slot, x: event.clientX, y: event.clientY, on: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const drag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const now = pull.current;
    if (!now || now.id !== event.pointerId) return;
    if (!now.on) {
      if (Math.hypot(event.clientX - now.x, event.clientY - now.y) < 12) return;
      now.on = true;
      select(now.slot);
      setCarried(now.slot);
    }
    const spot = above(event);
    if (puff.current) puff.current.style.transform = `translate(${spot.x}px, ${spot.y}px)`;
  };
  const drop = (event: React.PointerEvent<HTMLButtonElement>) => {
    const now = pull.current;
    if (!now || now.id !== event.pointerId) return;
    pull.current = null;
    if (!now.on) return;
    setCarried(null);
    const spot = above(event), point = event.type === "pointerup" ? scene.current?.orbit.pick(spot.x, spot.y) : null;
    if (point) { showKeyboard(false); throwAt(point, spot); }
  };

  const save = async () => {
    if (!kept.current) return;
    if (await keepPicture(kept.current, x.file) && picture.way === "save") setPicture({ way: "save", state: "saved" });
  };

  // ── What stands in the caption ──

  const total = codes.length, active = run.bowls[run.active], right = run.done.filter((entry) => entry.good).length;
  const title = news?.title ?? (active ? x.ask(nameOf(active.code, locale)) : "");
  const bonus = held && run.view ? viewBonus(run.view.hits) : 0;
  const help = news?.line ?? (active && active.thrown ? hints[active.code] : bonus ? (practice ? x.moreFree : x.more(Math.round(bonus * DIFFICULTY_MULTIPLIER[difficulty]))) : thrown < 2 ? x.help[keyboard ? "keys" : coarse ? "touch" : "mouse"] : "") ?? "";
  const share = right / total, SaveIcon = picture.state === "saved" ? Check : picture.way === "share" ? Share2 : Download;

  return (
    <div className="dark fixed inset-0 z-[45] flex select-none flex-col bg-[#2a1262] text-foreground">
      <GlobeHost className="absolute inset-0" create={create} onReady={begin} onExit={() => handlers.onExit()} label={x.view} background="#2a1262" />

      <div aria-hidden className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
        <div ref={crosshair} className={cn("absolute left-0 top-0", keyboard && phase === "play" ? "opacity-100" : "opacity-0")}><Target /></div>
        {labels.map((label) => (
          <div key={label.id} ref={(element) => { scene.current?.pin(String(label.id), element, label.at); }} className="group absolute left-0 top-0 opacity-0">
            <span className={cn("relative flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white py-1 pl-1.5 pr-3 font-display text-[17px] font-bold leading-none text-[#2a1262] shadow-[0_6px_18px_rgba(18,6,47,.45)] after:absolute after:left-[calc(50%+var(--tip,0px))] after:top-full after:-ml-1.5 after:-mt-px after:border-x-[6px] after:border-t-[7px] after:border-x-transparent after:border-t-white group-data-below:after:bottom-full group-data-below:after:top-auto group-data-below:after:mt-0 group-data-below:after:-mb-px group-data-below:after:rotate-180", !reduced && "tile-pop")}>
              <Mark tone={label.tone} />{label.text}{label.points > 0 && <span className="tabular-nums text-emerald-700">+{label.points}</span>}
            </span>
          </div>
        ))}
      </div>

      <div ref={bar} className="relative z-30 pt-[env(safe-area-inset-top,0px)]">
        <GameTopBar title={t("games.powder-planet.name")} onExit={log.complete ? finish : handlers.onExit} leave={log.complete ? undefined : log.leave}>
          <RoundPill current={Math.min(total, log.marks.length + 1)} total={total} />
          {!practice && <ScorePill value={log.score} />}
        </GameTopBar>
      </div>

      <div className="pointer-events-none relative z-10 grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] landscape:grid-cols-[minmax(0,1fr)_clamp(20rem,calc(22vw+186px),31rem)] landscape:grid-rows-1">
        <div className="relative">
          {phase === "play" && (
            <div className="absolute bottom-3 right-3 grid gap-2">
              <button type="button" aria-label={x.zoomIn} onClick={() => scene.current?.orbit.zoomBy(0.62)} className={ROUND_BUTTON}><Plus className="h-5 w-5" aria-hidden /></button>
              <button type="button" aria-label={x.zoomOut} onClick={() => scene.current?.orbit.zoomBy(1.6)} className={ROUND_BUTTON}><Minus className="h-5 w-5" aria-hidden /></button>
            </div>
          )}
        </div>

        <div ref={panel} className="flex w-full flex-col justify-center pb-[max(6px,env(safe-area-inset-bottom))] landscape:pr-[max(12px,env(safe-area-inset-right))]">
          {phase === "play" ? (
            <div className="mx-auto w-full max-w-xl px-2">
              <div aria-live="polite" className="px-2 text-center">
                <p className={cn("flex h-11 items-end justify-center text-balance font-display font-bold text-white lg:landscape:h-20", title.length > 34 ? "text-[19px] lg:landscape:text-[32px]" : title.length > 25 ? "text-[23px] lg:landscape:text-[36px]" : "text-[29px] lg:landscape:text-[42px]", "leading-[1.04]")}>
                  <span className="flex min-w-0 items-center gap-2">{news && <Mark tone={news.tone} large />}<span className="min-w-0">{title}</span></span>
                </p>
                <p className="h-6 text-[15px] font-medium leading-6 text-violet-100 lg:landscape:mt-1 lg:landscape:h-7 lg:landscape:text-lg">{help}</p>
              </div>
              <div className="mt-1 flex justify-center lg:landscape:mt-8">
                {run.bowls.map((bowl, slot) => {
                  const chosen = slot === run.active, flying = busy.includes(slot), name = bowl ? nameOf(bowl.code, locale).label : "", { text, across } = inTwoLines(name), left = bowl && bowl.left < Infinity ? Math.ceil(bowl.left) : null, home = bowl && RULES[difficulty].continent ? continentsOf(bowl.code).map((each) => x.continents[each]).join(", ") : "";
                  return (
                    <button
                      key={slot} type="button" data-bowl={slot} ref={(element) => { bowls.current[slot] = element; }} aria-pressed={chosen} disabled={!bowl}
                      aria-label={bowl ? [x.bowl(slot + 1, name, 2 - bowl.thrown), home, left === null ? "" : x.secondsLeft(left)].filter(Boolean).join(", ") : x.bowlEmpty(slot + 1)}
                      onClick={() => select(slot)} onPointerDown={grab(slot)} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop}
                      className="group pointer-events-auto relative @container block w-1/3 min-w-0 touch-none rounded-2xl pt-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white disabled:pointer-events-none"
                    >
                      {/* Keeps the row as high as it is, whatever stands in it. */}
                      <span aria-hidden className={cn("block", ART)} />
                      <span aria-hidden className={cn("block", difficulty === "medium" ? "h-[3.5rem]" : "h-[4.5rem]")} />
                      <AnimatePresence initial={false}>
                        {bowl && (
                          <motion.span key={bowl.round} initial={reduced ? false : { opacity: 0, y: 54 }} animate={{ opacity: 1, y: chosen ? -6 : 0 }} exit={reduced ? undefined : { opacity: 0, y: 26, scale: 0.9 }} transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 30 }} className="absolute inset-x-1 top-2 flex flex-col items-center">
                            <PowderBowl powder={bowl.powder} flag={flagOf(bowl.code)} handfuls={2 - bowl.thrown - (flying ? 1 : 0)} className={cn("aspect-[104/100]", ART)} />
                            <span className={cn("mt-1.5 flex min-h-11 w-full flex-col items-center justify-center rounded-xl px-1.5 py-1 text-center leading-[1.05] transition-colors", chosen ? "bg-white text-[#2a1262]" : "text-white group-hover:bg-white/12")}>
                              <span className="max-w-full text-balance font-display font-bold" style={{ fontSize: `clamp(13px, calc((100cqw - 20px) / ${(across * 0.5).toFixed(2)}), 18px)` }}>{text}</span>
                              {home && <span className={cn("mt-0.5 whitespace-nowrap text-[13px] font-medium", chosen ? "text-[#5b3fa0]" : "text-violet-200")}>{home}</span>}
                              {left !== null && <span className={cn("mt-0.5 text-[13px] font-bold tabular-nums", left > 10 ? (chosen ? "text-[#5b3fa0]" : "text-violet-200") : "rounded-full bg-amber-300 px-2 text-amber-950")}>{x.seconds(left)}</span>}
                            </span>
                          </motion.span>
                        )}
                      </AnimatePresence>
                      <span className="absolute left-1.5 top-1.5"><KeyHint index={slot} plain /></span>
                    </button>
                  );
                })}
              </div>
              <p className="text-center text-xs leading-4 text-violet-200/80 lg:landscape:mt-6">{x.credit}</p>
              {/* The next flags load before they move up. */}
              <div hidden>{run.codes.slice(run.next, run.next + 3).map((code) => <FlagImage key={code} code={flagOf(code)} />)}</div>
            </div>
          ) : (
            <motion.div initial={reduced ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.1 }} className="pointer-events-auto mx-auto w-full max-w-md px-4 text-center">
              <h2 id="powder-end" className="text-balance font-display text-[31px] font-bold leading-[1.05] text-white lg:landscape:text-[44px]">{x.end[share >= 0.8 ? 3 : share >= 0.4 ? 2 : right ? 1 : 0]}</h2>
              <p className="mt-2 text-balance text-[15px] leading-snug text-violet-100 lg:landscape:text-lg">{x.encore(right)}</p>
              <p className="mt-1 text-balance text-[13px] leading-snug text-violet-200 lg:landscape:text-[15px]">{x.holi}</p>
              <div className="mt-4 grid auto-cols-fr grid-flow-col gap-2.5">
                {picture.way !== "none" && <Button variant="secondary" size="lg" className="whitespace-nowrap border-0 bg-white/15 px-2 text-[15px] text-white shadow-none hover:bg-white/25" disabled={picture.state === "waiting"} onClick={() => void save()}><SaveIcon className="h-5 w-5" aria-hidden />{picture.state === "saved" ? x.saved : picture.way === "share" ? x.share : x.save}</Button>}
                <Button autoFocus aria-describedby="powder-end" size="lg" className="whitespace-nowrap px-2 text-[15px]" onClick={finish}>{x.result}</Button>
              </div>
              <p className="mt-3 text-xs text-violet-200/80">{x.credit}</p>
            </motion.div>
          )}
        </div>
      </div>

      <div ref={puff} aria-hidden className={cn("pointer-events-none fixed left-0 top-0 z-40", carried === null && "hidden")}>
        <span className="absolute -left-9 -top-9 h-[72px] w-[72px] rounded-full opacity-80 blur-[7px]" style={{ backgroundColor: carried === null ? undefined : css(placeOf(run.bowls[carried]?.powder ?? 0)) }} />
        <span className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2"><Target /></span>
      </div>
    </div>
  );
}

function Mark({ tone, large = false }: { tone: News["tone"]; large?: boolean }) {
  const size = large ? "h-7 w-7" : "h-5 w-5", icon = large ? "h-5 w-5" : "h-3.5 w-3.5";
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full text-white", size, tone === "good" ? "bg-emerald-600" : tone === "bad" ? "bg-rose-600" : "bg-[#5b3fa0]")}>
      {tone === "good" ? <Check className={icon} strokeWidth={3.4} aria-hidden /> : tone === "bad" ? <X className={icon} strokeWidth={3.4} aria-hidden /> : <MapPin className={icon} strokeWidth={2.6} aria-hidden />}
    </span>
  );
}

/** Dark lines with a light edge can be seen on white land as well as on every powder. */
function Target() {
  const lines = "M24 4v11M24 33v11M4 24h11M33 24h11";
  return (
    <svg viewBox="0 0 48 48" className="h-12 w-12" fill="none" strokeLinecap="round">
      <g stroke="#fff" strokeWidth="6"><circle cx="24" cy="24" r="13" /><path d={lines} /></g>
      <g stroke="#2a1262" strokeWidth="2.600"><circle cx="24" cy="24" r="13" /><path d={lines} /></g>
      <circle cx="24" cy="24" r="2.600" fill="#2a1262" stroke="#fff" strokeWidth="1.400" />
    </svg>
  );
}
