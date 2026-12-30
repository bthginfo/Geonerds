"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { AnswerDock } from "@/components/game/answer-dock";
import { useGameInfo } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { yearOfThe } from "@/components/season/festival-words";
import { useRunLog } from "@/games/season-kit";
import { useT } from "@/i18n/I18nProvider";
import { createSeededRandom, newRunSeed } from "@/lib/random";
import { feastOf } from "@/lib/season";
import { cn, shuffle } from "@/lib/utils";
import { clockTime, duskAt, showClock } from "./clock";
import { Conductor, type ConductorEvents } from "./conductor";
import { FACTS } from "./facts";
import { PORTRAITS } from "./figures";
import { createJourneys, practiceJourneys } from "./generator";
import { InfoLine, type Info } from "./info-line";
import { JourneyMap, type MapScene } from "./journey-map";
import { STATIONS, stationOf, type StationId } from "./network";
import { Passengers } from "./passengers";
import { arrivals, lineTime, timeBetween } from "./routes";
import styles from "./scene.module.css";
import { journeyBonus, passengerPoints } from "./score";
import { journeySound } from "./sounds";
import { TEXTS } from "./texts";
import { Timeline, type TimelineHandle } from "./timeline";
import { Train } from "./train";
import { aboard, inTime, isLate, isOver, planTo, startTrip, type Trip } from "./trip";
import { neighbourTowards, type MapView } from "./view";
import { Zodiac } from "./zodiac";

const lineTimeTo = (here: StationId, next: StationId): number => (here === next ? 0 : lineTime(here, next));
/** Asking for the way costs half an hour. */
const ASKING = 1;
/** How long the last lantern may shine before the journey is compared with the best one; longer when all of China lights up. */
const AFTERGLOW = 1500, FEAST = 3400;
const NOBODY: readonly StationId[] = [];
const JUNCTIONS = STATIONS.filter((station) => station.junction).map((station) => station.id), EVERYWHERE = STATIONS.map((station) => station.id);
const ARROWS: Record<string, readonly [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export function JourneyHomeGame(handlers: PlayHandlers) {
  const { t, locale } = useT(), x = TEXTS[locale];
  const still = useReducedMotion() ?? false;
  const only = useGameInfo()?.only;
  const { difficulty, practice, recent } = handlers;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [journeys] = useState(() => (only?.size ? practiceJourneys(difficulty, seed, only) : createJourneys(difficulty, seed, recent)));
  const total = useMemo(() => journeys.reduce((sum, { homes }) => sum + homes.length, 0), [journeys]);
  const log = useRunLog(handlers, total, { name: t("games.journey-home.name"), icon: "🏮" });
  const { add, begin } = log;

  const [index, setIndex] = useState(0);
  const [trip, setTrip] = useState<Trip>(() => startTrip(journeys[0]));
  const [phase, setPhase] = useState<"play" | "arrived" | "review">("play");
  /** The city under the finger, the one the train is going to, and the passenger who was asked about. */
  const [aim, setAim] = useState<StationId | null>(null);
  /** The finger is gone again, but its way stays on the map until the next tap. */
  const [held, setHeld] = useState(false);
  const [target, setTarget] = useState<{ id: StationId; halves: number; arrival: number } | null>(null);
  /** While rolling: the next station, for a new way can only begin there. */
  const [coming, setComing] = useState<StationId | null>(null);
  const [asking, setAsking] = useState<StationId | null>(null);
  const [told, setTold] = useState<ReadonlySet<StationId>>(new Set());
  const [visited, setVisited] = useState<ReadonlySet<StationId>>(() => new Set([journeys[0].start]));
  const [lanterns, setLanterns] = useState<ReadonlyMap<StationId, boolean>>(new Map());
  const [news, setNews] = useState<{ kind: "home" | "told" | "place"; id: StationId } | null>(null);
  const [welcome, setWelcome] = useState<MapScene["welcome"]>(null);
  const [focused, setFocused] = useState<StationId>(journeys[0].start);
  const [view, setView] = useState<MapView | null>(null);
  const [coarse, setCoarse] = useState(true);

  const journey = journeys[index], looks = useMemo(() => shuffle(Array.from({ length: PORTRAITS }, (_, i) => i), createSeededRandom(`${seed}:looks:${index}`)), [seed, index]);
  const trainRef = useRef<HTMLDivElement>(null), buttonsRef = useRef(new Map<StationId, HTMLButtonElement>()), timeline = useRef<TimelineHandle | null>(null);
  const train = useRef<Train | null>(null), conductor = useRef<Conductor | null>(null), streak = useRef(0);
  const nameOf = useCallback((id: StationId) => stationOf(id).name[locale], [locale]);
  const clockAt = useCallback((used: number, budget: number) => showClock(clockTime(budget - used)), []);

  // ── What the conductor reports ──
  const events = useRef<ConductorEvents | null>(null);
  useEffect(() => {
    events.current = {
      onDepart(to) {
        const driver = conductor.current;
        if (!driver) return;
        if (!driver.untilOrigin) journeySound.depart();
        const halves = driver.untilOrigin + timeBetween(driver.origin, to);
        setTarget({ id: to, halves, arrival: driver.trip.used + halves });
        setComing(driver.origin);
        setAsking(null);
        setNews(null);
        setWelcome(null);
      },
      onStation(now, someoneHome) {
        const { homes, budget, best } = now.journey, id = now.at;
        setTrip(now);
        setComing(conductor.current?.origin ?? id);
        setVisited((all) => (all.has(id) ? all : new Set(all).add(id)));
        if (!someoneHome) return;
        if (held) setAim(null);
        const good = now.used <= budget, last = isOver(now), everybody = last && inTime(now) === homes.length;
        const worth = (good ? passengerPoints(difficulty, streak.current) : 0) + (everybody ? journeyBonus(difficulty, homes.length, { used: now.used, best, budget }) : 0);
        streak.current = good ? streak.current + 1 : 0;
        const clock = clockAt(now.used, budget);
        add({ key: id, good, answer: nameOf(id), subject: good ? x.oneHome(clock) : x.arrivedLate(clock, now.used - budget), at: [...stationOf(id).at], points: worth, cca3: "CHN" });
        journeySound.home(now.home.size - 1);
        setLanterns((all) => new Map(all).set(id, good));
        setNews({ kind: "home", id });
        setWelcome({ id, look: looks[homes.indexOf(id)], good });
      },
      onStop(now) {
        setTrip(now);
        setTarget(null);
        setComing(null);
        if (isOver(now)) { setPhase("arrived"); setAim(null); }
        else if (now.used > 0 && !now.home.has(now.at)) setNews((old) => (old?.kind === "told" ? old : { kind: "place", id: now.at }));
      },
    };
  });

  const onView = useCallback((next: MapView) => {
    const layer = trainRef.current;
    if (!layer) return;
    if (!train.current) {
      const all = (kind: string) => [...layer.querySelectorAll<HTMLElement>(`[data-${kind}]`)];
      train.current = new Train(all("car"), all("shadow"));
    }
    train.current.setView(next);
    conductor.current ??= new Conductor(
      { stand: (at, from, home) => train.current?.stand(at, from, home), track: (stations, home) => train.current?.lay(stations, home), roll: (leg, part) => train.current?.roll(leg, part), clock: (used) => timeline.current?.show(used) },
      { onDepart: (to) => events.current?.onDepart(to), onStation: (now, home) => events.current?.onStation(now, home), onStop: (now) => events.current?.onStop(now) },
      still, journeys[0],
    );
    conductor.current.settle();
    setView(next);
  }, [still, journeys]);
  useEffect(() => () => { conductor.current?.halt(); conductor.current = null; train.current = null; }, []);
  useEffect(() => { begin(); }, [begin]);
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setCoarse(window.matchMedia("(pointer: coarse)").matches);
    return () => { document.body.style.overflow = overflow; };
  }, []);

  // ── What the player does ──
  const playing = phase === "play";
  const onAim = useCallback((id: StationId | null, looked = false) => { setAim(id); setHeld(looked && id !== null); }, []);
  const go = useCallback((id: StationId) => {
    setFocused(id);
    setAim(null);
    conductor.current?.go(id);
  }, []);
  // Past eight nobody has to search any more: the lanterns show every home that still waits.
  const known = difficulty === "easy" || isLate(trip);
  const onPassenger = (id: StationId) => {
    setAim(null);
    if (trip.home.has(id)) { setNews({ kind: "home", id }); setAsking(null); return; }
    if (known || told.has(id)) { setNews({ kind: "told", id }); setAsking(null); return; }
    setNews(null);
    setAsking((now) => (now === id ? null : id));
  };
  const onAsk = () => {
    if (!asking || conductor.current?.busy) return;
    setTold((all) => new Set(all).add(asking));
    setNews({ kind: "told", id: asking });
    setAsking(null);
    journeySound.ask();
    conductor.current?.ask(ASKING);
  };
  const next = () => {
    if (index + 1 >= journeys.length) { log.finish(); return; }
    const following = journeys[index + 1];
    setIndex(index + 1);
    setTrip(startTrip(following));
    setPhase("play");
    setNews(null);
    setWelcome(null);
    setTold(new Set());
    setVisited((all) => new Set(all).add(following.start));
    setFocused(following.start);
    conductor.current?.begin(following);
  };

  const late = isLate(trip) && !isOver(trip);
  useEffect(() => {
    if (phase !== "arrived") return;
    const feast = index + 1 >= journeys.length, timer = setTimeout(() => setPhase("review"), still ? 500 : feast ? FEAST : AFTERGLOW), music = setTimeout(() => { if (feast) journeySound.feast(); }, 500);
    return () => { clearTimeout(timer); clearTimeout(music); };
  }, [phase, index, journeys.length, still]);

  useEffect(() => {
    if (!playing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector('[role="dialog"]')) return;
      const way = ARROWS[event.key], number = Number(event.key);
      if (way && view) {
        event.preventDefault();
        const active = [...buttonsRef.current].find(([, button]) => button === document.activeElement)?.[0], to = active ? neighbourTowards(view, active, ...way) : focused;
        setFocused(to);
        buttonsRef.current.get(to)?.focus({ preventScroll: true });
      } else if (number >= 1 && number <= journey.homes.length) onPassenger(journey.homes[number - 1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ── What there is to see ──
  const waiting = aboard(trip), rolling = target !== null, finale = phase !== "play" && index + 1 >= journeys.length;
  const names = useMemo(() => new Set(difficulty === "easy" ? EVERYWHERE : [...(difficulty === "medium" ? JUNCTIONS : []), ...visited, ...told]), [difficulty, visited, told]);
  const from = coming ?? trip.at, thinking = playing && aim !== null && aim !== target?.id;
  const planned = useMemo(() => {
    if (!playing || (!thinking && !target)) return NOBODY;
    const { stations } = planTo(trip, thinking ? aim : target!.id, from);
    return !thinking && from !== trip.at ? [trip.at, ...stations] : stations;
  }, [playing, thinking, aim, target, trip, from]);
  const plan = playing && !rolling && aim ? timeBetween(trip.at, aim) : 0;
  const compared = useMemo(() => {
    if (phase !== "review") return null;
    const order = [...arrivals(journey.bestStations, journey.homes)].sort((a, b) => a[1] - b[1]).map(([id]) => id);
    return { best: journey.bestStations, yours: trip.way, order, same: trip.way.join() === journey.bestStations.join() };
  }, [phase, journey, trip]);
  const scene: MapScene = {
    names, waiting: phase === "play" ? waiting.filter((id) => known || told.has(id)) : NOBODY,
    home: [...lanterns.keys()], late: new Set([...lanterns].filter(([, good]) => !good).map(([id]) => id)),
    dusk: finale ? 1 : duskAt(journey.budget - trip.used), driven: trip.way, planned, thought: thinking, target: playing ? aim ?? target?.id ?? (news?.kind === "told" ? news.id : null) : null,
    compared, welcome, feast: finale ? trip.at : null,
  };

  const days = clockTime(journey.budget).daysBefore;
  const info: Info = (() => {
    const going = (id: StationId, halves: number, arrival: number, hint?: string): Info => ({ kind: "plan", title: names.has(id) ? nameOf(id) : x.unknown, note: x.there(halves, clockAt(arrival, journey.budget)), warning: arrival > journey.budget ? x.tooLate : undefined, hint });
    if (thinking && (rolling || aim !== trip.at)) {
      const halves = rolling ? lineTimeTo(trip.at, from) + timeBetween(from, aim) : timeBetween(trip.at, aim);
      return going(aim, halves, trip.used + halves, held ? x.tapToGo : undefined);
    }
    if (asking) return { kind: "ask", title: x.where(nameOf(asking)), button: x.show, ready: !rolling, onAsk };
    if (news?.kind === "home") return { kind: "fact", title: nameOf(news.id), note: FACTS[locale][news.id], late: lanterns.get(news.id) === false };
    if (target) return going(target.id, target.halves, target.arrival);
    if (thinking) return { kind: "plan", title: nameOf(trip.at), note: x.here };
    if (news?.kind === "told") return { kind: "note", note: x.asked(nameOf(news.id)) };
    if (news?.kind === "place" && !late) return { kind: "plan", title: nameOf(news.id), note: x.nobody };
    if (late) return { kind: "note", note: difficulty === "easy" ? x.afterEight : x.afterEightShown };
    return { kind: "goal", title: x.goal(journey.homes.length), note: index && days ? x.dayBefore(days) : (coarse ? x.hint : x.hintMouse)[difficulty] };
  })();

  const good = inTime(trip), everybody = good === journey.homes.length, last = index + 1 >= journeys.length, clock = clockAt(Math.max(0, ...trip.home.values()), journey.budget);
  const gained = log.marks.slice(-journey.homes.length).reduce((sum, mark) => sum + mark.points, 0);
  const newYear = feastOf("lunar", new Date())[1].getFullYear();
  return (
    <div className={cn("dark text-foreground", styles.stage)}>
      <div className={styles.bar}>
        <GameTopBar title={t("games.journey-home.name")} onExit={log.complete ? log.finish : handlers.onExit} leave={log.complete ? undefined : log.leave}>
          <RoundPill current={index + 1} total={journeys.length} />
          <span className="contents [@media(max-height:499px)]:hidden"><StreakPill value={log.streak} /></span>
          {!practice && <ScorePill value={log.score} />}
        </GameTopBar>
        <ProgressBar value={log.marks.length / total} />
      </div>
      <div className={styles.time}><Timeline key={index} budget={journey.budget} used={trip.used} plan={plan} locale={locale} handle={timeline} /></div>
      <JourneyMap
        scene={scene} locale={locale} playing={playing} still={still} focusable={focused}
        labelOf={(id) => `${x.station(names.has(id) ? nameOf(id) : x.unknown, timeBetween(trip.at, id))}${scene.waiting.includes(id) ? `, ${x.livesHere}` : ""}`}
        onView={onView} onAim={onAim} onGo={go} trainRef={trainRef} buttonsRef={buttonsRef}
      >
        <Zodiac year={newYear} className={styles.animal} />
        {finale && <p className={cn(styles.wish, "font-display font-bold")}><span>{x.happy}</span> <span>{yearOfThe(newYear, locale)}</span></p>}
      </JourneyMap>
      <div className={styles.side}>
        <InfoLine info={info} />
        <div className={styles.row}><Passengers key={index} trip={trip} looks={looks} selected={asking} locale={locale} onPick={onPassenger} disabled={!playing} /></div>
        <p className="sr-only" role="status">{news?.kind === "home" ? `${(lanterns.get(news.id) ? x.homeAt : x.homeLate)(nameOf(news.id), clockAt(trip.home.get(news.id) ?? 0, journey.budget))}. ${FACTS[locale][news.id]}` : ""}</p>
        {phase === "review" && (
          <div className={styles.dock}>
            <AnswerDock
              key={index} className="mx-0 sm:mb-0" good={everybody} last={last} onNext={next} nextLabel={last ? undefined : x.next} points={practice ? undefined : gained}
              title={everybody ? (journey.homes.length === 1 ? x.oneHome(clock) : x.allHome(clock)) : good ? x.someLate(good, journey.homes.length) : x.allLate}
            >
              {trip.used <= journey.best
                ? <p className="flex items-center gap-2 font-semibold text-foreground"><Sample />{x.perfect(journey.best)}</p>
                : <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-foreground"><span className="flex items-center gap-2"><Sample />{x.best}: {x.hours(journey.best)}</span><span className="flex items-center gap-2"><Sample yours />{x.yours}: {x.hours(trip.used)}</span></p>}
            </AnswerDock>
          </div>
        )}
      </div>
    </div>
  );
}

/** How a way is drawn on the map. */
function Sample({ yours }: { yours?: boolean }) {
  return <svg viewBox="0 0 26 10" className="h-2.5 w-[26px] shrink-0" aria-hidden><path d="M3 5h20" stroke={yours ? "#fffaf0" : "#4a100d"} strokeWidth="9" strokeLinecap="round" /><path d="M3 5h20" stroke={yours ? "#1f3a8a" : "#ffd564"} strokeWidth="5.5" strokeLinecap="round" strokeDasharray={yours ? "0 6.6" : undefined} /></svg>;
}
