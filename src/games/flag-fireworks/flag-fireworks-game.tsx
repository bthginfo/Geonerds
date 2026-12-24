"use client";

import { useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { usePracticeRounds } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { AnswerTiles } from "@/components/game/answers";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { countryName } from "@/data/countries";
import { useRunLog } from "@/games/season-kit";
import { useT } from "@/i18n/I18nProvider";
import { newRunSeed } from "@/lib/random";
import { buildShow, SHOW_RULES, showPoints } from "./show";
import { FireworkSky } from "./sky";
import { cn } from "@/lib/utils";

export function FlagFireworksGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reduced = useReducedMotion() ?? false;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [rockets] = useState(() => buildShow(handlers.difficulty, seed));
  const show = usePracticeRounds(rockets, (r) => r.answer.cca3), total = show.length;
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"rising" | "glowing" | "faded">("rising");
  const [picked, setPicked] = useState<string | null>(null);
  const [bonus, setBonus] = useState(false);
  const [gained, setGained] = useState(0);
  const log = useRunLog(handlers, total, { name: t("games.flag-fireworks.name"), icon: "🎇" });
  const rocket = show[index], rule = SHOW_RULES[handlers.difficulty], name = countryName(rocket.answer, locale);

  function answer(cca3: string) {
    if (picked || phase === "rising") return;
    const good = cca3 === rocket.answer.cca3, glowing = phase === "glowing";
    setPicked(cca3);
    setBonus(good && glowing && !handlers.practice);
    const points = showPoints(good, glowing, log.streak, handlers.difficulty), other = rocket.options.find((c) => c.cca3 === cca3);
    setGained(points);
    log.add({ good, points, cca3: rocket.answer.cca3, key: rocket.answer.cca3, answer: name, flag: rocket.answer.flag, picked: !good && other ? countryName(other, locale) : undefined });
  }
  function forward() {
    if (log.complete) { log.finish(); return; }
    setIndex(index + 1); setPhase("rising"); setPicked(null); setBonus(false);
  }

  const other = rocket.options.find((c) => c.cca3 === picked);
  return (
    <div className="dark night-ground flex flex-1 flex-col text-foreground">
      <GameTopBar title={t("games.flag-fireworks.name")} onExit={handlers.onExit} leave={log.leave}>
        <RoundPill current={index + 1} total={total} />
        <StreakPill value={log.streak} />
        {!handlers.practice && <ScorePill value={log.score} />}
      </GameTopBar>
      <ProgressBar value={log.marks.length / total} />
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3 px-3 pb-3 pt-3 sm:px-4">
        <div className={cn("relative flex-1 overflow-hidden rounded-3xl lg:max-h-[56dvh]", picked ? "min-h-40" : "min-h-52")}>
          <FireworkSky key={index} flag={rocket.answer.flag} ratio={rocket.ratio} columns={rule.columns} hold={rule.hold} revealed={picked !== null} stay={handlers.practice} reduced={reduced} label={t("flagfireworks.sky")}
            onBurst={() => setPhase((p) => (p === "rising" ? "glowing" : p))} onFaded={() => setPhase("faded")} />
        </div>
        <h2 className="text-center font-display text-xl font-bold leading-tight sm:text-2xl">{t(phase === "rising" ? "flagfireworks.wait" : "flagfireworks.ask")}</h2>
        <AnswerTiles night className="lg:grid-cols-2" correctId={rocket.answer.cca3} picked={picked} answered={picked !== null} onPick={answer} disabled={phase === "rising"} options={rocket.options.map((c) => ({ id: c.cca3, label: countryName(c, locale), flag: c.flag }))} />
        {picked && (
          <AnswerDock
            className="-mx-3 sm:mx-0 lg:sticky" good={picked === rocket.answer.cca3} answer={name} flag={rocket.answer.flag} place={rocket.answer}
            picked={other && { label: countryName(other, locale), flag: other.flag }} points={handlers.practice ? 0 : gained} streak={log.streak} last={log.complete} onNext={forward}
          >
            {bonus && <p className="flex items-center gap-1.5 font-semibold text-amber-300"><Sparkles className="h-4 w-4" aria-hidden />{t("flagfireworks.glow")}</p>}
          </AnswerDock>
        )}
      </div>
    </div>
  );
}
