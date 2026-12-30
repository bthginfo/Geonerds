"use client";

import { Suspense, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { AnswerMode, Difficulty, GameId, RunResult } from "@/lib/types";
import { getGame } from "@/games/registry";
import { useT } from "@/i18n/I18nProvider";
import { scoreStore } from "@/lib/leaderboard/local";
import { playedBefore } from "@/lib/known-game";
import { apiStartRun } from "@/lib/online";
import { submitScore } from "@/lib/score-outbox";
import { useAuth } from "@/store/auth";
import { useDex } from "@/store/dex";
import { dexStateOf } from "@/lib/dex-state";
import { levelFromXp } from "@/lib/level";
import { earnedIds } from "@/lib/badges";
import { ResultScreen, type ResultWrap } from "./result-screen";
import { SetupScreen } from "./setup-screen";
import { defaultSetup, isPuzzle, readSetup, writeSetup, type SetupValues } from "./setup-memory";
import type { ReviewItem } from "./review";
import { gameStyle } from "@/games/look";
import { dailyStreak } from "@/games/puzzle-kit";
import { readRecent, rememberAnswers, type Recent } from "@/games/recent";
import { useProgression } from "@/store/progression";
import { newRunSeed } from "@/lib/random";
import type { GeoChallenge } from "@/lib/challenges";
import { apiGeoChallenge, apiStartGeoChallenge, apiSubmitGeoChallengeAttempt } from "@/lib/challenge-online";
import { AuthForm } from "@/components/account/auth-form";
import { ChallengeStart, ChallengeUnavailable } from "@/components/challenges/challenge-start";
import { challengeAttemptStorageKey, challengePlayBlock, readSavedAttempt, writeSavedAttempt, type SavedChallengeAttempt } from "@/components/challenges/challenge-ui";
import { notifyChallengeMutation } from "@/hooks/use-challenge-notifications";
import { GameHelpProvider } from "./game-help";
import { trackPlay } from "@/lib/play-stats-client";

export interface PlayResult {
  score: number;
  correct: number;
  total: number;
  bestStreak: number;
  durationMs: number;
  mode?: string;
  /** Set when the run used another difficulty than the one selected now, e.g. a resumed campaign. */
  difficulty?: Difficulty;
  /** Optional per-question correctness (used by the Daily Challenge share grid). */
  marks?: boolean[];
  /** cca3 codes of countries answered correctly this run (feeds the collection). */
  countryHits?: string[];
  /** Every question of the run, for the list on the result screen. */
  review?: ReviewItem[];
  /** The game's own closing words and share text. */
  wrap?: ResultWrap;
}

export interface PlayHandlers {
  difficulty: Difficulty;
  mode: AnswerMode;
  /** Number of rounds; 0 means "all available". */
  roundCount: number;
  /** Whether the optional countdown timer is enabled. */
  timed: boolean;
  /** Game-specific variant id (e.g. flag scope); "" if none. */
  variant: string;
  /** Optional regional constraint supplied by a parent campaign. */
  scope?: string;
  /** Practice/learn mode: no points, no lives, run through everything; nothing is saved. */
  practice: boolean;
  /** Fresh for normal runs; identical for both sides of an online challenge. */
  seed?: string;
  /** Questions of earlier runs, to ask new ones first. Never set in duels. */
  recent?: Recent;
  /** A locked, single-attempt run: games must not offer internal replay. */
  challenge?: boolean;
  onFinish: (r: PlayResult) => void;
  onExit: () => void;
}

type Phase = "setup" | "playing" | "result";

/** Whether a game was played before is read anew with every render. */
const neverChanges = () => () => undefined;

interface GameShellProps {
  gameId: GameId;
  children: (h: PlayHandlers) => React.ReactNode;
}

export function GameShell(props: GameShellProps) {
  return <Suspense fallback={<StartPreview gameId={props.gameId} />}><GameShellRoute {...props} /></Suspense>;
}

function GameShellRoute(props: GameShellProps) {
  const params = useSearchParams();
  const viewerId = useAuth((state) => state.user?.id ?? "guest");
  const isChallenge = params.has("challenge");
  const challengeId = params.get("challenge");
  const directParam = getGame(props.gameId)?.directParam;
  return <GameShellContent key={`${props.gameId}:${isChallenge ? `${challengeId}:${viewerId}` : "normal"}`} {...props} challengeId={challengeId} isChallenge={isChallenge} direct={!isChallenge && Boolean(directParam && params.get(directParam))} />;
}

function GameShellContent({
  gameId,
  children,
  challengeId,
  isChallenge,
  direct,
}: GameShellProps & { challengeId: string | null; isChallenge: boolean; direct: boolean }) {
  const config = getGame(gameId);
  const { user, loaded, configured } = useAuth();
  const [phase, setPhase] = useState<Phase>("setup");
  /** Waiting to go straight into the game, until it is known who plays. */
  const [entering, setEntering] = useState(direct);
  const [setup, setSetup] = useState<SetupValues>(() => defaultSetup(config));
  const { difficulty, mode, roundCount, timed } = setup;
  const [practice, setPractice] = useState<boolean>(false);
  const [streak, setStreak] = useState(0);
  const [recent, setRecent] = useState<Recent>();
  /** Practising mistakes: only these questions of the run just played. */
  const [only, setOnly] = useState<ReadonlySet<string>>();
  const [review, setReview] = useState<ReviewItem[]>([]);
  const [wrap, setWrap] = useState<ResultWrap>();
  const [runKey, setRunKey] = useState(0);
  /** Variant of the current run; practising mistakes repeats the board of the run just played. */
  const [runVariant, setRunVariant] = useState(() => defaultSetup(config).variant);
  const [seed, setSeed] = useState<string>();
  const [result, setResult] = useState<RunResult | null>(null);
  const [isRecord, setIsRecord] = useState(false);
  const [newBadges, setNewBadges] = useState<string[]>([]);
  const [newCountries, setNewCountries] = useState<{ discovered: string[]; researched: string[]; unlocked: string[]; mastered: string[] }>({ discovered: [], researched: [], unlocked: [], mastered: [] });
  const [levelUp, setLevelUp] = useState<number | null>(null);
  /** Best score and total points before this run. */
  const [before, setBefore] = useState<{ best: number; xp: number } | null>(null);
  const [bestScore, setBestScore] = useState(0);
  const played = useSyncExternalStore(neverChanges, () => playedBefore(gameId), () => false);
  const [challenge, setChallenge] = useState<GeoChallenge | null>(null);
  const [challengeLoading, setChallengeLoading] = useState(isChallenge);
  const [challengeFailure, setChallengeFailure] = useState<string>();
  const [starting, setStarting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<"sending" | "saved" | "error">("sending");
  const [submitError, setSubmitError] = useState<string>();
  const finishGuard = useRef(false);
  const progressGuard = useRef(false);
  const runTicket = useRef<{ userId: string; ticket: Promise<string | undefined> } | null>(null);
  const startLock = useRef(false);
  const activeRunKey = useRef(0);
  const submitLock = useRef(false);
  const attemptToken = useRef<string | undefined>(undefined);
  const completedAttempt = useRef<SavedChallengeAttempt | null>(null);
  const storageKey = challenge && challengeId ? challengeAttemptStorageKey(challenge, user?.id) : null;
  const authorizedGuest = Boolean(!user && challenge?.viewerIsGuest && challenge.viewerRole === "opponent" && challenge.viewerKey);
  const authorizedParticipant = Boolean((user && challenge?.viewerRole !== "visitor") || authorizedGuest);

  useEffect(() => {
    if (!isChallenge || !loaded) return;
    if (!configured || !challengeId) {
      setChallengeFailure(!configured ? "not_configured" : "not_found");
      setChallengeLoading(false);
      return;
    }
    let cancelled = false;
    setChallengeLoading(true);
    setChallengeFailure(undefined);
    void apiGeoChallenge(challengeId).then(async (response) => {
      if (cancelled) return;
      const record = response.challenge;
      if (!response.configured || !record) {
        setChallengeFailure(!response.configured ? "not_configured" : response.error ?? "not_found");
        if (response.error === "unauthorized") await useAuth.getState().refresh();
        return;
      }
      const block = challengePlayBlock(record, gameId);
      setChallenge(record);
      if (record.viewerRole === "visitor" || (!user && (!record.viewerIsGuest || record.viewerRole !== "opponent" || !record.viewerKey))) {
        setChallengeFailure(!user && record.invitationType === "link" ? "not_active" : "not_participant");
        return;
      }
      if (block === "wrong_game") { setChallengeFailure(block); return; }
      const key = challengeAttemptStorageKey(record, user?.id);
      const saved = key ? readSavedAttempt(key) : null;
      if (saved?.run && saved.run.gameId === gameId && saved.run.difficulty === record.difficulty && saved.run.mode === record.mode && ["active", "resolved", "expired"].includes(record.status)) {
        completedAttempt.current = saved;
        attemptToken.current = saved.attemptToken;
        finishGuard.current = true;
        setResult(saved.run);
        setPhase("result");
        setSubmitStatus(record.viewerAttempted ? "saved" : "error");
        setSubmitError(record.viewerAttempted ? undefined : "submission_pending");
        if (!saved.localSaved) void saveProgress(saved.run, { countryHits: saved.countryHits ?? [] }, key);
        return;
      }
      if (block) setChallengeFailure(block);
    }).catch(() => { if (!cancelled) setChallengeFailure("network_error"); }).finally(() => { if (!cancelled) setChallengeLoading(false); });
    return () => { cancelled = true; };
    // The run itself does not retrigger this fetch, so a started in-page attempt stays mounted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isChallenge, challengeId, gameId, loaded, configured, user?.id]);

  useEffect(() => {
    if (!isChallenge || !challengeId || phase !== "result" || submitStatus !== "saved" || challenge?.status !== "active") return;
    let cancelled = false;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const latest = await apiGeoChallenge(challengeId);
        if (!cancelled && latest.challenge) setChallenge(latest.challenge);
        if (latest.error === "unauthorized") await useAuth.getState().refresh();
      } catch { /* A saved attempt stays saved when a comparison refresh fails. */ }
    };
    const timer = window.setInterval(() => void refresh(), 30_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => { cancelled = true; clearInterval(timer); document.removeEventListener("visibilitychange", refresh); window.removeEventListener("focus", refresh); };
  }, [isChallenge, challengeId, phase, submitStatus, challenge?.status]);

  useEffect(() => {
    let active = true;
    void scoreStore.bestScore(gameId).then((best) => { if (active) setBestScore(best); }).catch(() => undefined);
    setStreak(dailyStreak(gameId));
    // Back on the start screen: last choices, and the endless mode once today's puzzle is solved.
    if (phase === "setup" && config) setSetup(readSetup(config));
    return () => { active = false; };
  }, [gameId, phase, config]);

  // From here on `played` decides whether the game is introduced.
  useEffect(() => { delete document.documentElement.dataset.known; }, []);

  // The description under the setup screen would only distract during a game.
  useEffect(() => {
    const root = document.documentElement;
    if (phase === "setup") delete root.dataset.playing; else root.dataset.playing = "true";
    // Each phase replaces the page, so start at its top (long boards left the score off-screen).
    if (phase !== "setup") window.scrollTo({ top: 0, behavior: "instant" });
    return () => { delete root.dataset.playing; };
  }, [phase]);

  const enter = useEffectEvent(() => { setEntering(false); startPlaying(false); });
  useEffect(() => { if (entering && loaded) enter(); }, [entering, loaded]);

  if (!config) return null;

  async function handleFinish(r: PlayResult) {
    if (finishGuard.current) return;
    finishGuard.current = true;
    if (!practice) trackPlay(gameId, "finish");
    setReview(r.review ?? []);
    setWrap(r.wrap);
    if (!isChallenge) rememberAnswers(gameId, r.review ?? []);
    const run: RunResult = {
      gameId,
      difficulty: challenge?.difficulty ?? r.difficulty ?? difficulty,
      mode: isChallenge ? challenge?.mode ?? mode : r.mode ?? mode,
      score: r.score,
      correct: r.correct,
      total: r.total,
      bestStreak: r.bestStreak,
      durationMs: r.durationMs,
      createdAt: Date.now(),
    };
    setResult(run);
    // Practice never counts: no XP, no badges, no leaderboard, no records.
    if (practice) {
      if (r.review?.length || r.wrap) setPhase("result"); else setPhase("setup");
      return;
    }
    if (isChallenge) setPhase("result");
    if (isChallenge && challengeId && attemptToken.current) {
      const saved: SavedChallengeAttempt = { attemptToken: attemptToken.current, run, countryHits: r.countryHits ?? [], localSaved: false };
      completedAttempt.current = saved;
      if (storageKey) writeSavedAttempt(storageKey, saved);
      void submitCompletedAttempt(saved);
    }
    await saveProgress(run, r);
  }

  async function saveProgress(run: RunResult, r: Pick<PlayResult, "countryHits">, recoveredStorageKey?: string | null) {
    if (progressGuard.current || (isChallenge && completedAttempt.current?.localSaved)) return;
    progressGuard.current = true;
    // Mark before any side effects. Submission retries never touch local progress.
    if (isChallenge && completedAttempt.current) {
      completedAttempt.current = { ...completedAttempt.current, localSaved: true };
      const key = recoveredStorageKey ?? storageKey;
      if (key) writeSavedAttempt(key, completedAttempt.current);
    }
    try {
    // Feed the country collection (Geo-Dex) — capture state before/after to show
    // which countries this run newly discovered or fully unlocked.
    const hits = r.countryHits ?? [];
    const dexBefore = useDex.getState().hits;
    const beforeState = new Map(
      [...new Set(hits)].map((cca3) => [cca3, dexStateOf(dexBefore[cca3])] as const)
    );
    if (hits.length) useDex.getState().record(gameId, hits);
    const dexAfter = useDex.getState().hits;
    const discovered: string[] = [];
    const researched: string[] = [];
    const unlockedCountries: string[] = [];
    const mastered: string[] = [];
    for (const [cca3, before] of beforeState) {
      const after = dexStateOf(dexAfter[cca3]);
      if (before === "locked" && after !== "locked") discovered.push(cca3);
      if (!["researched", "unlocked", "mastered"].includes(before) && ["researched", "unlocked", "mastered"].includes(after)) researched.push(cca3);
      if (!["unlocked", "mastered"].includes(before) && ["unlocked", "mastered"].includes(after)) unlockedCountries.push(cca3);
      if (before !== "mastered" && after === "mastered") mastered.push(cca3);
    }

    const prevBest = await scoreStore.bestScore(gameId);
    const allBefore = await scoreStore.allRuns();
    const progressionBefore = useProgression.getState();
    const totalBefore = progressionBefore.totalScore;
    setBefore({ best: prevBest, xp: totalBefore });
    const badgesBefore = earnedIds(allBefore, dexBefore, progressionBefore);
    await scoreStore.saveRun(run);
    const after = earnedIds(await scoreStore.allRuns(), dexAfter, useProgression.getState());
    const unlocked = [...after].filter((id) => !badgesBefore.has(id));
    const lvlBefore = levelFromXp(totalBefore).level;
    const lvlAfter = levelFromXp(totalBefore + run.score).level;
    // Submit to the global leaderboard when signed in (fire-and-forget).
    const player = useAuth.getState().user;
    if (!isChallenge && player && run.score > 0) {
      const held = runTicket.current?.userId === player.id ? runTicket.current.ticket : undefined;
      void Promise.resolve(held).then((ticket) => submitScore(player.id, run, ticket)).catch(() => undefined);
    }
    setResult(run);
    setIsRecord(run.score > 0 && run.score > prevBest);
    setNewBadges(unlocked);
    setNewCountries({ discovered, researched, unlocked: unlockedCountries, mastered });
    setLevelUp(lvlAfter > lvlBefore ? lvlAfter : null);
    setPhase("result");
    } catch {
      // A browser-storage failure must not erase the completed online attempt.
      setResult(run);
      setPhase("result");
    }
  }

  function startPlaying(practiceRun = practice, mistakes?: ReadonlySet<string>, change?: Partial<SetupValues>) {
    if (isChallenge || !config) return;
    const values = { ...setup, ...change };
    if (change) setSetup(values);
    finishGuard.current = false;
    progressGuard.current = false;
    setPractice(practiceRun);
    setOnly(mistakes);
    // The same seed and history deal the same questions, of which only the mistakes are asked.
    if (!mistakes) {
      setSeed(newRunSeed());
      setRecent(readRecent(gameId));
      // Practice on today's puzzle would give its answers away.
      setRunVariant(practiceRun && isPuzzle(config) ? "endless" : values.variant);
    }
    writeSetup(config, values);
    if (!practiceRun) trackPlay(gameId, "start");
    runTicket.current = !practiceRun && user ? { userId: user.id, ticket: apiStartRun(gameId) } : null;
    setIsRecord(false);
    setBefore(null);
    setNewBadges([]);
    setLevelUp(null);
    setNewCountries({ discovered: [], researched: [], unlocked: [], mastered: [] });
    activeRunKey.current++;
    setRunKey(activeRunKey.current);
    setPhase("playing");
  }

  async function startChallenge() {
    if (startLock.current || !challenge || !challengeId || !authorizedParticipant || challengePlayBlock(challenge, gameId)) return;
    startLock.current = true;
    setStarting(true);
    setChallengeFailure(undefined);
    try {
      const response = await apiStartGeoChallenge(challengeId);
      if (!response.ok || !response.attemptToken) {
        setChallengeFailure(response.error ?? "invalid_attempt");
        if (response.error === "unauthorized") await useAuth.getState().refresh();
        return;
      }
      attemptToken.current = response.attemptToken;
      completedAttempt.current = { attemptToken: response.attemptToken, localSaved: false };
      if (storageKey) writeSavedAttempt(storageKey, completedAttempt.current);
      notifyChallengeMutation();
      finishGuard.current = false;
      progressGuard.current = false;
      setSeed(challenge.seed ?? undefined);
      trackPlay(gameId, "start");
      activeRunKey.current++;
      setRunKey(activeRunKey.current);
      setPhase("playing");
    } catch { setChallengeFailure("network_error"); }
    finally { startLock.current = false; setStarting(false); }
  }

  async function submitCompletedAttempt(saved = completedAttempt.current) {
    if (submitLock.current || !saved?.run || !challengeId || !saved.attemptToken) return;
    submitLock.current = true;
    setSubmitStatus("sending");
    setSubmitError(undefined);
    try {
      const response = await apiSubmitGeoChallengeAttempt(challengeId, { ...saved.run, attemptToken: saved.attemptToken });
      if (response.ok) {
        if (response.challenge) setChallenge(response.challenge);
        setSubmitStatus("saved");
        notifyChallengeMutation();
      } else if (response.error === "already_submitted") {
        const latest = await apiGeoChallenge(challengeId);
        if (latest.challenge?.viewerAttempted) { setChallenge(latest.challenge); setSubmitStatus("saved"); }
        else { setSubmitStatus("error"); setSubmitError(response.error); }
      } else {
        setSubmitStatus("error");
        setSubmitError(response.error ?? "request_failed");
        if (response.error === "unauthorized") await useAuth.getState().refresh();
      }
    } catch { setSubmitStatus("error"); setSubmitError("network_error"); }
    finally { submitLock.current = false; }
  }

  if (entering || (isChallenge && (!loaded || challengeLoading))) return <ShellLoading />;
  if (isChallenge && (!configured || !authorizedParticipant || !challenge || (challengeFailure && phase !== "playing" && phase !== "result" && challengeFailure !== "network_error"))) {
    return <ChallengeUnavailable error={challengeFailure ?? (!configured ? "not_configured" : !authorizedParticipant ? "not_participant" : "not_found")} challengeId={challengeId}>{configured && !user && !authorizedGuest && <div className="mt-6 border-t border-border pt-5"><AuthForm /></div>}</ChallengeUnavailable>;
  }

  if (phase === "playing") {
    // A render prop receives event handlers; it does not invoke them while rendering.
    // eslint-disable-next-line react-hooks/refs
    const content = children({
          difficulty: challenge?.difficulty ?? difficulty,
          mode: challenge?.mode ?? mode,
          // Practice is untimed; the player still chooses how long it is.
          roundCount: isChallenge ? challenge!.rounds : practice && !config.countOptions ? 0 : roundCount,
          timed: isChallenge ? challenge!.timed : practice ? false : timed,
          variant: challenge?.variant ?? runVariant,
          scope: undefined,
          practice: isChallenge ? false : practice,
          seed,
          recent: isChallenge ? undefined : recent,
          challenge: isChallenge,
          onFinish: (run) => { if (activeRunKey.current === runKey) void handleFinish(run); },
          onExit: () => { if (activeRunKey.current !== runKey) return; setPhase("setup"); if (isChallenge) setChallengeFailure("already_started"); },
        });
    return <GameHelpProvider key={runKey} gameId={gameId} only={only} timed={isChallenge ? challenge!.timed : !practice && timed}><div className="game-scope play-ground flex flex-1 flex-col" style={gameStyle(gameId)}>{content}</div></GameHelpProvider>;
  }

  if (phase === "result" && result) {
    return (
      <ResultScreen
        result={result}
        isRecord={isRecord}
        before={before}
        practice={practice}
        review={review}
        newBadges={newBadges}
        newCountries={newCountries}
        levelUp={levelUp}
        wrap={wrap}
        // Today's board is solved: another round means the endless mode.
        onReplay={isChallenge ? undefined : () => startPlaying(practice, undefined, wrap?.daily && !practice ? { variant: "endless" } : undefined)}
        onMistakes={isChallenge || config.practiseMistakes === false ? undefined : (keys) => startPlaying(true, new Set(keys))}
        onSettings={isChallenge ? undefined : () => setPhase("setup")}
        challenge={isChallenge && challenge ? { challenge, status: submitStatus, error: submitError, onRetry: () => void submitCompletedAttempt() } : undefined}
      />
    );
  }


  if (isChallenge && challenge) {
    return <ChallengeStart config={config} challenge={challenge} busy={starting} blocked={Boolean(challengePlayBlock(challenge, gameId))} error={challengeFailure} onStart={() => void startChallenge()} />;
  }

  return (
    <SetupScreen
      config={config} values={setup} best={bestScore} streak={streak} firstTime={!played}
      onChange={(change) => setSetup((old) => ({ ...old, ...change }))}
      onStart={(practiceRun) => startPlaying(practiceRun)}
    />
  );
}

/** The start screen as everybody gets it, sent with the page: name and picture are there at once. */
function StartPreview({ gameId }: { gameId: GameId }) {
  const config = getGame(gameId);
  if (!config) return <ShellLoading />;
  return <SetupScreen config={config} values={defaultSetup(config)} best={0} streak={0} firstTime waiting onChange={() => undefined} onStart={() => undefined} />;
}

function ShellLoading() {
  const { t } = useT();
  return <div className="bg-background flex min-h-dvh flex-1 items-center justify-center px-4 py-16"><p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />{t("common.loading")}</p></div>;
}
