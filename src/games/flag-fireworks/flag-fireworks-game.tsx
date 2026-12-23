"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { countryName } from "@/data/countries";
import { AnswerGrid, SeasonEnd, useRunLog } from "@/games/season-kit";
import { useT } from "@/i18n/I18nProvider";
import { newRunSeed } from "@/lib/random";
import { formatNumber } from "@/lib/utils";
import { buildShow, SHOW_ROUNDS, SHOW_RULES, showPoints } from "./show";
import { FireworkSky } from "./sky";

export function FlagFireworksGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reduced = useReducedMotion() ?? false;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [show] = useState(() => buildShow(handlers.difficulty, seed));
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"rising" | "glowing" | "faded">("rising");
  const [picked, setPicked] = useState<string | null>(null);
  const [bonus, setBonus] = useState(false);
  const log = useRunLog(handlers, SHOW_ROUNDS);
  const next = useRef<HTMLButtonElement>(null);
  const rocket = show[index], rule = SHOW_RULES[handlers.difficulty], name = countryName(rocket.answer, locale);
  useEffect(() => { if (picked) next.current?.focus({ preventScroll: true }); }, [picked]);

  function answer(cca3: string) {
    if (picked || phase === "rising") return;
    const good = cca3 === rocket.answer.cca3, glowing = phase === "glowing";
    setPicked(cca3);
    setBonus(good && glowing && !handlers.practice);
    log.add({ good, points: showPoints(good, glowing, log.streak, handlers.difficulty), cca3: rocket.answer.cca3 });
  }
  function forward() {
    if (index + 1 >= SHOW_ROUNDS) { log.end(); return; }
    setIndex(index + 1); setPhase("rising"); setPicked(null); setBonus(false);
  }

  const bar = (
    <GameTopBar title={t("games.flag-fireworks.name")} onExit={log.done ? log.finish : handlers.onExit} compactMobileTitle>
      {!log.done && <><RoundPill current={index + 1} total={SHOW_ROUNDS} /><StreakPill value={log.streak} /></>}
      {!handlers.practice && <ScorePill value={log.score} />}
    </GameTopBar>
  );
  if (log.done) {
    return <>{bar}<main className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4">
      <SeasonEnd log={log} handlers={handlers} name={t("games.flag-fireworks.name")} icon="🎇"
        detail={t(handlers.practice ? "flagfireworks.detailPractice" : "flagfireworks.detail", { n: log.correct, total: SHOW_ROUNDS, score: formatNumber(log.score, locale) })}
        items={show.map((r, i) => ({ label: countryName(r.answer, locale), flag: r.answer.flag, good: Boolean(log.marks[i]?.good) }))} />
    </main></>;
  }
  return <>{bar}
    <main className="mx-auto w-full max-w-3xl px-3 pb-8 pt-3 sm:px-4">
      <FireworkSky key={index} flag={rocket.answer.flag} ratio={rocket.ratio} columns={rule.columns} hold={rule.hold} revealed={picked !== null} stay={handlers.practice} reduced={reduced} label={t("flagfireworks.sky")}
        onBurst={() => setPhase((p) => (p === "rising" ? "glowing" : p))} onFaded={() => setPhase("faded")} />
      <h2 className="mb-2 mt-3 text-center text-lg font-bold">{t(phase === "rising" ? "flagfireworks.wait" : "flagfireworks.ask")}</h2>
      <AnswerGrid className="grid-cols-2" answer={rocket.answer.cca3} picked={picked} onPick={answer} disabled={phase === "rising"} options={rocket.options.map((c) => ({ id: c.cca3, label: countryName(c, locale) }))} />
      <div role="status" className="mt-3">
        {picked && <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-muted/70 p-3 sm:p-4">
          <FlagImage code={rocket.answer.flag} className="w-14 shrink-0" />
          <p className="min-w-0 flex-1 font-bold">{t(picked === rocket.answer.cca3 ? "flagfireworks.right" : "flagfireworks.wrong", { country: name })}{bonus && <span className="flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300"><Sparkles className="h-3.5 w-3.5" aria-hidden />{t("flagfireworks.glow")}</span>}</p>
          <Button ref={next} size="lg" className="w-full gap-2 sm:w-auto" onClick={forward}>{t(index + 1 >= SHOW_ROUNDS ? "flagfireworks.finish" : "flagfireworks.next")}<ArrowRight className="h-4 w-4" aria-hidden /></Button>
        </div>}
      </div>
    </main>
  </>;
}
