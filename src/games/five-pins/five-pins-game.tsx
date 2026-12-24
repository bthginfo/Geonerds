"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Building2, Check, Crosshair, Landmark, Minus, Mountain, Plus } from "lucide-react";
import { GlobeCredit, GlobeHost } from "@/components/globe/globe-host";
import { distanceKm, type LatLng } from "@/components/globe/math";
import { AnswerDock } from "@/components/game/answer-dock";
import { useGameInfo } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, RoundPill, ScorePill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { getCountryByCca3, countryName } from "@/data/countries";
import { dailyPuzzleNumber, dailyStreak, isDailyVariant, puzzleSeed, writeDailyRecord } from "@/games/puzzle-kit";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { regionLabel, subregionLabel } from "@/lib/regions";
import { sound } from "@/lib/sound";
import { cn, formatNumber } from "@/lib/utils";
import { dailyPool, generatePins, HIT_POINTS, MAX_TOTAL, PIN_MULTIPLIERS, scorePin, shareLine, SOLVED_TOTAL } from "./logic";
import { FivePinsScene } from "./scene";
import type { PinPlace } from "./places";

type Phase = "aim" | "flying" | "shown";
interface Round { guess: LatLng; km: number; points: number; total: number }

const KIND_ICON = { city: Building2, landmark: Landmark, nature: Mountain };
/** How close a pin came, for the bars above the globe. */
const tone = (points: number) => (points >= HIT_POINTS ? "bg-emerald-400" : points >= 40 ? "bg-amber-400" : points >= 15 ? "bg-orange-400" : "bg-rose-500");

export function FivePinsGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reduced = useReducedMotion() ?? false;
  const daily = isDailyVariant(handlers.variant) && !handlers.challenge;
  // Practising mistakes: only the places that were missed.
  const only = useGameInfo()?.only;
  const [places] = useState<PinPlace[]>(() => {
    const seed = puzzleSeed("five-pins", handlers);
    return generatePins(seed, daily ? dailyPool(dailyPuzzleNumber()) : undefined).filter((place) => !only || only.has(place.en));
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
  const crosshair = useRef<HTMLDivElement>(null);
  const startedAt = useRef(0);
  const finished = useRef(false);
  const live = useRef({ phase, guess, index, rounds });
  useEffect(() => { live.current = { phase, guess, index, rounds }; });

  const place = places[index];
  const total = rounds.reduce((sum, r) => sum + r.total, 0);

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
    });
  }, [places, locale]);

  const next = () => {
    if (phase !== "shown") return;
    if (index + 1 >= places.length) { finish(); return; }
    setGuess(null);
    setStatus("");
    setIndex(index + 1);
    setPhase("aim");
    scene.current?.nextRound();
    root.current?.focus({ preventScroll: true });
  };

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
    if (!place.cca3.length) return t("fivepins.fact.antarctica");
    const countries = place.cca3.map((code) => getCountryByCca3(code)).filter((c) => c !== undefined);
    const names = countries.map((c) => countryName(c, locale)), main = countries[0];
    if (names.length > 1) return t(place.kind === "nature" && names.length === 2 ? "fivepins.fact.border" : "fivepins.fact.shared", { list: `${names.slice(0, -1).join(", ")} ${t("fivepins.and")} ${names[names.length - 1]}` });
    const sub = locale === "de" && main.subregion === "Caribbean" ? "Karibik" : locale === "de" && main.subregion === "Southern Africa" ? "Südliches Afrika" : subregionLabel(main.subregion, locale);
    const region = `${sub || regionLabel(main.region, locale)}.`;
    const people = main.population >= 1e9
      ? t("fivepins.fact.populationBig", { n: (main.population / 1e9).toLocaleString(locale, { maximumFractionDigits: 1 }) })
      : main.population >= 1e6
      ? t("fivepins.fact.population", { n: (main.population / 1e6).toLocaleString(locale, { maximumFractionDigits: main.population >= 1e7 ? 0 : 1 }) })
      : t("fivepins.fact.populationSmall", { n: formatNumber(main.population, locale) });
    return `${region} ${people}`;
  }, [place, locale, t]);

  const complete = rounds.length === places.length;
  const finish = () => {
    if (finished.current || !complete) return;
    finished.current = true;
    const hits = rounds.map((r) => r.points >= HIT_POINTS), solved = total >= SOLVED_TOTAL;
    let streak = 0, best = 0;
    for (const hit of hits) { streak = hit ? streak + 1 : 0; best = Math.max(best, streak); }
    const share = `GeoNerds ${t("games.five-pins.name")}${daily ? ` #${puzzleNumber}` : ""}\n${shareLine(rounds.map((r) => r.points), total)}\ngeo-nerds.com`;
    if (daily && !handlers.practice) writeDailyRecord("five-pins", handlers.difficulty, { solved, score: total, share, at: Date.now() });
    const days = daily && !handlers.practice ? dailyStreak("five-pins") : 0;
    handlers.onFinish({
      score: handlers.practice ? 0 : total,
      correct: hits.filter(Boolean).length,
      total: places.length,
      bestStreak: best,
      durationMs: Math.max(500, Date.now() - startedAt.current),
      marks: hits,
      countryHits: [...new Set(places.flatMap((p, i) => (hits[i] ? p.cca3 : [])))],
      review: places.map((p, i) => ({
        key: p.en, good: hits[i], answer: locale === "de" ? p.de : p.en, flag: getCountryByCca3(p.cca3[0])?.flag,
        subject: rounds[i].points === 100 ? t("fivepins.spot") : t("fivepins.away", { km: km(rounds[i].km) }),
        at: [p.lat, p.lng], from: [rounds[i].guess.lat, rounds[i].guess.lng],
      })),
      wrap: {
        title: t(`fivepins.result.${total >= 680 ? "top" : total >= 520 ? "good" : solved ? "ok" : "low"}`),
        detail: [t("fivepins.result.detail", { km: km(rounds.reduce((s, r) => s + r.km, 0) / rounds.length), max: MAX_TOTAL }), days > 1 ? t("fivepins.streak", { n: days }) : ""].filter(Boolean).join(" "),
        share: handlers.practice ? undefined : share,
        daily: daily && !handlers.practice,
      },
    });
  };
  useCommitOnLeave(finish, { active: complete, hiddenMs: 20_000 });

  const KindIcon = KIND_ICON[place.kind];
  const homes = place.cca3.map((code) => getCountryByCca3(code)).filter((c) => c !== undefined);
  const last = rounds[index], hit = Boolean(last && last.points >= HIT_POINTS), factor = PIN_MULTIPLIERS[index];
  const km = (value: number) => formatNumber(Math.round(value < 100 ? value : value / 10) * (value < 100 ? 1 : 10), locale);

  return (
    <div ref={root} tabIndex={-1} className="dark fixed inset-0 z-[45] flex flex-col bg-[#04060e] text-foreground outline-none">
      <GlobeHost className="absolute inset-0" create={create} onReady={() => { startedAt.current = Date.now(); setReady(true); }} onExit={() => handlers.onExit?.()} label={t("fivepins.globeLabel")} />

      <div ref={crosshair} aria-hidden className={cn("pointer-events-none absolute left-1/2 top-0 text-white drop-shadow-[0_0_4px_rgba(0,0,0,0.9)]", keyboard && phase === "aim" ? "opacity-100" : "opacity-0")}>
        <Crosshair className="h-10 w-10" strokeWidth={1.5} />
      </div>

      <div className="relative z-30 pt-[env(safe-area-inset-top,0px)]">
        <GameTopBar title={t("games.five-pins.name")} onExit={complete ? finish : handlers.onExit} leave={complete ? undefined : { done: rounds.length, total: places.length, practice: handlers.practice, challenge: handlers.challenge }}>
          <RoundPill current={index + 1} total={places.length} />
          {!handlers.practice && <ScorePill value={total} />}
        </GameTopBar>
      </div>

      {/* Bright land under the name would make it hard to read. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-[#04060e] via-[#04060e]/75 to-transparent" />

      <div ref={top} className="pointer-events-none relative z-10 mx-auto w-full max-w-md px-4 pt-3">
        <ol className="flex gap-1.5" aria-label={t("fivepins.progress")}>
          {places.map((_, i) => {
            const round = rounds[i];
            return (
              <li key={i} className="flex-1 text-center" aria-current={i === index ? "step" : undefined}>
                <span className="block h-2 overflow-hidden rounded-full bg-white/18">
                  <motion.span className={cn("block h-full rounded-full", round ? tone(round.points) : "bg-white/70")} initial={false} animate={{ width: round ? `${Math.max(8, round.points)}%` : i === index ? "10%" : "0%" }} transition={{ duration: reduced ? 0 : 0.6 }} />
                </span>
                {!handlers.practice && <span className={cn("mt-1 block text-[13px] font-bold leading-none tabular-nums [text-shadow:0_1px_3px_#000]", round || i === index ? "text-white" : "text-slate-400")}>{round ? round.total : `×${PIN_MULTIPLIERS[i]}`}</span>}
              </li>
            );
          })}
        </ol>
        <motion.div key={index} initial={reduced ? false : { opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mt-3 text-center [text-shadow:0_2px_10px_#04060e]">
          <p className="flex items-center justify-center gap-1.5 text-sm font-medium text-slate-300">
            <KindIcon className="h-4 w-4" aria-hidden />{t(`fivepins.kind.${place.kind}`)}
            {factor > 1 && !handlers.practice && <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[13px] font-bold leading-tight text-amber-950 [text-shadow:none]">{t(factor === 2 ? "fivepins.double" : "fivepins.triple")}</span>}
          </p>
          <h2 className="mt-0.5 text-balance break-words font-display text-[32px] font-bold leading-none text-white">{locale === "de" ? place.de : place.en}</h2>
        </motion.div>
      </div>

      <div className="pointer-events-none relative flex-1">
        {phase === "aim" && (
          <div className="pointer-events-auto absolute bottom-3 right-3 z-10 grid gap-2">
            {([["fivepins.zoomIn", 0.62, Plus], ["fivepins.zoomOut", 1.6, Minus]] as const).map(([label, factor, Icon]) => (
              <button key={label} type="button" aria-label={t(label)} onClick={() => scene.current?.orbit.zoomBy(factor)} className="grid h-12 w-12 place-items-center rounded-full border border-white/15 bg-slate-950/70 text-white backdrop-blur-md hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"><Icon className="h-5 w-5" aria-hidden /></button>
            ))}
          </div>
        )}
      </div>

      <div ref={bottom} className="relative z-10 mx-auto w-full max-w-md">
        {phase === "shown" && last ? (
          <AnswerDock
            className="mx-0 lg:sticky lg:mb-4"
            good={hit}
            title={last.points === 100 ? t("fivepins.spot") : t("fivepins.away", { km: km(last.km) })}
            answer={homes.map((c) => countryName(c, locale)).join(", ") || undefined}
            flag={homes[0]?.flag}
            points={handlers.practice ? undefined : last.total}
            last={index + 1 >= places.length}
            onNext={next}
            nextLabel={index + 1 < places.length ? t("fivepins.next") : undefined}
          >
            <p>{!handlers.practice && factor > 1 && `${t(factor === 2 ? "fivepins.doubled" : "fivepins.tripled", { points: last.points })} `}{fact}</p>
          </AnswerDock>
        ) : phase === "aim" && (
          <div className="px-4 pb-[max(12px,env(safe-area-inset-bottom))]">
            <p className="pb-2 text-center text-sm font-medium text-slate-200 [text-shadow:0_1px_4px_#000]">{guess ? t("fivepins.hintMove") : t("fivepins.hint")}</p>
            <Button size="lg" className="w-full" disabled={!guess || !ready} onClick={confirm}><Check className="h-5 w-5" aria-hidden />{t("fivepins.confirm")}</Button>
            <GlobeCredit className="mt-1.5 text-center text-[11px] text-slate-400" />
          </div>
        )}
      </div>
      <p className="sr-only" role="status">{status}</p>
    </div>
  );
}
