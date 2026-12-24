"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronsUp, Fuel, Navigation2, Package, Pause, Play, SkipForward } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { AnswerDock } from "@/components/game/answer-dock";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, ScorePill } from "@/components/game/hud";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GlobeCredit, GlobeHost } from "@/components/globe/globe-host";
import { distanceKm } from "@/components/globe/math";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { newRunSeed } from "@/lib/random";
import { sound } from "@/lib/sound";
import { cn, formatNumber } from "@/lib/utils";
import type { CourierCity } from "./cities";
import { CourierScene, type CourierHud } from "./scene";
import { botInput, CourierSim, type SimEvent } from "./sim";

const GLASS = "rounded-3xl border border-white/10 bg-slate-950/75 text-foreground shadow-2xl backdrop-blur-md";
const ROUND_BUTTON = "grid place-items-center rounded-full border border-white/15 bg-slate-950/70 text-white backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300";

interface Toast { id: number; tone: "good" | "bad" | "info"; title: string; detail?: string; city?: CourierCity; points?: number }

export function SkyCourierGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reduced = useReducedMotion() ?? false;
  // Practising mistakes: the cities that were not reached come first.
  const only = useGameInfo()?.only;
  const [sim] = useState(() => new CourierSim(handlers.difficulty, handlers.seed ?? newRunSeed(), handlers.practice ? { first: only } : undefined));
  const [phase, setPhase] = useState<"intro" | "fly" | "over">("intro");
  const [paused, setPaused] = useState(false);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [job, setJob] = useState(sim.job);
  const [lowFuel, setLowFuel] = useState(false);
  const [boosting, setBoosting] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [hint, setHint] = useState(true);
  const [coarse, setCoarse] = useState(false);
  const scene = useRef<CourierScene | null>(null);
  const hud = useRef<CourierHud>({ fuel: null, express: null, compass: null, arrow: null, distance: null });
  const topRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const finished = useRef(false);
  const toastId = useRef(0);
  const controls = useRef({ left: false, right: false, keyBoost: false, tapBoost: false, pointer: null as number | null, startX: 0, side: 0, drag: null as number | null });

  const name = useCallback((city: CourierCity) => (locale === "de" ? city.de : city.en), [locale]);
  const country = useCallback((city: CourierCity) => { const c = getCountryByCca3(city.cca3); return c ? countryName(c, locale) : ""; }, [locale]);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setCoarse(window.matchMedia("(pointer: coarse)").matches);
    return () => { document.body.style.overflow = overflow; };
  }, []);

  const say = useCallback((next: Omit<Toast, "id">) => setToast({ ...next, id: ++toastId.current }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast((current) => (current?.id === toast.id ? null : current)), toast.city ? 2300 : 1500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const onEvent = useCallback((event: SimEvent) => {
    setScore(sim.score);
    setCombo(sim.combo);
    if (event.type === "delivered") {
      say({ tone: "good", title: t("skycourier.delivered"), city: event.delivery.city, points: handlers.practice ? undefined : event.delivery.points, detail: event.combo > 1 ? t("skycourier.combo", { n: event.combo }) : undefined });
      sound.correct();
      haptic.success();
      setHint(false);
    } else if (event.type === "job") setJob(event.job);
    else if (event.type === "skipped") { say({ tone: "info", title: t("skycourier.skipped", { city: name(event.city), country: country(event.city) }) }); sound.wrong(); }
    else if (event.type === "coin") { sound.tick(); haptic.tap(); }
    else if (event.type === "fuel") { say({ tone: "good", title: t("skycourier.can") }); sound.correct(); haptic.tap(); }
    else if (event.type === "storm") { say({ tone: "bad", title: t("skycourier.storm") }); sound.wrong(); haptic.error(); }
    else if (event.type === "beam") { if (sim.difficulty !== "easy") say({ tone: "info", title: t("skycourier.beam") }); }
    else if (event.type === "empty") { say({ tone: "bad", title: t("skycourier.empty") }); sound.wrong(); haptic.error(); }
    else if (event.type === "over") { setPhase("over"); setToast(null); }
  }, [sim, say, t, name, country, handlers.practice]);

  const create = useCallback((container: HTMLDivElement, events: { onContextLost: () => void; onContextRestored: () => void }) => {
    const next = new CourierScene({ container, sim, locale, reducedMotion: reduced, hud: hud.current, onEvent, onLaunched: () => setPhase((p) => (p === "intro" ? "fly" : p)), ...events });
    scene.current = next;
    if (process.env.NODE_ENV !== "production") (window as unknown as { __courier?: unknown }).__courier = { scene: next, sim, botInput };
    if (sim.phase === "over") next.showRoute({ top: 60, bottom: 300 });
    return next;
  }, [sim, locale, reduced, onEvent]);

  // ── Controls ──
  const apply = useCallback(() => {
    const c = controls.current, target = scene.current;
    if (!target) return;
    const keys = (c.right ? 1 : 0) - (c.left ? 1 : 0);
    target.input.steer = keys || (c.pointer === null ? 0 : c.drag ?? c.side * 0.85);
    target.input.boost = c.keyBoost || c.tapBoost;
    setBoosting(target.input.boost);
  }, []);
  const release = useCallback(() => {
    Object.assign(controls.current, { left: false, right: false, keyBoost: false, tapBoost: false, pointer: null, drag: null, side: 0 });
    apply();
  }, [apply]);

  // Pausing during the approach would freeze it without a Resume button; the render loop already stops on a hidden tab.
  const canPause = phase === "fly";
  useEffect(() => { if (scene.current) scene.current.paused = paused; if (paused) release(); }, [paused, release]);
  useEffect(() => {
    const hide = () => { if (document.hidden && canPause) setPaused(true); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", release);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("blur", release); };
  }, [canPause, release]);

  const skip = useCallback(() => { if (phase === "fly" && !paused) sim.skip(); }, [phase, paused, sim]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const down = event.type === "keydown", c = controls.current, key = event.key.toLowerCase();
      if (event.metaKey || event.ctrlKey || event.altKey || phase === "over") return;
      if (down && document.querySelector('[role="dialog"]')) return;
      const onButton = (event.target as HTMLElement | null)?.closest?.("button, a");
      if (key === "arrowleft" || key === "a") c.left = down;
      else if (key === "arrowright" || key === "d") c.right = down;
      else if (key === "arrowup" || key === "w" || key === "shift" || (key === " " && !onButton)) c.keyBoost = down;
      else if (down && !event.repeat && canPause && (key === "p" || key === "escape")) setPaused((p) => !p);
      else if (down && !event.repeat && key === "n") skip();
      else return;
      if (key.startsWith("arrow") || (key === " " && !onButton)) event.preventDefault();
      apply();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey); };
  }, [canPause, phase, skip, apply]);

  const steerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const c = controls.current;
    if (c.pointer !== null || event.button > 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    Object.assign(c, { pointer: event.pointerId, startX: event.clientX, drag: null, side: event.clientX - rect.left < rect.width / 2 ? -1 : 1 });
    setHint(false);
    apply();
  };
  const steerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const c = controls.current;
    if (c.pointer !== event.pointerId) return;
    const dx = event.clientX - c.startX;
    if (c.drag === null && Math.abs(dx) < 14) return;
    c.drag = Math.max(-1, Math.min(1, dx / 64));
    apply();
  };
  const steerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const c = controls.current;
    if (c.pointer !== event.pointerId) return;
    Object.assign(c, { pointer: null, drag: null, side: 0 });
    apply();
  };

  // Fuel warning as state, because it also changes text and colour.
  useEffect(() => {
    if (phase !== "fly") return;
    const timer = window.setInterval(() => setLowFuel(sim.fuelShare < 0.25), 250);
    return () => window.clearInterval(timer);
  }, [phase, sim]);

  // Map of the route once the flight is over.
  useEffect(() => {
    if (phase !== "over") return;
    const show = () => scene.current?.showRoute({ top: topRef.current?.offsetHeight ?? 60, bottom: endRef.current?.offsetHeight ?? 300 });
    show();
    const observer = new ResizeObserver(show);
    if (endRef.current) observer.observe(endRef.current);
    return () => observer.disconnect();
  }, [phase]);

  const routeKm = sim.deliveries.reduce((sum, d, i) => sum + distanceKm(i ? sim.deliveries[i - 1].city : sim.start, d.city), 0);
  const flying = phase !== "over";
  /** Skipped cities, and the one on board when the flight ended. */
  const missed = [...sim.failed, sim.job.city];
  const flightLine = [t("skycourier.end.distance", { n: formatNumber(Math.round(routeKm / 100) * 100, locale) }), sim.bestCombo > 1 ? t("skycourier.end.combo", { n: sim.bestCombo }) : ""].filter(Boolean).join(", ");
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    const correct = sim.deliveries.length;
    handlers.onFinish({
      score: handlers.practice ? 0 : sim.score,
      correct,
      // The job on board when the tank ran dry counts as failed.
      total: correct + sim.failed.length + 1,
      bestStreak: Math.min(correct, sim.bestCombo > 1 ? sim.bestCombo : correct ? 1 : 0),
      durationMs: Math.max(500, Math.round(sim.elapsed * 1000)),
      countryHits: [...new Set(sim.deliveries.map((d) => d.city.cca3))],
      review: [...sim.deliveries.map((d) => ({ city: d.city, good: true })), ...missed.map((city) => ({ city, good: false }))].map(({ city, good }) => ({
        key: city.en, good, answer: name(city), subject: country(city), flag: getCountryByCca3(city.cca3)?.flag, at: [city.lat, city.lng],
      })),
      wrap: { detail: flightLine, path: [sim.start, ...sim.deliveries.map((d) => d.city)].map((city) => [city.lat, city.lng]) },
    });
  };
  useCommitOnLeave(finish, { active: phase === "over", hiddenMs: 20_000 });

  return (
    <div className="dark fixed inset-0 z-[45] flex select-none flex-col bg-[#04060e] text-foreground">
      <GlobeHost className="absolute inset-0" create={create} onExit={() => handlers.onExit()} label={t("skycourier.view")} />
      {flying && <div aria-hidden className="absolute inset-0 touch-none" data-steer onPointerDown={steerDown} onPointerMove={steerMove} onPointerUp={steerUp} onPointerCancel={steerUp} />}

      <div ref={topRef} className="relative z-30 pt-[env(safe-area-inset-top,0px)]">
        <GameTopBar title={t("games.sky-courier.name")} onExit={phase === "over" ? finish : handlers.onExit} leave={flying ? { done: sim.deliveries.length, total: 0, practice: handlers.practice, challenge: handlers.challenge, onFinish: finish } : undefined}>
          {combo > 1 && flying && <motion.span key={combo} initial={reduced ? false : { scale: 1.5 }} animate={{ scale: 1 }} className="order-3 grid min-h-7 place-items-center rounded-full bg-amber-300 px-2.5 text-[13px] font-bold tabular-nums text-amber-950 sm:min-h-8 sm:text-sm" aria-label={t("skycourier.combo", { n: combo })}>×{combo}</motion.span>}
          {!handlers.practice && <ScorePill value={score} />}
          {flying && <button type="button" aria-label={t(paused ? "skycourier.resume" : "skycourier.pause")} onClick={() => setPaused((p) => !p)} className="order-6 grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary">{paused ? <Play className="h-5 w-5" aria-hidden /> : <Pause className="h-5 w-5" aria-hidden />}</button>}
        </GameTopBar>
      </div>

      {flying && (
        <>
          <div className="pointer-events-none relative z-10 mx-auto w-full max-w-md px-3 pt-2">
            <div className={cn(GLASS, "relative flex items-center gap-3 overflow-hidden pb-3 pl-3 pr-1.5 pt-2.5")}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={job.city.en} initial={reduced ? false : { opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={reduced ? undefined : { opacity: 0, x: -40 }} transition={{ duration: 0.28 }} className="flex min-w-0 flex-1 items-center gap-3">
                  <FlagImage code={getCountryByCca3(job.city.cca3)?.flag ?? ""} alt="" className="w-12 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[13px] font-medium leading-tight text-slate-300"><Package className="h-3.5 w-3.5 shrink-0" aria-hidden /><span className="truncate">{country(job.city).length > 14 ? country(job.city) : t("skycourier.deliver", { country: country(job.city) })}</span></p>
                    <p className="break-words font-display text-[26px] font-bold leading-none text-white">{name(job.city)}</p>
                  </div>
                </motion.div>
              </AnimatePresence>
              <button type="button" onClick={skip} aria-label={t("skycourier.skip")} title={t("skycourier.skip")} className="pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-300"><SkipForward className="h-5 w-5" aria-hidden /></button>
              <span className="absolute inset-x-0 bottom-0 h-1.5 bg-white/10" aria-label={t("skycourier.express")}><span ref={(el) => { hud.current.express = el; }} className="block h-full origin-left bg-amber-300" /></span>
            </div>
            <div className="mt-1.5 flex items-center gap-2 px-1" role="img" aria-label={t("skycourier.fuel")}>
              <Fuel className={cn("h-4 w-4 shrink-0 drop-shadow-[0_1px_2px_#000]", lowFuel ? "text-rose-400" : "text-white")} aria-hidden />
              <span className="h-2.5 flex-1 overflow-hidden rounded-full border border-white/20 bg-slate-950/70"><span ref={(el) => { hud.current.fuel = el; }} className={cn("block h-full origin-left rounded-full", lowFuel ? "animate-pulse bg-rose-500 motion-reduce:animate-none" : "bg-emerald-400")} /></span>
              {lowFuel && <span className="rounded-full bg-rose-600 px-2 text-[13px] font-bold text-white">{t("skycourier.lowFuel")}</span>}
            </div>
          </div>

          <div className="pointer-events-none absolute inset-x-0 top-[27%] z-10 flex justify-center px-4" aria-live="polite">
            <AnimatePresence>
              {toast && (
                <motion.div key={toast.id} initial={reduced ? false : { opacity: 0, scale: 0.7, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -24 }} transition={{ type: "spring", stiffness: 420, damping: 24 }} className={cn("absolute flex max-w-[min(92vw,24rem)] items-center gap-3 rounded-2xl px-4 py-2.5 font-bold shadow-2xl", toast.tone === "good" ? "bg-emerald-400 text-slate-950" : toast.tone === "bad" ? "bg-rose-600 text-white" : "bg-slate-950/85 text-white")}>
                  {toast.city ? (
                    <>
                      <FlagImage code={getCountryByCca3(toast.city.cca3)?.flag ?? ""} alt="" className="w-11 shrink-0 rounded" />
                      <span className="min-w-0"><span className="block text-[13px]">{toast.title}{toast.detail && `, ${toast.detail}`}</span><span className="block font-display text-xl leading-tight">{name(toast.city)}</span><span className="block text-[13px] font-medium">{country(toast.city)}</span></span>
                      {toast.points !== undefined && <span className="shrink-0 font-display text-3xl tabular-nums">+{toast.points}</span>}
                    </>
                  ) : <span className="text-center text-sm">{toast.title}</span>}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 mx-auto flex max-w-3xl items-end justify-between gap-3 px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
            <div className="flex flex-col items-center gap-1">
              <div role="img" aria-label={t("skycourier.compass")} className="relative h-[72px] w-[72px] rounded-full border border-white/20 bg-slate-950/65 backdrop-blur-md">
                <div ref={(el) => { hud.current.compass = el; }} className="absolute inset-0">
                  <span className="absolute left-1/2 top-0.5 -translate-x-1/2 text-[13px] font-bold text-rose-400">N</span>
                  <span className="absolute bottom-1 left-1/2 h-1.5 w-0.5 -translate-x-1/2 rounded bg-white/50" /><span className="absolute left-1 top-1/2 h-0.5 w-1.5 -translate-y-1/2 rounded bg-white/50" /><span className="absolute right-1 top-1/2 h-0.5 w-1.5 -translate-y-1/2 rounded bg-white/50" />
                </div>
                <div ref={(el) => { hud.current.arrow = el; }} className="absolute inset-0 opacity-0"><span className="absolute left-1/2 top-3 h-0 w-0 -translate-x-1/2 border-x-[6px] border-b-[11px] border-x-transparent border-b-amber-300" /></div>
                <Navigation2 className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 fill-white text-white" aria-hidden />
              </div>
              <span ref={(el) => { hud.current.distance = el; }} className="h-5 text-[13px] font-bold tabular-nums text-white [text-shadow:0_1px_3px_#000]" />
            </div>
            {hint && phase === "fly" && !toast && <p className="mb-6 max-w-[44%] rounded-2xl bg-slate-950/75 px-3 py-2 text-center text-[13px] font-semibold leading-snug text-white">{t(coarse ? "skycourier.steerTouch" : "skycourier.steerKeys")}</p>}
            <button
              type="button"
              aria-label={t("skycourier.boost")}
              aria-pressed={boosting}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); controls.current.tapBoost = true; apply(); }}
              onPointerUp={() => { controls.current.tapBoost = false; apply(); }}
              onPointerCancel={() => { controls.current.tapBoost = false; apply(); }}
              onContextMenu={(e) => e.preventDefault()}
              className={cn(ROUND_BUTTON, "pointer-events-auto mb-5 h-[76px] w-[76px] touch-none transition-transform", boosting && "scale-95 border-orange-300 bg-orange-500 text-slate-950")}
            >
              <span className="grid justify-items-center text-[13px] font-bold"><ChevronsUp className="h-7 w-7" aria-hidden />{t("skycourier.boost")}</span>
            </button>
          </div>
        </>
      )}

      {flying && paused && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-slate-950/60 p-4">
          <div className={cn(GLASS, "w-full max-w-xs p-5 text-center")}>
            <h2 className="font-display text-2xl font-bold text-white">{t("skycourier.paused")}</h2>
            <Button autoFocus size="lg" className="mt-4 w-full" onClick={() => setPaused(false)}><Play className="h-5 w-5" aria-hidden />{t("skycourier.resume")}</Button>
          </div>
        </div>
      )}

      {phase === "over" && (
        <div ref={endRef} className="absolute inset-x-0 bottom-0 z-10 mx-auto w-full max-w-md lg:pb-4">
          <GlobeCredit className="pb-1.5 text-center text-[11px] text-slate-400" />
          <AnswerDock
            className="mx-0" good={sim.deliveries.length > 0} last onNext={finish}
            title={t(sim.deliveries.length === 1 ? "skycourier.end.one" : "skycourier.end.title", { n: sim.deliveries.length })}
            answer={sim.deliveries.length ? flightLine : undefined}
          >
            <p>{t("skycourier.end.missed", { list: missed.map((city) => `${name(city)} (${country(city)})`).join(", ") })}</p>
          </AnswerDock>
        </div>
      )}
    </div>
  );
}
