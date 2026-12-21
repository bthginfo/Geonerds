"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Building2, Check, Crosshair, Landmark, Minus, Mountain, Plus } from "lucide-react";
import { GlobeCredit, GlobeHost } from "@/components/globe/globe-host";
import { distanceKm, type LatLng } from "@/components/globe/math";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, RoundPill, ScorePill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { getCountryByCca3, countryName } from "@/data/countries";
import { dailyPuzzleNumber, isDailyVariant, puzzleSeed, writeDailyRecord } from "@/games/puzzle-kit";
import { DailyGate } from "@/games/daily-gate";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { PuzzleWrapUp } from "@/games/puzzle-wrapup";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { regionLabel, subregionLabel } from "@/lib/regions";
import { sound } from "@/lib/sound";
import { cn, formatNumber } from "@/lib/utils";
import { dailyPool, generatePins, HIT_POINTS, MAX_TOTAL, PIN_MULTIPLIERS, PINS_PER_RUN, scorePin, shareLine, SOLVED_TOTAL } from "./logic";
import { FivePinsScene } from "./scene";
import type { PinPlace } from "./places";

type Phase = "aim" | "flying" | "shown" | "done";
interface Round { guess: LatLng; km: number; points: number; total: number }

const KIND_ICON = { city: Building2, landmark: Landmark, nature: Mountain };
const TONES = [
  { min: 90, bar: "bg-emerald-400", text: "text-emerald-300" },
  { min: HIT_POINTS, bar: "bg-emerald-500", text: "text-emerald-300" },
  { min: 40, bar: "bg-amber-400", text: "text-amber-300" },
  { min: 15, bar: "bg-orange-400", text: "text-orange-300" },
  { min: 0, bar: "bg-rose-500", text: "text-rose-300" },
];
const tone = (points: number) => TONES.find((x) => points >= x.min) ?? TONES[4];
const GLASS = "rounded-3xl border border-white/10 bg-slate-950/75 text-foreground shadow-2xl backdrop-blur-md";

/** Counts up to a value once; jumps straight there with reduced motion. */
function CountUp({ to, reduced, format }: { to: number; reduced: boolean; format: (n: number) => string }) {
  const [value, setValue] = useState(reduced ? to : 0);
  useEffect(() => {
    if (reduced) { setValue(to); return; }
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      setValue(to * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to, reduced]);
  return <>{format(Math.round(value))}</>;
}

export function FivePinsGame(handlers: PlayHandlers) {
  return <DailyGate gameId="five-pins" handlers={handlers}>{(active) => <FivePinsRun {...active} />}</DailyGate>;
}

function FivePinsRun(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reduced = useReducedMotion() ?? false;
  const daily = isDailyVariant(handlers.variant) && !handlers.challenge;
  const [places] = useState<PinPlace[]>(() => {
    const seed = puzzleSeed("five-pins", handlers);
    return generatePins(seed, daily ? dailyPool(dailyPuzzleNumber()) : undefined);
  });
  const [puzzleNumber] = useState(() => dailyPuzzleNumber());
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("aim");
  const [guess, setGuess] = useState<LatLng | null>(null);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [ready, setReady] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [status, setStatus] = useState("");
  const scene = useRef<FivePinsScene | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const crosshair = useRef<HTMLDivElement>(null);
  const startedAt = useRef(0);
  const endedAt = useRef(0);
  const finished = useRef(false);
  const live = useRef({ phase, guess, index, rounds });
  useEffect(() => { live.current = { phase, guess, index, rounds }; });

  const place = places[index];
  const total = rounds.reduce((sum, r) => sum + r.total, 0);
  const last = rounds[index];

  useEffect(() => {
    startedAt.current = Date.now();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  const pick = useCallback((point: LatLng) => {
    if (live.current.phase !== "aim") return;
    setGuess(point);
    scene.current?.setGuess(point);
    haptic.tap();
    sound.tick();
  }, []);

  const create = useCallback((container: HTMLDivElement, events: { onContextLost: () => void; onContextRestored: () => void }) => {
    const next = new FivePinsScene({ container, reducedMotion: reduced, onPick: (point) => { setKeyboard(false); pick(point); }, ...events });
    scene.current = next;
    next.setCrosshair(crosshair.current);
    if (process.env.NODE_ENV !== "production") (window as unknown as { __fivePins?: unknown }).__fivePins = { scene: next, places };
    // A retry in the middle of a run brings the pin or the final view back.
    const now = live.current;
    if (now.phase === "aim" && now.guess) next.setGuess(now.guess);
    if (now.phase === "flying" || now.phase === "shown") {
      const r = now.rounds[now.index];
      if (r) { next.setGuess(r.guess); next.showTruth(r.guess, places[now.index], locale === "de" ? places[now.index].de : places[now.index].en, () => setPhase("shown")); }
    }
    if (now.phase === "done") next.showOverview(now.rounds.map((r, i) => ({ guess: r.guess, truth: places[i], label: String(i + 1) })));
    return next;
  }, [reduced, pick, places, locale]);

  // Keep the globe centred between the panels.
  useEffect(() => {
    const measure = () => {
      if (!top.current || !bottom.current) return;
      scene.current?.setInsets(top.current.offsetTop + top.current.offsetHeight, bottom.current.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (top.current) observer.observe(top.current);
    if (bottom.current) observer.observe(bottom.current);
    return () => observer.disconnect();
  }, [ready]);

  const confirm = useCallback(() => {
    const now = live.current;
    if (now.phase !== "aim" || !now.guess) return;
    const target = places[now.index], result = scorePin(now.guess, target, now.index);
    const round = { guess: now.guess, ...result };
    live.current = { ...now, phase: "flying" };
    setPhase("flying");
    setKeyboard(false);
    scene.current?.showTruth(now.guess, target, locale === "de" ? target.de : target.en, () => {
      setRounds((all) => [...all, round]);
      setPhase("shown");
      if (result.points >= HIT_POINTS) { sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); }
      window.setTimeout(() => primary.current?.focus({ preventScroll: true }), 60);
    });
  }, [places, locale]);

  const next = useCallback(() => {
    const now = live.current;
    if (now.phase !== "shown") return;
    setGuess(null);
    setStatus("");
    if (now.index + 1 < PINS_PER_RUN) {
      setIndex(now.index + 1);
      setPhase("aim");
      scene.current?.nextRound();
      root.current?.focus({ preventScroll: true });
      return;
    }
    endedAt.current = Date.now();
    setPhase("done");
    sound.finish();
    scene.current?.showOverview(now.rounds.map((r, i) => ({ guess: r.guess, truth: places[i], label: String(i + 1) })));
  }, [places]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]') || event.metaKey || event.ctrlKey || event.altKey) return;
      const orbit = scene.current?.orbit;
      if (!orbit || live.current.phase === "flying") return;
      const move: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
      if (move[event.key]) { event.preventDefault(); orbit.nudge(...move[event.key]); if (live.current.phase === "aim") setKeyboard(true); return; }
      if (event.key === "+" || event.key === "=") { orbit.zoomBy(0.72); return; }
      if (event.key === "-" || event.key === "_") { orbit.zoomBy(1.38); return; }
      if (event.key !== "Enter" || event.repeat || live.current.phase !== "aim") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("button, a, input")) return;
      event.preventDefault();
      const center = scene.current!.center(), set = live.current.guess;
      if (set && distanceKm(set, center) < Math.max(15, (orbit.distance - 1) * 130)) { confirm(); return; }
      orbit.halt();
      setKeyboard(true);
      pick(center);
      setStatus(t("fivepins.pinned", { pos: `${Math.abs(center.lat).toFixed(0)}° ${center.lat >= 0 ? "N" : "S"}, ${Math.abs(center.lng).toFixed(0)}° ${center.lng >= 0 ? (locale === "de" ? "O" : "E") : "W"}` }));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirm, pick, t, locale]);

  const fact = useMemo(() => {
    if (!place) return "";
    if (!place.cca3.length) return t("fivepins.fact.antarctica");
    const countries = place.cca3.map((code) => getCountryByCca3(code)).filter((c) => c !== undefined);
    const names = countries.map((c) => countryName(c, locale)), main = countries[0];
    if (names.length > 1) return t(place.kind === "nature" && names.length === 2 ? "fivepins.fact.border" : "fivepins.fact.shared", { list: `${names.slice(0, -1).join(", ")} ${t("fivepins.and")} ${names[names.length - 1]}` });
    const sub = locale === "de" && main.subregion === "Caribbean" ? "Karibik" : locale === "de" && main.subregion === "Southern Africa" ? "Südliches Afrika" : subregionLabel(main.subregion, locale);
    const region = `${names[0]}, ${sub || regionLabel(main.region, locale)}.`;
    const people = main.population >= 1e6
      ? t("fivepins.fact.population", { n: (main.population / 1e6).toLocaleString(locale, { maximumFractionDigits: main.population >= 1e7 ? 0 : 1 }) })
      : t("fivepins.fact.populationSmall", { n: formatNumber(main.population, locale) });
    return `${region} ${people}`;
  }, [place, locale, t]);

  const share = `GeoNerds ${t("games.five-pins.name")}${daily ? ` #${puzzleNumber}` : ""}\n${shareLine(rounds.map((r) => r.points), total)}\ngeo-nerds.com`;
  const solved = total >= SOLVED_TOTAL;

  useEffect(() => {
    if (phase !== "done" || !daily || handlers.practice) return;
    writeDailyRecord("five-pins", handlers.difficulty, { solved, score: total, share, at: Date.now() });
  }, [phase, daily, handlers.practice, handlers.difficulty, solved, total, share]);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    const hits = rounds.map((r) => r.points >= HIT_POINTS);
    let streak = 0, best = 0;
    for (const hit of hits) { streak = hit ? streak + 1 : 0; best = Math.max(best, streak); }
    handlers.onFinish({
      score: handlers.practice ? 0 : total,
      correct: hits.filter(Boolean).length,
      total: PINS_PER_RUN,
      bestStreak: best,
      durationMs: Math.max(500, endedAt.current - startedAt.current),
      marks: hits,
      countryHits: [...new Set(places.flatMap((p, i) => (hits[i] ? p.cca3 : [])))],
    });
  };
  useCommitOnLeave(finish, { active: phase === "done", hiddenMs: 20_000 });

  const KindIcon = KIND_ICON[place?.kind ?? "city"];
  const km = (value: number) => formatNumber(Math.round(value < 100 ? value : value / 10) * (value < 100 ? 1 : 10), locale);

  return (
    <div ref={root} tabIndex={-1} className="dark fixed inset-0 z-[45] flex flex-col bg-[#04060e] text-foreground outline-none">
      <GlobeHost className="absolute inset-0" create={create} onReady={() => { startedAt.current = Date.now(); setReady(true); }} onExit={() => handlers.onExit?.()} label={t("fivepins.globeLabel")} />

      <div ref={crosshair} aria-hidden className={cn("pointer-events-none absolute left-1/2 top-0 text-white drop-shadow-[0_0_4px_rgba(0,0,0,0.9)]", keyboard && phase === "aim" ? "opacity-100" : "opacity-0")}>
        <Crosshair className="h-10 w-10" strokeWidth={1.5} />
      </div>

      <div className="relative z-30 pt-[env(safe-area-inset-top,0px)]">
        <GameTopBar title={t("games.five-pins.name")} onExit={phase === "done" ? finish : handlers.onExit}>
          <RoundPill current={Math.min(index + 1, PINS_PER_RUN)} total={PINS_PER_RUN} />
          {!handlers.practice && <ScorePill value={total} />}
        </GameTopBar>
      </div>

      <div ref={top} className="pointer-events-none relative z-10 mx-auto w-full max-w-md px-3 pt-2">
        <ol className="flex gap-1.5" aria-label={t("games.five-pins.name")}>
          {PIN_MULTIPLIERS.map((m, i) => {
            const round = rounds[i];
            return (
              <li key={i} className="flex-1 text-center" aria-current={i === index && phase !== "done" ? "step" : undefined}>
                <span className="block h-1.5 overflow-hidden rounded-full bg-white/15">
                  <motion.span className={cn("block h-full rounded-full", round ? tone(round.points).bar : "bg-sky-400")} initial={false} animate={{ width: round ? `${Math.max(8, round.points)}%` : i === index && phase !== "done" ? "8%" : "0%" }} transition={{ duration: reduced ? 0 : 0.6 }} />
                </span>
                <span className={cn("mt-0.5 block text-[11px] font-bold tabular-nums [text-shadow:0_1px_3px_#000]", round ? tone(round.points).text : i === index ? "text-white" : "text-slate-400")}>{round ? round.total : `×${m}`}</span>
              </li>
            );
          })}
        </ol>
        <AnimatePresence mode="wait" initial={false}>
          {place && phase !== "done" && (
            <motion.div key={index} initial={reduced ? false : { opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0, y: -8 }} transition={{ duration: 0.25 }} className={cn(GLASS, "mt-1.5 flex items-center gap-3 px-4 py-2.5")}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-sky-400/20 text-sky-200"><KindIcon className="h-5 w-5" aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-300">{t(`fivepins.kind.${place.kind}`)}{PIN_MULTIPLIERS[index] > 1 && <span className="ml-2 rounded-full bg-amber-300 px-2 py-0.5 font-bold text-slate-950">{t("fivepins.worth", { m: PIN_MULTIPLIERS[index] })}</span>}</p>
                <h2 className="break-words text-xl font-extrabold leading-tight tracking-tight text-white">{locale === "de" ? place.de : place.en}</h2>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="pointer-events-none relative flex-1">
        {phase !== "flying" && phase !== "done" && (
          <div className="pointer-events-auto absolute bottom-3 right-3 z-10 grid gap-2">
            {([["fivepins.zoomIn", 0.62, Plus], ["fivepins.zoomOut", 1.6, Minus]] as const).map(([label, factor, Icon]) => (
              <button key={label} type="button" aria-label={t(label)} onClick={() => scene.current?.orbit.zoomBy(factor)} className="grid h-11 w-11 place-items-center rounded-2xl border border-white/10 bg-slate-950/75 text-white backdrop-blur-md hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"><Icon className="h-5 w-5" aria-hidden /></button>
            ))}
          </div>
        )}
      </div>

      <div ref={bottom} className={cn("relative z-10 mx-auto max-h-[58dvh] w-full max-w-md overflow-y-auto overscroll-contain px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-1", phase === "done" && "md:max-w-3xl")}>
        {phase === "aim" && (
          <div className="grid gap-2">
            <p className="text-center text-sm font-medium text-slate-200 [text-shadow:0_1px_4px_#000]">{guess ? t("fivepins.hintMove") : t("fivepins.hint")}</p>
            <Button size="lg" className="w-full" disabled={!guess || !ready} onClick={confirm}><Check className="h-5 w-5" aria-hidden />{t("fivepins.confirm")}</Button>
          </div>
        )}
        {phase === "shown" && last && (
          <motion.section initial={reduced ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 320, damping: 28 }} className={cn(GLASS, "p-4")}>
            <div className="flex items-end justify-between gap-3" aria-live="polite">
              <div className="min-w-0">
                <p className="text-2xl font-extrabold tabular-nums tracking-tight text-white">{last.points === 100 ? t("fivepins.spot") : t("fivepins.away", { km: km(last.km) })}</p>
                <p className="mt-1 text-sm leading-snug text-slate-300">{fact}</p>
              </div>
              <p className={cn("shrink-0 text-right text-3xl font-black tabular-nums leading-none", tone(last.points).text)}>
                +<CountUp to={last.total} reduced={reduced} format={(n) => String(n)} />
                {PIN_MULTIPLIERS[index] > 1 && <span className="mt-1 block text-xs font-bold text-slate-300">{last.points} × {PIN_MULTIPLIERS[index]}</span>}
              </p>
            </div>
            <Button ref={primary} size="lg" className="mt-3 w-full" onClick={next}>{t(index + 1 < PINS_PER_RUN ? "fivepins.next" : "fivepins.finish")}<ArrowRight className="h-5 w-5" aria-hidden /></Button>
          </motion.section>
        )}
        {phase === "done" && (
          <div className="grid gap-2 md:grid-cols-2">
            <ol className={cn(GLASS, "grid content-center gap-0.5 md:gap-2 px-4 py-2.5")}>
              {rounds.map((r, i) => (
                <li key={i} className="flex items-center gap-2 text-sm">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-400 text-[11px] font-extrabold text-slate-950">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-white">{locale === "de" ? places[i].de : places[i].en}</span>
                  <span className="tabular-nums text-slate-300">{km(r.km)} km</span>
                  <span className={cn("w-9 text-right font-bold tabular-nums", tone(r.points).text)}>{r.total}</span>
                </li>
              ))}
              <li className="pt-0.5 text-[11px] text-slate-400">{t("fivepins.legend")}</li>
            </ol>
            <PuzzleWrapUp
              className="bg-slate-950/80 backdrop-blur-md"
              solved={solved}
              title={t(`fivepins.result.${total >= 680 ? "top" : total >= 520 ? "good" : solved ? "ok" : "low"}`)}
              detail={t("fivepins.result.detail", { total, max: MAX_TOTAL, km: km(rounds.reduce((s, r) => s + r.km, 0) / PINS_PER_RUN) })}
              share={handlers.practice ? undefined : share}
              daily={daily}
              onContinue={finish}
            />
          </div>
        )}
        {phase === "aim" && <GlobeCredit className="mt-1.5 text-center text-[10px] text-slate-400" />}
      </div>
      <p className="sr-only" role="status">{status}</p>
    </div>
  );
}
