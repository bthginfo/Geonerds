"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { useReducedMotion } from "framer-motion";
import { Coins, Flag, Heart, Newspaper } from "lucide-react";
import { AnswerDock } from "@/components/game/answer-dock";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ScorePill } from "@/components/game/hud";
import type { ReviewItem } from "@/components/game/review";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { countryName } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { newRunSeed } from "@/lib/random";
import { subregionLabel } from "@/lib/regions";
import { sound } from "@/lib/sound";
import { cn, pickOne } from "@/lib/utils";
import { ChallengePanel } from "./challenge-panel";
import { Crest, type CrestId } from "./crest";
import {
  MAX_HEARTS, NEUTRAL, PLAYER, REGION_BONUS, answer, buy, chooseEvent, countriesOf, endTurn, fiftyFifty, goalCount, heldRegions, incomeFor, newCampaign, proceed, startAttack, targetsOf,
  type Campaign, type Move, type Perk, type Step,
} from "./engine";
import { MapBoard, type BoardHandle } from "./map-board";
import { countryOf, empireMap, incomeOf, type MapId } from "./maps";
import { OrdersPanel, useReport } from "./orders-panel";
import { PLAYER_COLOR, RIVAL_LOOK } from "./palette";
import { SetupPanel } from "./setup-panel";
import { loadSave, storeCampaign, type EmpireSave } from "./storage";

const NO_CODES: string[] = [];

/** A well-known country with several ways to expand. */
function randomHome(map: MapId): string {
  const { countries, links } = empireMap(map);
  const known = countries.filter((code) => countryOf(code).difficulty <= 2);
  const open = known.filter((code) => links[code].length >= 3);
  return pickOne(open.length >= 4 ? open : known);
}

export function WorldEmpireGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const { resolvedTheme } = useTheme();
  const reducedMotion = useReducedMotion() ?? false;
  const { practice, difficulty } = handlers;

  const [save] = useState<EmpireSave>(loadSave);
  const [mapId, setMapId] = useState<MapId>(() => (Object.keys(save.slots)[0] as MapId | undefined) ?? "europe");
  const [home, setHome] = useState(() => randomHome(mapId));
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  /** Owners as shown on the map; follows the campaign once a move has been played. */
  const [board, setBoard] = useState<Record<string, number> | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [report, setReport] = useState<Move[] | null>(null);
  const [moving, setMoving] = useState<Move[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [unsaved, setUnsaved] = useState(false);

  const boardRef = useRef<BoardHandle>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  /** Newest campaign, ahead of rendering, so that a late timer or double tap can't act on an old one. */
  const latest = useRef<Campaign | null>(null);
  const finished = useRef(false);
  const alive = useRef(true);
  const session = useRef({ startedAt: 0, correct: 0, total: 0, streak: 0, best: 0, hits: [] as string[], review: [] as ReviewItem[] });
  const [tally, setTally] = useState({ correct: 0, total: 0 });
  /** Campaign score when this session began; only the difference counts. */
  const [scoreBefore, setScoreBefore] = useState(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const name = useCallback((code: string) => countryName(countryOf(code), locale), [locale]);
  const rivalName = useCallback((c: Campaign, by: number) => t(`worldempire.rival.${c.rivals[by - 1].id}`), [t]);
  const describe = useReport(campaign);

  const keep = useCallback((c: Campaign) => { if (!practice) setUnsaved(!storeCampaign(c)); }, [practice]);
  /** Applies a campaign step that needs no map animation. */
  function commit(next: Campaign) {
    latest.current = next;
    keep(next);
    setCampaign(next);
    setBoard(next.owner);
  }
  /** Plays the moves on the map first, then shows the new state. The save is written right away. */
  async function play(step: Step, before?: () => void) {
    if (lock.current) return;
    lock.current = true;
    latest.current = step.campaign;
    setBusy(true);
    keep(step.campaign);
    before?.();
    await boardRef.current?.play(step.moves);
    if (!alive.current) return;
    lock.current = false;
    setBusy(false);
    setMoving(null);
    setBoard(step.campaign.owner);
    setCampaign(step.campaign);
    const { phase, challenge } = step.campaign;
    if (phase === "won" || phase === "lost") {
      sound[phase === "won" ? "finish" : "wrong"]();
      if (phase === "won" && !reducedMotion) void import("canvas-confetti").then(({ default: confetti }) => confetti({ particleCount: 140, spread: 100, origin: { y: 0.35 }, zIndex: 60, disableForReducedMotion: true })).catch(() => undefined);
    } else if (challenge?.kind === "defend") haptic.error();
  }

  function begin(c: Campaign) {
    session.current = { startedAt: Date.now(), correct: 0, total: 0, streak: 0, best: 0, hits: [], review: [] };
    setTally({ correct: 0, total: 0 });
    setScoreBefore(c.stats.score);
    setNotice(null);
    setReport(null);
    setSelected(null);
    commit(c);
  }

  const owner = useMemo(() => board ?? Object.fromEntries(empireMap(mapId).countries.map((code) => [code, code === home ? PLAYER : NEUTRAL])), [board, mapId, home]);
  const targets = useMemo(() => (campaign ? targetsOf(campaign) : []), [campaign]);
  const front = useMemo(() => {
    if (!campaign) return NO_CODES;
    const { links } = empireMap(campaign.map);
    const own = countriesOf(campaign, PLAYER);
    const edge = own.filter((code) => links[code].some((other) => campaign.owner[other] !== PLAYER));
    return [...edge, ...targetsOf(campaign).map((target) => target.cca3)];
  }, [campaign]);

  // Camera: contested countries during a challenge, otherwise the player's empire.
  const challenge = campaign?.challenge ?? null;
  const event = campaign?.event ?? null;
  const cameraKey = !campaign ? "" : challenge ? `c:${challenge.kind}:${challenge.target}:${campaign.stats.claimed}` : campaign.phase === "orders" ? `t:${campaign.turn}` : campaign.phase;
  const frontRef = useRef(front);
  useEffect(() => { frontRef.current = front; }, [front]);
  useEffect(() => {
    if (!cameraKey) return;
    // After layout, so that the panel's new height counts.
    const handle = requestAnimationFrame(() => boardRef.current?.focus(challenge ? [challenge.target, ...(challenge.from ? [challenge.from] : [])] : event?.country ? [event.country] : frontRef.current));
    return () => cancelAnimationFrame(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cameraKey stands for the challenge
  }, [cameraKey]);

  const onAnswer = (option: number) => {
    if (!campaign || lock.current || campaign !== latest.current) return;
    const next = answer(campaign, option);
    if (next === campaign) return;
    const question = next.challenge!.questions[next.challenge!.index];
    const right = option === question.correct;
    const s = session.current;
    s.total++;
    const label = (code: string) => (question.type === "capital" ? capitalLabel(countryOf(code), locale) : name(code));
    const target = question.options[question.correct];
    const place = countryOf(question.country).latlng;
    s.review.push({
      key: `${question.key}-${s.total}`, good: right, answer: label(target), flag: countryOf(target).flag,
      subject: t(`worldempire.r.${question.type}`, { country: name(question.country) }), ...(place ? { at: place } : {}),
      ...(right ? {} : { picked: label(question.options[option]) }),
    });
    if (right) {
      s.correct++;
      s.streak++;
      s.best = Math.max(s.best, s.streak);
      s.hits.push(question.country);
      if (question.type === "location" || question.type === "borders") s.hits.push(question.options[question.correct]);
      sound.correct();
      haptic.success();
    } else {
      s.streak = 0;
      sound.wrong();
      haptic.error();
    }
    setTally({ correct: s.correct, total: s.total });
    commit(next);
  };

  const onContinue = () => {
    if (!campaign?.challenge || lock.current || campaign !== latest.current) return;
    const { kind, target, picked, questions, index } = campaign.challenge;
    const step = proceed(campaign);
    if (step.campaign.challenge && step.campaign.challenge.target === target && step.moves.length === 0) { commit(step.campaign); return; }
    const right = picked === questions[index].correct;
    const lines: string[] = [];
    if (kind === "attack" || kind === "envoy") lines.push(right ? t("worldempire.notice.claimed", { country: name(target), income: incomeOf(target) }) : t(kind === "attack" ? "worldempire.notice.repelled" : "worldempire.notice.envoyNo", { country: name(target) }));
    else if (kind === "wager") lines.push(t(right ? "worldempire.notice.wagerWon" : "worldempire.notice.wagerLost"));
    const known = new Set(heldRegions(campaign));
    for (const region of heldRegions(step.campaign)) if (!known.has(region)) lines.push(t("worldempire.notice.region", { region: subregionLabel(region, locale), n: REGION_BONUS }));
    step.campaign.rivals.forEach((rival, i) => { if (!rival.alive && campaign.rivals[i].alive) lines.push(t("worldempire.notice.eliminated", { empire: rivalName(campaign, i + 1) })); });
    void play(step, () => { setNotice(lines.join(" ") || null); setSelected(null); });
  };

  const onEndTurn = () => {
    if (!campaign || lock.current || campaign !== latest.current) return;
    const step = endTurn(campaign);
    void play(step, () => {
      setNotice(null);
      setSelected(null);
      setReport(step.moves);
      setMoving(step.moves);
      boardRef.current?.focus(frontRef.current);
    });
  };

  function finish() {
    if (finished.current || !campaign) return;
    finished.current = true;
    const s = session.current;
    handlers.onFinish({
      score: practice ? 0 : Math.max(0, campaign.stats.score - scoreBefore),
      correct: s.correct, total: Math.max(1, s.total), bestStreak: s.best,
      durationMs: Math.min(86_000_000, Math.max(500, Date.now() - s.startedAt)),
      countryHits: s.hits, mode: campaign.map, difficulty: campaign.difficulty,
      review: s.review,
      wrap: { ...(phase === "won" || phase === "lost" ? { title: t(`worldempire.end.${phase}`) } : {}), detail: t("worldempire.end.line", { held: countriesOf(campaign, PLAYER).length, goal, turn: campaign.turn }) },
    });
  }
  function leave() {
    if (!campaign || practice || tally.total === 0) handlers.onExit();
    else if (campaign.phase === "won" || campaign.phase === "lost") finish();
    else setPaused(true);
  }

  const pickOnMap = (code: string) => {
    if (busy) return;
    if (!campaign) { if (!save.slots[mapId] || practice) { setHome(code); sound.tick(); } return; }
    if (campaign.phase === "orders") { setSelected(code === selected ? null : code); haptic.tap(); }
  };

  const phase = campaign?.phase ?? "setup";
  const over = !moving && (phase === "won" || phase === "lost");
  const openQuestion = challenge && challenge.picked === null ? challenge.questions[challenge.index].type : null;
  const arrow = challenge && !busy ? { from: challenge.from, to: challenge.target, by: challenge.kind === "defend" ? challenge.by : PLAYER } : null;
  const goal = goalCount(campaign?.map ?? mapId);
  const empires = campaign ? [PLAYER, ...campaign.rivals.map((_, i) => i + 1)].map((by) => ({ by, id: (by ? campaign.rivals[by - 1].id : "player") as CrestId, held: Object.values(owner).filter((o) => o === by).length })) : [];
  const held = empires[0]?.held ?? 0;
  const marked = challenge?.target ?? selected ?? (campaign?.event?.country ?? null);

  return (
    <div className="flex h-dvh min-h-[560px] flex-col">
      <GameTopBar title={t("games.world-empire.name")} onExit={leave}>
        {campaign && <span className="grid min-h-7 place-items-center rounded-full bg-muted px-2.5 text-[13px] font-bold tabular-nums sm:min-h-8 sm:text-sm">{t("worldempire.status.turn", { n: campaign.turn })}</span>}
        {campaign && !practice && <ScorePill value={campaign.stats.score - scoreBefore} />}
      </GameTopBar>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <MapBoard
          ref={boardRef} key={campaign ? "campaign" : "setup"} mapId={campaign?.map ?? mapId} owner={owner} rivals={campaign?.rivals ?? []} home={campaign?.home ?? home}
          targets={phase === "orders" && !busy ? targets : []} shields={campaign?.shields ?? NO_CODES} selected={campaign ? marked : null} label={campaign && marked ? name(marked) : null} arrow={arrow}
          fogged={openQuestion === "outline" || openQuestion === "location"} dark={resolvedTheme === "dark"} reducedMotion={reducedMotion} front={front} controls={Boolean(campaign)} panelRef={panelRef} onPick={pickOnMap}
        />

        {campaign && (
          <div className="pointer-events-none absolute inset-x-2 top-2 z-10 lg:right-[432px]">
            <div className="flex items-center gap-3.5 rounded-2xl bg-card/95 px-3.5 py-2 shadow-[0_4px_16px_-6px_oklch(0.2_0.04_250/.45)]">
              <span role="img" aria-label={t("worldempire.status.hearts", { n: campaign.hearts, max: MAX_HEARTS })} className="flex shrink-0 gap-0.5">
                {Array.from({ length: MAX_HEARTS }, (_, i) => <Heart key={i} aria-hidden className={cn("h-[18px] w-[18px]", i < campaign.hearts ? "fill-danger text-danger" : "text-muted-foreground/40")} />)}
              </span>
              <span role="img" aria-label={t("worldempire.status.gold", { n: campaign.gold, income: incomeFor(campaign) })} className="flex shrink-0 items-center gap-1 text-[15px] font-bold tabular-nums">
                <Coins className="h-[18px] w-[18px] text-amber-600 dark:text-amber-400" aria-hidden />{campaign.gold}<span className="text-[13px] font-semibold text-muted-foreground">+{incomeFor(campaign)}</span>
              </span>
              <span className="flex min-w-0 flex-1 items-center justify-end gap-2 text-[15px] font-bold tabular-nums" aria-label={t("worldempire.status.share", { held, goal })} role="img">
                <span className="hidden h-2 min-w-0 max-w-40 flex-1 overflow-hidden rounded-full bg-muted min-[380px]:block"><span className="block h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.min(100, (held / goal) * 100)}%` }} /></span>
                <span className="flex items-center gap-1"><Flag className="h-4 w-4 text-primary" aria-hidden /><span>{held}<span className="text-muted-foreground">/{goal}</span></span></span>
              </span>
            </div>
            <div aria-hidden className="mt-1.5 flex h-6 items-center gap-1">
              {empires.filter((entry) => entry.held > 0).map(({ by, id, held: count }) => (
                <span key={id} className="flex h-6 min-w-[44px] items-center gap-1 rounded-full border border-black/25 bg-card/95 pr-1.5 text-[13px] font-bold tabular-nums shadow transition-[flex-grow] duration-500 dark:border-white/20" style={{ flexGrow: count, borderBottomWidth: 3, borderBottomColor: by ? RIVAL_LOOK[id as keyof typeof RIVAL_LOOK].light : PLAYER_COLOR.light }}>
                  <Crest id={id} className="h-5 w-5" />{count}
                </span>
              ))}
            </div>
          </div>
        )}

        {!over && <div ref={panelRef} className={cn(
          "absolute inset-x-0 bottom-0 z-20 mx-auto flex max-h-[68%] w-full max-w-xl flex-col rounded-t-3xl border border-b-0 border-border/70 bg-card px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3.5 shadow-2xl",
          "lg:bottom-4 lg:left-auto lg:right-4 lg:mx-0 lg:max-h-[calc(100%-2rem)] lg:w-[400px] lg:rounded-3xl lg:border-b lg:pb-4",
          phase === "orders" && !busy && "h-[max(43%,320px)] lg:h-[min(620px,calc(100%-2rem))]", phase === "setup" && "max-h-[74%]", challenge && !moving && "max-h-[78%]",
        )}>
          {phase === "setup" && (
            <SetupPanel mapId={mapId} home={home} save={save} practice={practice}
              onMap={(id) => { setMapId(id); setHome(randomHome(id)); }} onHome={setHome} onRandom={() => setHome(randomHome(mapId))}
              onStart={() => begin(newCampaign({ map: mapId, home, difficulty, seed: handlers.seed ?? newRunSeed() }))}
              onResume={() => { const slot = save.slots[mapId]; if (slot) begin(slot); }} />
          )}

          {campaign && moving && (
            <div role="status">
              <h2 className="font-display text-xl font-bold">{t("worldempire.rivals.moving")}</h2>
              <ul className="mt-2 space-y-1.5 text-[15px] leading-snug text-muted-foreground">
                {moving.length ? moving.slice(0, 7).map((move, i) => (
                  <li key={i} className="flex items-center gap-2"><Crest id={campaign.rivals[move.by - 1].id} className="h-5 w-5" /><span className={cn(move.previous === PLAYER && "font-semibold text-foreground")}>{describe(move)}</span></li>
                )) : <li>{t("worldempire.rivals.quiet")}</li>}
              </ul>
            </div>
          )}

          {campaign && !moving && challenge && <div className="-mx-1 min-h-0 overflow-y-auto overscroll-contain p-1"><ChallengePanel campaign={campaign} busy={busy} onAnswer={onAnswer} onFifty={() => commit(fiftyFifty(campaign))} onContinue={onContinue} /></div>}

          {campaign && !moving && phase === "orders" && (
            <OrdersPanel campaign={campaign} selected={selected} report={report} notice={notice ?? (unsaved ? t("worldempire.notice.unsaved") : null)} busy={busy}
              onSelect={(code) => { setSelected(code); if (code) boardRef.current?.focus([code, ...empireMap(campaign.map).links[code].filter((other) => campaign.owner[other] === PLAYER).slice(0, 2)]); }}
              onChallenge={(code) => { setNotice(null); commit(startAttack(campaign, code)); }}
              onBuy={(perk: Perk, country) => { commit(buy(campaign, perk, country)); setNotice(null); sound.tick(); haptic.tap(); }}
              onEndTurn={onEndTurn} />
          )}

          {campaign && !moving && phase === "event" && campaign.event && <EventPanel campaign={campaign} onChoose={(choice) => { setNotice(null); commit(chooseEvent(campaign, choice)); }} />}
        </div>}

        {campaign && over && (
          <div ref={panelRef} className="absolute inset-x-0 bottom-0 z-20 mx-auto w-full max-w-xl lg:bottom-4 lg:left-auto lg:right-4 lg:w-[400px]">
            <AnswerDock className="mx-0" good={phase === "won"} last onNext={finish} title={t(`worldempire.end.${phase}`)} answer={t("worldempire.end.score", { n: campaign.stats.claimed, defended: campaign.stats.defended })}>
              <p>{t(`worldempire.end.${campaign.reason}`, { held, turns: campaign.turn, empire: t(`worldempire.rival.${leader(campaign).id}`) })}</p>
            </AnswerDock>
          </div>
        )}
      </div>

      <Modal game="world-empire" open={paused} onClose={() => setPaused(false)} title={t("worldempire.pause.title")}>
        <p className="text-[15px] leading-relaxed">{t("worldempire.pause.text", tally)}</p>
        <div className="mt-5 flex flex-col gap-2">
          <Button onClick={() => { setPaused(false); finish(); }}>{t("worldempire.pause.leave")}</Button>
          <Button variant="secondary" onClick={() => setPaused(false)}>{t("worldempire.pause.stay")}</Button>
        </div>
      </Modal>
    </div>
  );
}

/** The rival with the most countries. */
function leader(c: Campaign) {
  return c.rivals.reduce((best, rival, i) => { const n = countriesOf(c, i + 1).length; return n > best.n ? { rival, n } : best; }, { rival: c.rivals[0], n: -1 }).rival;
}

function EventPanel({ campaign, onChoose }: { campaign: Campaign; onChoose: (choice: 0 | 1) => void }) {
  const { t, locale } = useT();
  const event = campaign.event!;
  const vars = { country: event.country ? countryName(countryOf(event.country), locale) : "", empire: event.rival ? t(`worldempire.rival.${campaign.rivals[event.rival - 1].id}`) : "" };
  return (
    <div className="-mx-1 min-h-0 overflow-y-auto p-1">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/12 text-primary"><Newspaper className="h-5 w-5" aria-label={t("worldempire.event.title")} /></span>
        <h2 className="min-w-0 text-balance font-display text-2xl font-bold leading-tight">{t(`worldempire.event.${event.id}`, vars)}</h2>
      </div>
      <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{t(`worldempire.event.${event.id}.text`, vars)}</p>
      <div className="mt-4 grid gap-2">
        {([0, 1] as const).map((choice) => (
          <Button key={choice} variant={choice ? "secondary" : "primary"} className="w-full" disabled={event.id === "harvest" && choice === 1 && campaign.hearts >= MAX_HEARTS} onClick={() => onChoose(choice)}>{t(`worldempire.event.${event.id}.${choice}`, vars)}</Button>
        ))}
      </div>
    </div>
  );
}
