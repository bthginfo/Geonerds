"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Gift, Loader2, Pause, Play } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, RoundPill, ScorePill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { SeasonEnd, useRunLog } from "@/games/season-kit";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { newRunSeed } from "@/lib/random";
import { cn, formatNumber } from "@/lib/utils";
import { SleighPainter } from "./painter";
import { SleighSim, WISHES, type Wish } from "./sim";
import { buildWorld } from "./world";

export function SleighDropGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reduced = useReducedMotion() ?? false;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [sim, setSim] = useState<SleighSim | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [wish, setWish] = useState<Wish | null>(null);
  const [toast, setToast] = useState<{ id: number; good: boolean; text: string; points: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [hint, setHint] = useState(true);
  const [coarse, setCoarse] = useState(true);
  const log = useRunLog(handlers, WISHES);
  const { add, end, begin } = log;
  const canvas = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const painter = useRef<SleighPainter | null>(null);
  const live = useRef({ paused: false, keys: 0 });
  const drag = useRef<{ id: number; y: number; aim: number; moved: boolean } | null>(null);
  useEffect(() => { live.current.paused = paused; }, [paused]);

  const nameOf = useCallback((cca3: string) => { const c = getCountryByCca3(cca3); return c ? countryName(c, locale) : ""; }, [locale]);
  const noteFor = (w: Wish) => (w.good ? undefined : w.missed ? t("sleighdrop.note.missed") : w.landed === w.cca3 || !w.landed ? t("sleighdrop.note.sea") : t("sleighdrop.note.landed", { country: nameOf(w.landed) }));

  useEffect(() => {
    let alive = true;
    setCoarse(window.matchMedia("(pointer: coarse)").matches);
    fetch("/geo/countries-110m.json").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then((topology) => {
      if (!alive) return;
      const next = new SleighSim(buildWorld(topology), handlers.difficulty, seed);
      setSim(next);
      setWish(next.wish);
      begin();
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [attempt, handlers.difficulty, seed, begin]);

  const onSettled = useCallback((settled: Wish) => {
    add({ good: Boolean(settled.good), points: settled.points, cca3: settled.cca3 });
    const country = nameOf(settled.landed || settled.cca3);
    setToast({ id: Date.now(), good: Boolean(settled.good), points: settled.points, text: settled.good ? `${t("sleighdrop.hit")} ${nameOf(settled.cca3)}` : settled.missed ? t("sleighdrop.missed", { country: nameOf(settled.cca3) }) : settled.landed ? t("sleighdrop.wrong", { country }) : t("sleighdrop.sea") });
    setHint(false);
  }, [add, nameOf, t]);
  const settledRef = useRef(onSettled);
  useEffect(() => { settledRef.current = onSettled; });

  useEffect(() => {
    if (!sim || !canvas.current) return;
    const next = new SleighPainter(canvas.current, sim.world, reduced);
    painter.current = next;
    const measure = () => next.resize({ top: top.current?.getBoundingClientRect().bottom ?? 0, bottom: bottom.current?.offsetHeight ?? 0 });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas.current);
    if (top.current) observer.observe(top.current);
    let frame = 0, last = 0, ending = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const still = live.current.paused;
      if (!still && !sim.over) {
        sim.aim += live.current.keys * 42 * dt;
        const parcel = sim.parcel?.from, settled = sim.step(dt);
        if (settled) {
          if (parcel && !settled.missed) next.land(parcel, Boolean(settled.good));
          settledRef.current(settled);
          if (!sim.over) setWish(sim.wish);
        }
      } else if (sim.over && !ending) ending = window.setTimeout(end, 1300);
      const close = handlers.difficulty === "easy" && !sim.over && sim.distance < 26 ? sim.wish.cca3 : null;
      next.draw(sim, still ? 0 : dt, close, handlers.difficulty !== "hard");
    };
    frame = requestAnimationFrame(loop);
    if (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("autotest")) (window as unknown as { __sleigh?: SleighSim }).__sleigh = sim;
    return () => { cancelAnimationFrame(frame); window.clearTimeout(ending); observer.disconnect(); painter.current = null; };
  }, [sim, reduced, handlers.difficulty, end]);

  const drop = useCallback(() => { if (!live.current.paused && sim?.drop()) { haptic.tap(); setHint(false); } }, [sim]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 1900);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const flying = Boolean(sim) && !log.done;
  useEffect(() => {
    if (!flying) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const hide = () => { if (document.hidden) setPaused(true); };
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector('[role="dialog"]')) { live.current.keys = 0; return; }
      const down = event.type === "keydown", onButton = (event.target as HTMLElement | null)?.closest?.("button, a");
      const way = event.key === "ArrowUp" || event.key === "w" ? 1 : event.key === "ArrowDown" || event.key === "s" ? -1 : 0;
      if (way) { event.preventDefault(); if (down) live.current.keys = way; else if (live.current.keys === way) live.current.keys = 0; }
      else if (event.key === " " && !onButton) { event.preventDefault(); if (down && !event.repeat) drop(); }
      else if (down && !event.repeat && (event.key === "p" || event.key === "Escape")) setPaused((p) => !p);
    };
    const release = () => { live.current.keys = 0; };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", release);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", release);
    };
  }, [flying, drop]);

  if (log.done && sim) {
    return <>
      <GameTopBar title={t("games.sleigh-drop.name")} onExit={log.finish}>{!handlers.practice && <ScorePill value={log.score} />}</GameTopBar>
      <main className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4">
        <SeasonEnd log={log} handlers={handlers} name={t("games.sleigh-drop.name")} icon="🎁"
          detail={t(handlers.practice ? "sleighdrop.detailPractice" : "sleighdrop.detail", { n: log.correct, total: WISHES, score: formatNumber(log.score, locale) })}
          items={sim.wishes.map((w) => ({ label: nameOf(w.cca3), flag: getCountryByCca3(w.cca3)?.flag, good: Boolean(w.good), note: noteFor(w) }))} />
      </main>
    </>;
  }

  const country = wish ? getCountryByCca3(wish.cca3) : undefined;
  return (
    <div className="dark fixed inset-0 z-[45] flex select-none flex-col bg-[#0d1b44] text-foreground">
      <canvas
        ref={canvas} role="img" aria-label={t("sleighdrop.view")} className="absolute inset-0 h-full w-full touch-none"
        onPointerDown={(e) => { if (e.button > 0 || drag.current || !sim) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { id: e.pointerId, y: e.clientY, aim: sim.aim, moved: false }; }}
        onPointerMove={(e) => { const d = drag.current; if (!d || d.id !== e.pointerId || !sim) return; const dy = d.y - e.clientY; if (Math.abs(dy) > 9) d.moved = true; if (d.moved && !paused) sim.aim = d.aim + dy * 0.24; }}
        onPointerUp={(e) => { const d = drag.current; if (!d || d.id !== e.pointerId) return; drag.current = null; if (!d.moved) drop(); }}
        onPointerCancel={() => { drag.current = null; }}
      />
      <div ref={top} className="pointer-events-none relative z-10">
        <div className="pointer-events-auto pt-[env(safe-area-inset-top,0px)]">
          <GameTopBar title={t("games.sleigh-drop.name")} onExit={handlers.onExit} compactMobileTitle>
            <RoundPill current={Math.min(log.marks.length + 1, WISHES)} total={WISHES} />
            {!handlers.practice && <ScorePill value={log.score} />}
            <button type="button" aria-label={t(paused ? "sleighdrop.resume" : "sleighdrop.pause")} onClick={() => setPaused((p) => !p)} className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary">{paused ? <Play className="h-5 w-5" aria-hidden /> : <Pause className="h-5 w-5" aria-hidden />}</button>
          </GameTopBar>
        </div>
        {country && (
          <div className="mx-auto max-w-md px-3 pt-2" aria-live="polite">
            <motion.div key={country.cca3} initial={reduced ? false : { opacity: 0, x: -36 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-3 rounded-3xl border border-white/10 bg-slate-950/75 px-3.5 py-2.5 shadow-2xl backdrop-blur-md">
              <FlagImage code={country.flag} className="w-11 shrink-0 rounded" />
              <div className="min-w-0 flex-1"><p className="flex items-center gap-1 text-xs font-semibold text-slate-300"><Gift className="h-3.5 w-3.5" aria-hidden />{t("sleighdrop.to")}</p><p className="text-xl font-extrabold leading-tight tracking-tight text-white">{countryName(country, locale)}</p></div>
            </motion.div>
          </div>
        )}
      </div>

      <div className="pointer-events-none relative flex-1">
        <div className="absolute inset-x-0 bottom-3 flex justify-center px-4" role="status">
          <AnimatePresence mode="wait">
            {toast ? (
              <motion.p key={toast.id} initial={reduced ? false : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className={cn("rounded-2xl px-4 py-2 text-center text-sm font-bold shadow-xl", toast.good ? "bg-emerald-400 text-slate-950" : "bg-rose-600 text-white")}>{toast.text}{toast.good && !handlers.practice && <span className="ml-2 tabular-nums">+{toast.points}</span>}</motion.p>
            ) : hint && sim ? <motion.p key="hint" exit={{ opacity: 0 }} className="max-w-xs rounded-2xl bg-slate-950/80 px-3.5 py-2 text-center text-xs font-semibold leading-relaxed text-white">{t(coarse ? "sleighdrop.hint" : "sleighdrop.hintKeys")}</motion.p> : null}
          </AnimatePresence>
        </div>
      </div>
      <div ref={bottom} className="relative z-10 mx-auto w-full max-w-md px-3 pb-[max(14px,env(safe-area-inset-bottom))]">
        <Button size="lg" className="h-14 w-full bg-rose-600 text-white hover:bg-rose-500" disabled={!sim || paused} onPointerDown={(e) => { if (e.button === 0) drop(); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!e.repeat) drop(); } }}><Gift className="h-5 w-5" aria-hidden />{t("sleighdrop.drop")}</Button>
      </div>

      {(!sim || paused) && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-slate-950/55 p-4">
          <div className="w-full max-w-xs rounded-3xl border border-white/10 bg-slate-950/90 p-5 text-center text-white" role="status">
            {sim ? <><h2 className="text-xl font-extrabold">{t("sleighdrop.paused")}</h2><Button autoFocus size="lg" className="mt-4 w-full" onClick={() => setPaused(false)}><Play className="h-5 w-5" aria-hidden />{t("sleighdrop.resume")}</Button></>
              : failed ? <><p className="text-sm">{t("sleighdrop.failed")}</p><Button className="mt-4 w-full" onClick={() => { setFailed(false); setAttempt((n) => n + 1); }}>{t("sleighdrop.retry")}</Button></>
                : <p className="flex items-center justify-center gap-2 text-sm"><Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden />{t("sleighdrop.loading")}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
