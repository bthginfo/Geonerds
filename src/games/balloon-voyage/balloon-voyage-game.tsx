"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Heart, Loader2, Mail, Navigation, Pause, Play } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { useGameInfo } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, LivesPill, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { DailyGate } from "@/games/daily-gate";
import { dailyPuzzleNumber, isDailyVariant, puzzleSeed, writeDailyRecord } from "@/games/puzzle-kit";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { createSeededRandom, newRunSeed } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import type { Locale } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";
import { loadCloth, type Cloth } from "./balloon-art";
import { Burner } from "./burner";
import { buildCourse, dailyRoute, gateKey, nextRoute, practiceRoute, type Card, type Course } from "./course";
import { drawGlobe, loadCoasts } from "./globe";
import { DAY_SECONDS, smooth } from "./light";
import { BalloonPainter } from "./painter";
import { PRE, ROUTE_INDEX, courseAt, isWater, kmAt, legAt, loadRoute, pointAt, type Named, type RouteEntry } from "./route-data";
import { BalloonSim, MAX_LIVES, autopilot, type Carry, type Mark, type SimEvent } from "./sim";

const GAME_ID = "balloon-voyage";
const BEST_KEY = "geonerds-balloon-best";
/** Times of day at which a journey may begin; night falls soon enough by itself. */
const MORNINGS = [0.02, 0.08, 0.2, 0.4, 0.97];

type Stage = "ready" | "air" | "arrived" | "down";
interface Flight { entry: RouteEntry; course: Course; sim: BalloonSim; day: number }
interface Toast { id: number; tone: "bad" | "card"; text: string; flag?: string }
interface Info { code: string; water: boolean; way: number; left: number; last: boolean }
/** Everything that outlasts a single flight of an endless journey. */
interface Log { marks: Mark[]; score: number; km: number; cards: Card[]; tracks: [number, number][][]; ids: string[]; carry?: Carry; day: number; arrived: boolean }

const cloths = new Map<string, Cloth>(), pending = new Map<string, Promise<void>>();
/** Loads flags as cloth for the envelope and the rings. A missing one is no reason to stay on the ground. */
function dress(code: string) {
  let job = pending.get(code);
  if (!job) {
    const flag = getCountryByCca3(code)?.flag.toLowerCase();
    job = (flag ? loadCloth(flag) : Promise.reject(new Error(code))).then((cloth) => { cloths.set(code, cloth); }).catch(() => { pending.delete(code); });
    pending.set(code, job);
  }
  return job;
}

const cityOf = (name: Named, locale: Locale) => (locale === "de" && name.de) || name.en;
const readBest = () => { try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; } };
/** Rounded so that the number does not flicker, but true to the last kilometres. */
const roundKm = (km: number) => (km > 200 ? Math.round(km / 20) * 20 : km > 30 ? Math.round(km / 5) * 5 : Math.max(1, Math.round(km)));

export function BalloonVoyageGame(handlers: PlayHandlers) {
  return <DailyGate gameId={GAME_ID} handlers={handlers}>{(active) => <Voyage {...active} />}</DailyGate>;
}

function Voyage(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reduced = useReducedMotion() ?? false;
  const { difficulty, practice, challenge } = handlers;
  const only = useGameInfo()?.only;
  const daily = isDailyVariant(handlers.variant) && !challenge && !practice;
  /** One route, or one after the other until the lives are gone. */
  const chained = !isDailyVariant(handlers.variant) && !practice;
  const [startedAt] = useState(() => new Date());
  const [seed] = useState(() => (daily ? puzzleSeed(GAME_ID, { difficulty, now: startedAt }) : handlers.seed ?? newRunSeed()));
  const [seen] = useState(() => (challenge ? undefined : new Set(handlers.recent?.seen)));
  const random = useRef(createSeededRandom(`${seed}:way`));
  const [entry, setEntry] = useState<RouteEntry>(() => (only?.size && practiceRoute(ROUTE_INDEX, only)) || (daily ? dailyRoute(ROUTE_INDEX, seed) : nextRoute(ROUTE_INDEX, [], createSeededRandom(`${seed}:start`), seen)));
  const [upcoming, setUpcoming] = useState<RouteEntry | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [stage, setStage] = useState<Stage>("ready");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [hud, setHud] = useState({ score: 0, lives: MAX_LIVES, streak: 0, marks: 0, earlier: 0 });
  const [landing, setLanding] = useState({ correct: 0, total: 0, km: 0 });
  const [info, setInfo] = useState<Info | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [paused, setPaused] = useState(false);
  const [curtain, setCurtain] = useState(false);
  const [coarse, setCoarse] = useState(true);
  const [best, setBest] = useState(0);

  const canvas = useRef<HTMLCanvasElement>(null), globe = useRef<HTMLCanvasElement>(null), counter = useRef<HTMLSpanElement>(null);
  const top = useRef<HTMLDivElement>(null), bottom = useRef<HTMLDivElement>(null);
  const live = useRef({ paused: false, pointers: new Set<number>(), key: false, wake: 0, moment: 0 });
  const log = useRef<Log>({ marks: [], score: 0, km: 0, cards: [], tracks: [], ids: [], day: MORNINGS[Math.floor(createSeededRandom(`${seed}:day`)() * MORNINGS.length)], arrived: false });
  const now = useRef<Flight | null>(null);
  const finished = useRef(false);
  const nameOf = useCallback((cca3: string) => { const c = getCountryByCca3(cca3); return c ? countryName(c, locale) : cca3; }, [locale]);
  const speech = useRef({ t, nameOf, locale });
  useEffect(() => { speech.current = { t, nameOf, locale }; }, [t, nameOf, locale]);
  useEffect(() => { live.current.paused = paused; if (paused) { live.current.pointers.clear(); live.current.key = false; } else live.current.wake = 1; }, [paused]);
  useEffect(() => { setCoarse(window.matchMedia("(pointer: coarse)").matches); setBest(readBest()); }, []);

  // ---------- the next flight
  useEffect(() => {
    let alive = true;
    const { ids, carry, day } = log.current;
    void loadCoasts().catch(() => undefined);
    loadRoute(entry.id).then(async (route) => {
      const course = buildCourse(route, `${seed}:${ids.length}`, difficulty, practice ? only : undefined);
      const codes = [route.legs[0].c, ...course.gates.filter((gate) => gate.t > course.begin).flatMap((gate) => gate.rings.map((ring) => ring.code))];
      await Promise.all(codes.slice(0, 6).map(dress));
      if (!alive) return;
      const sim = new BalloonSim(course, DIFFICULTY_MULTIPLIER[difficulty], practice, carry);
      setFlight({ entry, course, sim, day }); setStage("ready"); setCurtain(false);
      // The other flags follow one after the other while the balloon is already in the air.
      for (const code of codes.slice(6)) { if (!alive) return; await dress(code); }
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [entry, attempt, seed, difficulty, practice, only]);

  const flownKm = useCallback(() => { const f = now.current; return log.current.km + (f ? Math.max(0, kmAt(f.course.route, f.sim.t) - kmAt(f.course.route, f.course.begin)) : 0); }, []);

  // ---------- the end
  const finish = useCallback(() => {
    const f = now.current, all = log.current;
    if (finished.current || !f) return;
    finished.current = true;
    const { t: say, nameOf: name, locale: lang } = speech.current, { sim, course } = f;
    const marks = [...all.marks, ...sim.marks], cards = [...all.cards, ...sim.cards], km = Math.round(flownKm());
    // A journey that ends before its first border has missed that one.
    if (!marks.length) marks.push({ gate: course.gates[Math.min(sim.next, course.gates.length - 1)], picked: -1, ok: false });
    const correct = marks.filter((mark) => mark.ok).length, total = marks.length, score = Math.round(all.score + sim.score);
    const record = chained && !challenge && km > readBest();
    if (record) { try { localStorage.setItem(BEST_KEY, String(km)); } catch { /* Private mode: no record. */ } }
    const heading = daily ? `#${dailyPuzzleNumber(startedAt)} (${say(`difficulty.${difficulty}`)})` : `${chained ? `${say("balloonvoyage.endless")} ` : ""}(${say(`difficulty.${difficulty}`)})`;
    const share = `GeoNerds ${say("games.balloon-voyage.name")} ${heading}\n${marks.map((mark) => (mark.ok ? "🎈" : "▫️")).join("")}\n${say("balloonvoyage.shareFacts", { correct, total, km: formatNumber(km, lang) })}\ngeo-nerds.com`;
    if (daily) writeDailyRecord(GAME_ID, difficulty, { solved: all.arrived || correct * 2 >= course.gates.length, score, share, at: Date.now() }, startedAt);
    const places = [...new Set(cards.map(({ place }) => cityOf(place, lang)))];
    handlers.onFinish({
      score, correct, total, bestStreak: sim.best, durationMs: Math.max(500, Math.round(sim.flown * 1000)), marks: marks.map((mark) => mark.ok),
      countryHits: [...new Set(marks.filter((mark) => mark.ok).map((mark) => mark.gate.to))],
      review: marks.map(({ gate, picked, ok }) => ({
        key: gateKey(gate), good: ok, answer: name(gate.to), subject: say("balloonvoyage.before", { country: name(gate.from) }), flag: getCountryByCca3(gate.to)?.flag,
        picked: ok || picked < 0 ? undefined : name(gate.rings[picked].code),
      })),
      wrap: practice ? undefined : {
        title: all.arrived && !chained ? say("balloonvoyage.arrived", { city: cityOf(f.entry.to, lang) }) : say("balloonvoyage.wrapDown", { km: formatNumber(km, lang) }),
        detail: [say("balloonvoyage.wrapFacts", { km: formatNumber(km, lang), correct, total }), record ? say("balloonvoyage.wrapRecord") : "", places.length ? say("balloonvoyage.wrapCards", { list: places.slice(0, 6).join(", ") }) : ""].filter(Boolean).join(" "),
        share, daily: daily || undefined,
      },
    });
  }, [chained, challenge, daily, difficulty, flownKm, handlers, practice, startedAt]);
  const end = useRef(finish);
  useEffect(() => { end.current = finish; }, [finish]);
  useCommitOnLeave(finish, { active: stage === "arrived" || stage === "down", hiddenMs: 20_000 });

  // ---------- what happens in the air
  const onEvent = useCallback((event: SimEvent, { sim, course }: Flight) => {
    const { t: say, nameOf: name, locale: lang } = speech.current, tell = (tone: Toast["tone"], text: string, flag?: string) => setToast({ id: performance.now(), tone, text, flag });
    const lost = practice ? "" : `, ${say("balloonvoyage.lifeLost")}`;
    if (event.type === "lift") { setStage("air"); haptic.tap(); return; }
    if (event.type === "gate") {
      if (event.ok) { sound.correct(); haptic.success(); live.current.moment = 0.55; }
      else { sound.wrong(); haptic.error(); tell("bad", say("balloonvoyage.wrong", { country: name(event.gate.to) }), getCountryByCca3(event.gate.to)?.flag); }
    } else if (event.type === "star") sound.tick();
    else if (event.type === "card") { sound.tick(); haptic.tap(); tell("card", say("balloonvoyage.card", { place: cityOf(event.card.place, lang) })); }
    else if (event.type === "hit") { sound.wrong(); haptic.error(); tell("bad", `${say(`balloonvoyage.hit.${event.cause}`)}${lost}`); }
    else if (event.type === "bounce") haptic.tap();
    else if (event.type === "arrive") {
      const all = log.current;
      all.arrived = !event.early; sound.finish(); haptic.success(); setStage("arrived");
      const marks = [...all.marks, ...sim.marks];
      setLanding({ correct: marks.filter((mark) => mark.ok).length, total: marks.length, km: Math.round(flownKm()) });
      if (chained) setUpcoming(nextRoute(ROUTE_INDEX, [...all.ids, course.route.id], random.current, seen));
    } else if (event.type === "over") setStage("down");
    setHud({ score: Math.round(log.current.score + sim.score), lives: sim.lives, streak: sim.streak, marks: log.current.marks.length + sim.marks.length, earlier: log.current.marks.length });
  }, [chained, practice, seen, flownKm]);

  useEffect(() => {
    const target = canvas.current;
    now.current = flight;
    if (!flight || !target) return;
    const { sim, course } = flight, { route } = course, painter = new BalloonPainter(target, { name: (code) => speech.current.nameOf(code), cloth: (code) => cloths.get(code) }, reduced), burner = new Burner();
    const measure = () => { const box = target.getBoundingClientRect(); painter.resize({ width: box.width, height: box.height, top: top.current?.offsetHeight ?? 0, bottom: bottom.current?.offsetHeight ?? 0, dpr: window.devicePixelRatio || 1 }); };
    measure();
    painter.setCourse(course, flight.day);
    const observer = new ResizeObserver(measure);
    for (const element of [target, top.current, bottom.current]) if (element) observer.observe(element);
    // Text in the canvas uses the fonts of the page; they may arrive after the first picture.
    let alive = true;
    void document.fonts?.ready.then(() => { if (alive) measure(); });
    let coast: number[][] | null = null;
    void loadCoasts().then((data) => { coast = data; }).catch(() => undefined);
    const test = { sim, course, painter, auto: false, speed: 1, choose: undefined as Parameters<typeof autopilot>[1] };
    if (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("autotest")) (window as unknown as { __balloon?: typeof test }).__balloon = test;

    let frame = 0, last = 0, tick = 0, shown = "";
    const loop = (time: number) => {
      frame = requestAnimationFrame(loop);
      const dt = last ? Math.min(0.05, (time - last) / 1000) : 0, state = live.current;
      last = time;
      const still = state.paused || document.querySelector('[role="dialog"]') !== null;
      let rate = 1;
      if (!still) {
        // A breath of slow motion at every border won, and a soft start after a pause.
        state.moment = Math.max(0, state.moment - dt); state.wake = Math.max(0, state.wake - dt);
        rate = (reduced ? 1 : 1 - 0.5 * smooth(state.moment / 0.55)) * (sim.phase === "ready" ? 1 : 1 - 0.8 * smooth(state.wake));
        for (let left = dt * rate * test.speed; left > 0; left -= 1 / 60) { sim.burning = test.auto ? autopilot(sim, test.choose) : state.pointers.size > 0 || state.key; sim.advance(Math.min(left, 1 / 60)); }
        for (const event of sim.drain()) { painter.handle(event, sim); onEvent(event, flight); }
      }
      burner.set(!still && sim.burning && sim.phase === "fly");
      painter.draw(sim, still ? 0 : dt * rate);
      if (time - tick < 130) return;
      tick = time;
      const at = legAt(route, sim.t), gate = course.gates[sim.next], left = roundKm((gate ? route.legs[gate.index + 1].km : route.km) - kmAt(route, sim.t));
      const next: Info = { code: route.legs[at].c, water: sim.phase !== "ready" && sim.phase !== "done" && isWater(route, sim.t) && route.biomes[Math.round((sim.t + PRE) * 12)] === "s", way: Math.round(courseAt(route, sim.t) / 45) % 8, left, last: !gate }, key = JSON.stringify(next);
      if (key !== shown) { shown = key; setInfo(next); }
      if (counter.current) counter.current.textContent = formatNumber(Math.round(flownKm()), speech.current.locale);
      if (globe.current) {
        const begin = Math.ceil((course.begin + PRE) * 2), here = pointAt(route, sim.t), legStart = sim.next ? course.gates[sim.next - 1].t : course.begin;
        drawGlobe(globe.current, globe.current.clientWidth, coast, here, [...log.current.tracks, [...route.path.slice(begin, Math.max(begin, Math.floor((sim.t + PRE) * 2) + 1)), here]], (sim.t - legStart) / Math.max(0.1, (gate ? gate.t : course.end) - legStart));
      }
    };
    frame = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(frame); observer.disconnect(); burner.close(); };
  }, [flight, reduced, onEvent, flownKm]);

  // Down for good, or landed: a moment to look, then the result.
  useEffect(() => {
    if (stage !== "down" && (stage !== "arrived" || chained)) return;
    const timer = window.setTimeout(() => end.current(), stage === "down" ? 1500 : 7000);
    return () => window.clearTimeout(timer);
  }, [stage, chained]);
  useEffect(() => { if (upcoming) void loadRoute(upcoming.id).then((route) => dress(route.legs[0].c)).catch(() => undefined); }, [upcoming]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2300);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function flyOn() {
    const f = now.current;
    if (!f || !upcoming || curtain) return;
    const all = log.current, { route } = f.course;
    all.km = flownKm(); all.score += f.sim.score; all.marks.push(...f.sim.marks); all.cards.push(...f.sim.cards); all.tracks.push(route.path.slice(PRE * 2, Math.ceil((route.total + PRE) * 2)));
    all.ids.push(route.id); all.day = f.day + (route.total + 4) / DAY_SECONDS; all.arrived = false;
    all.carry = { ...f.sim.carry, lives: Math.min(MAX_LIVES, f.sim.lives + 1) };
    setCurtain(true); setToast(null);
    window.setTimeout(() => { now.current = null; setFlight(null); setEntry(upcoming); setUpcoming(null); setHud((old) => ({ ...old, lives: all.carry!.lives, earlier: all.marks.length })); }, reduced ? 200 : 620);
  }

  // ---------- hands
  const playing = Boolean(flight) && (stage === "ready" || stage === "air");
  useEffect(() => { const { overflow } = document.body.style; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = overflow; }; }, []);
  useEffect(() => {
    if (!playing) return;
    const state = live.current;
    const hide = () => { if (document.hidden) setPaused(true); };
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector('[role="dialog"]')) { state.key = false; return; }
      const down = event.type === "keydown", onButton = (event.target as HTMLElement | null)?.closest?.("button, a");
      if ((event.key === " " && !onButton) || event.key === "ArrowUp" || event.key === "w") { event.preventDefault(); state.key = down && !state.paused; }
      else if (down && !event.repeat && (event.key === "p" || event.key === "Escape")) setPaused((on) => !on);
    };
    const release = () => { state.key = false; state.pointers.clear(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", release);
    return () => {
      release();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", release);
    };
  }, [playing]);
  const letGo = (event: React.PointerEvent) => { live.current.pointers.delete(event.pointerId); };

  const all = flight?.course.gates ?? [], gates = flight ? all.filter((gate) => gate.t > flight.course.begin && gate.t < flight.course.end) : all, from = flight ? cityOf(flight.entry.from, locale) : "", to = flight ? cityOf(flight.entry.to, locale) : "";
  const trip = flight?.entry.tour ? t("balloonvoyage.tour") : t("balloonvoyage.trip", { from, to });
  return (
    <div className="dark fixed inset-0 z-[45] flex select-none flex-col overflow-hidden bg-[#3f7fb6] text-foreground">
      <canvas
        ref={canvas} role="img" aria-label={t("balloonvoyage.view")} className="absolute inset-0 h-full w-full touch-none"
        onPointerDown={(event) => { if (event.button > 0 || !playing || paused) return; event.currentTarget.setPointerCapture(event.pointerId); live.current.pointers.add(event.pointerId); }}
        onPointerUp={letGo} onPointerCancel={letGo} onLostPointerCapture={letGo} onContextMenu={(event) => event.preventDefault()}
      />
      <div ref={top} className="pointer-events-none relative z-10">
        <div className="pointer-events-auto pt-[env(safe-area-inset-top,0px)]">
          <GameTopBar title={t("games.balloon-voyage.name")} onExit={handlers.onExit} leave={{ done: hud.marks, total: hud.earlier + gates.length, practice, challenge, onFinish: () => end.current() }}>
            {!chained && gates.length > 0 && <RoundPill current={Math.min(hud.marks + 1, gates.length)} total={gates.length} />}
            {!practice && <LivesPill lives={hud.lives} max={MAX_LIVES} />}
            <StreakPill value={hud.streak} />
            {!practice && <ScorePill value={hud.score} />}
            {playing && <button type="button" aria-label={t(paused ? "balloonvoyage.resume" : "balloonvoyage.pause")} onClick={() => setPaused((on) => !on)} className="order-6 grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary">{paused ? <Play className="h-5 w-5" aria-hidden /> : <Pause className="h-5 w-5" aria-hidden />}</button>}
          </GameTopBar>
        </div>
      </div>

      <div className="pointer-events-none relative z-10 flex min-h-0 flex-1 flex-col items-center px-3 pt-3">
        <div role="status" className="absolute inset-x-3 top-3 flex justify-center">
          <AnimatePresence mode="wait">
            {toast && stage !== "arrived" && (
              <motion.div key={toast.id} initial={reduced ? false : { opacity: 0, y: -14, rotate: -2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className={cn("flex max-w-full items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold shadow-lg shadow-black/25", toast.tone === "bad" ? "bg-[#c23a33] text-white" : "bg-[#fbf5e9] text-[#22264a]")}>
                {toast.flag ? <FlagImage code={toast.flag} className="w-7 shrink-0 rounded-[3px]" /> : toast.tone === "card" ? <Mail className="h-4 w-4 shrink-0" aria-hidden /> : null}{toast.text}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {flight && stage === "ready" && !paused && !curtain && (
            <motion.section key={flight.entry.id} initial={reduced ? false : { opacity: 0, y: -24, rotate: -1.5 }} animate={{ opacity: 1, y: 0, rotate: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -120, rotate: 3 }} transition={{ type: "spring", stiffness: 220, damping: 24 }} className="balloon-ticket mt-1 w-full max-w-sm rounded-2xl bg-[#fbf5e9] text-[#22264a] shadow-xl shadow-black/30 sm:mt-6">
              <div className="px-5 pb-3 pt-4">
                <h1 className="font-display text-[1.7rem] font-bold leading-[1.05] tracking-tight">{trip}</h1>
                <p className="mt-1 text-sm font-medium text-[#22264a]/75">{t(gates.length < all.length ? "balloonvoyage.practiceFacts" : "balloonvoyage.tripFacts", { km: formatNumber(flight.entry.km, locale), n: gates.length, way: t(`balloonvoyage.way.${info?.way ?? 0}`) })}</p>
                {chained && best > 0 && <p className="text-sm font-medium text-[#22264a]/75">{t("balloonvoyage.best", { km: formatNumber(best, locale) })}</p>}
                {hud.earlier === 0 && <p className="mt-2.5 text-[15px] leading-snug">{t("balloonvoyage.goal")}</p>}
              </div>
              <div className="border-t-2 border-dashed border-[#22264a]/20 px-5 pb-3 pt-2.5">
                <p className="flex items-center gap-2.5 text-[15px] font-bold leading-snug"><HoldMark still={reduced} />{t(coarse ? "balloonvoyage.hold" : "balloonvoyage.holdKeys")}</p>
                {hud.earlier === 0 && <p className="mt-2 text-[10.5px] leading-snug text-[#22264a]/65">{t("balloonvoyage.credits")}</p>}
              </div>
            </motion.section>
          )}
          {flight && stage === "arrived" && !curtain && (
            <motion.section key="arrived" initial={reduced ? false : { opacity: 0, scale: 0.9, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: reduced ? 0 : 0.35, type: "spring", stiffness: 240, damping: 22 }} className="pointer-events-auto mt-2 w-full max-w-sm rounded-2xl bg-[#fbf5e9] p-5 text-center text-[#22264a] shadow-xl shadow-black/30 sm:mt-10" role="status">
              <h1 className="font-display text-[1.9rem] font-bold leading-[1.05] tracking-tight">{practice ? t("balloonvoyage.practised") : t("balloonvoyage.arrived", { city: to })}</h1>
              <p className="mt-1.5 text-[15px] font-medium text-[#22264a]/80">{t("balloonvoyage.arrivedFacts", { correct: landing.correct, total: landing.total, km: formatNumber(landing.km, locale) })}</p>
              {upcoming ? <>
                {hud.lives < MAX_LIVES && <p className="mt-2 flex items-center justify-center gap-1.5 text-sm font-bold text-[#c23a33]"><Heart className="h-4 w-4 fill-current" aria-hidden />{t("balloonvoyage.life")}</p>}
                <Button autoFocus size="lg" className="mt-4 w-full" onClick={flyOn}>{upcoming.tour ? t("balloonvoyage.nextTour") : t("balloonvoyage.next", { city: cityOf(upcoming.to, locale) })}<ArrowRight className="h-5 w-5" aria-hidden /></Button>
                <button type="button" onClick={() => end.current()} className="mt-1.5 min-h-11 w-full rounded-xl text-sm font-semibold text-[#22264a]/80 hover:bg-[#22264a]/8 focus-visible:outline-2 focus-visible:outline-[#22264a]">{t("balloonvoyage.stop")}</button>
              </> : <Button autoFocus size="lg" className="mt-4 w-full" onClick={() => end.current()}>{t("balloonvoyage.result")}<ArrowRight className="h-5 w-5" aria-hidden /></Button>}
            </motion.section>
          )}
          {stage === "down" && <motion.p key="down" initial={reduced ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} role="status" className="mt-14 rounded-2xl bg-[#fbf5e9] px-5 py-3 text-center font-display text-xl font-bold text-[#22264a] shadow-xl shadow-black/30">{t("balloonvoyage.sinking")}</motion.p>}
        </AnimatePresence>
      </div>

      <div ref={bottom} className="pointer-events-none relative z-10 mx-auto w-full max-w-xl px-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
        <div className={cn("flex items-center rounded-full bg-[#171c42]/75 pr-4 text-[#fbf5e9] shadow-lg shadow-black/20 transition-opacity duration-300", !info && "opacity-0")}>
          <canvas ref={globe} aria-hidden className="-my-1 h-16 w-16 shrink-0 sm:h-20 sm:w-20" />
          <div className="min-w-0 flex-1 px-2.5 leading-tight">
            <p className="truncate text-[15px] font-bold" role="status">{info && (info.water ? t("balloonvoyage.sea", { country: nameOf(info.code) }) : nameOf(info.code))}</p>
            {info && <p className="mt-0.5 flex items-center gap-1 truncate text-[13px] font-medium text-[#fbf5e9]/85"><Navigation className="h-3 w-3 shrink-0 fill-current" style={{ rotate: `${info.way * 45 - 45}deg` }} aria-hidden /><span className="truncate tabular-nums">{t("balloonvoyage.course", { way: t(`balloonvoyage.way.${info.way}`) })}<span className="hidden sm:inline">, {info.last ? t("balloonvoyage.toCity", { city: to, km: formatNumber(info.left, locale) }) : t("balloonvoyage.toBorder", { km: formatNumber(info.left, locale) })}</span></span></p>}
          </div>
          <p className="shrink-0 text-right leading-none"><span className="font-display text-[1.35rem] font-bold tabular-nums"><span ref={counter}>0</span> km</span><span className="mt-0.5 block text-xs font-medium text-[#fbf5e9]/80">{t("balloonvoyage.flown")}</span></p>
        </div>
      </div>

      <AnimatePresence>
        {curtain && <motion.div key="curtain" aria-hidden initial={reduced ? { opacity: 0 } : { x: "112%" }} animate={reduced ? { opacity: 1 } : { x: 0 }} exit={reduced ? { opacity: 0 } : { x: "-112%" }} transition={{ duration: reduced ? 0.2 : 0.6, ease: [0.45, 0.05, 0.4, 1] }} className="absolute inset-y-0 -left-[12%] z-20 w-[124%]"><CloudBank /></motion.div>}
      </AnimatePresence>

      {(paused || !flight) && !curtain && (
        <div className="absolute inset-0 z-[5] grid place-items-center bg-[#171c42]/45 p-4">
          <div className="w-full max-w-xs rounded-2xl bg-[#fbf5e9] p-5 text-center text-[#22264a] shadow-xl shadow-black/30" role="status">
            {flight ? <>
              <h2 className="font-display text-2xl font-bold">{t("balloonvoyage.paused")}</h2>
              <Button autoFocus size="lg" className="mt-4 w-full" onClick={() => setPaused(false)}><Play className="h-5 w-5" aria-hidden />{t("balloonvoyage.resume")}</Button>
              <p className="mt-4 text-left text-[11px] leading-snug text-[#22264a]/70">{t("balloonvoyage.credits")}</p>
            </> : failed ? <><p className="text-[15px]">{t("balloonvoyage.failed")}</p><Button className="mt-4 w-full" onClick={() => { setFailed(false); setAttempt((n) => n + 1); }}>{t("balloonvoyage.retry")}</Button></>
              : <p className="flex items-center justify-center gap-2 text-[15px] font-semibold"><Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden />{t("balloonvoyage.loading")}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/** A finger that presses and lets go, and a balloon that follows it. */
function HoldMark({ still }: { still: boolean }) {
  const beat = { duration: 2.4, repeat: Infinity, ease: "easeInOut" as const, times: [0, 0.12, 0.5, 0.62, 1] };
  return (
    <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden>
      <motion.g initial={false} animate={still ? undefined : { y: [6, 5, -5, -5, 6] }} transition={beat}>
        <path d="M22 5c6 0 9.500 4.300 9.500 9 0 5-4.500 8.500-6.500 12h-6c-2-3.500-6.500-7-6.500-12 0-4.700 3.500-9 9.500-9Z" fill="var(--primary)" />
        <path d="M22 5c2.600 0 4 4.300 4 9s-1.500 8.500-2.500 12h-3c-1-3.500-2.500-7.300-2.500-12s1.400-9 4-9Z" fill="#fff" opacity=".55" />
        <path d="M19.500 26 20 30M24.500 26 24 30" stroke="#22264a" strokeWidth="1" />
        <rect x="19" y="30" width="6" height="5" rx="1.200" fill="#8b5a3c" />
      </motion.g>
      <motion.circle cx="22" cy="40" r="3" fill="none" stroke="#22264a" strokeWidth="1.600" initial={false} animate={still ? undefined : { r: [3, 4.500, 4.500, 3, 3], opacity: [0.35, 1, 1, 0.35, 0.35] }} transition={beat} />
    </svg>
  );
}

/** A wall of paper clouds that hides the change from one flight to the next. */
function CloudBank() {
  return (
    <svg viewBox="0 0 124 100" preserveAspectRatio="none" className="h-full w-full">
      <path d="M8 0C1 6 3 14 9 17 1 20 1 31 8 35 0 40 2 50 9 53 1 57 2 68 9 71 2 76 2 86 9 90 6 94 7 98 9 100H115c5-3 5-9 1-12 7-4 7-14 0-18 6-4 6-14-1-18 7-4 7-14 0-18 6-5 6-14-1-17 4-4 5-12 1-17Z" fill="#dfeaf2" />
      <path d="M13 0c-6 6-4 13 1 16-7 4-7 14 0 18-7 5-6 14 1 18-7 4-6 14 0 18-6 5-6 14 1 18-4 4-4 9-1 12h94c6-4 5-11 1-14 6-4 6-13 0-17 6-5 6-14 0-18 6-4 5-13-1-17 6-5 5-14 0-18 3-5 3-11 0-16Z" fill="#fffdf8" />
    </svg>
  );
}
