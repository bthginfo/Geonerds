"use client";

import { useEffect, useRef, useState } from "react";
import { useGameInfo } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ScorePill } from "@/components/game/hud";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useT } from "@/i18n/I18nProvider";
import { sound } from "@/lib/sound";
import { DuelView, Finale, QuestionPill } from "./duel-view";
import { Lobby, Room, Searching, readRoom } from "./lobby";
import { Mistakes } from "./mistakes";
import type { BotStrength } from "./engine";
import type { DuelPlayer } from "./protocol";
import { freshSeed, keepQuestions, playedOf, questionKey, reviewOf, tally } from "./tally";
import { useDuel, type Duel } from "./use-duel";

export function SpeedDuelGame(handlers: PlayHandlers) {
  const only = useGameInfo()?.only;
  return only ? <Mistakes only={only} onFinish={handlers.onFinish} onExit={handlers.onExit} /> : <Duels {...handlers} />;
}

function Duels({ practice, challenge, seed, recent, onExit, onFinish }: PlayHandlers) {
  const { t, locale } = useT();
  const { phase, find, host, join, playBot, answer, askAgain, toMenu } = useDuel();
  const [startedAt] = useState(() => Date.now());
  /** Finished duels of this run: a rematch adds to it instead of replacing it. */
  const [bank, setBank] = useState<Record<string, Duel>>({});
  const [invited, setInvited] = useState(readRoom);
  const [tried, setTried] = useState("");
  const finished = useRef(false);
  const locked = Boolean(challenge);
  const duel = phase.name === "duel" ? phase.duel : null;
  const over = duel?.outcome ? duel.key : null, running = duel && !duel.outcome ? duel : null;

  // The invitation is used up once its duel has begun.
  if (invited && duel?.rivalKind === "live") setInvited("");

  // An asynchronous challenge has a fixed seed and one attempt: straight to GeoBot.
  const auto = useRef(false);
  useEffect(() => {
    if (!locked || auto.current) return;
    auto.current = true;
    playBot("medium", { name: "", guest: true }, { seed });
  }, [locked, playBot, seed]);

  useEffect(() => {
    if (!over) return;
    sound.finish();
    window.scrollTo({ top: 0 });
  }, [over]);

  // Kept as it stood at the end: a rival who leaves afterwards changes nothing.
  if (duel && over && !bank[over]) setBank({ ...bank, [over]: duel });

  const banked = Object.values(bank);
  /** Against the bot, ask what this player has not seen for a while. */
  const duelBot = (strength: BotStrength, me: DuelPlayer) =>
    playBot(strength, me, { seed: freshSeed([...recent?.seen ?? [], ...banked.flatMap((entry) => entry.questions.slice(0, playedOf(entry)).map(questionKey))]) });
  /** What counts if the run ends now: right answers of a duel that is still on, but no bonus for it. */
  const counted = [...banked, ...(running ? [running] : [])].filter((entry) => playedOf(entry) > 0);
  const tallies = counted.map(tally), score = tallies.reduce((sum, entry) => sum + entry.score, 0);

  function finish() {
    if (finished.current) return;
    finished.current = true;
    if (!counted.length) { onExit(); return; }
    counted.forEach((entry) => keepQuestions(entry.questions.slice(0, playedOf(entry))));
    onFinish({
      score: practice ? 0 : score, correct: tallies.reduce((sum, entry) => sum + entry.correct, 0), total: tallies.reduce((sum, entry) => sum + entry.total, 0),
      bestStreak: Math.max(...tallies.map((entry) => entry.bestStreak)), durationMs: Math.max(500, Date.now() - startedAt), countryHits: tallies.flatMap((entry) => entry.hits),
      review: counted.flatMap((entry) => reviewOf(entry, locale)),
    });
  }
  function leave() {
    finished.current = true;
    onExit();
  }
  useCommitOnLeave(finish, { active: banked.some((entry) => playedOf(entry) > 0) });

  const answered = running?.mine.length ?? 0;
  return <>
    <GameTopBar
      title={t("games.speed-duel.name")}
      // Between duels nothing is at stake: closing leads to the result.
      onExit={running ? leave : finish}
      leave={running ? {
        // Somebody is waiting at the other end, or there is only this one attempt: ask from the start.
        done: Math.max(answered, locked || running.rivalKind === "live" ? 1 : 0), total: answered ? running.length : 0,
        practice, challenge: locked, onFinish: counted.length ? finish : undefined,
      } : undefined}
    >
      {duel && <QuestionPill duel={duel} />}
      {!practice && <ScorePill value={score} />}
    </GameTopBar>
    {phase.name === "menu" ? !locked && <Lobby error={phase.error} invited={invited} tried={tried} onFind={find} onHost={host} onJoin={(me, code) => { setTried(code); void join(me, code); }} onBot={duelBot} />
      : phase.name === "searching" ? <Searching onCancel={toMenu} />
        : phase.name === "hosting" ? <Room code={phase.code} onCancel={toMenu} />
          : <DuelView
            key={phase.duel.key}
            duel={phase.duel}
            notice={phase.notice}
            onAnswer={answer}
            finale={phase.duel.outcome && <Finale
              duel={phase.duel} result={tally(bank[phase.duel.key] ?? phase.duel)} practice={practice} single={locked}
              onAgain={() => { const { rivalKind, me } = phase.duel; if (rivalKind === "live") void askAgain(); else if (rivalKind !== "ghost") duelBot(rivalKind, me); }}
              onNewRival={() => void find(phase.duel.me)} onMenu={toMenu} onFinish={finish}
            />}
          />}
  </>;
}
