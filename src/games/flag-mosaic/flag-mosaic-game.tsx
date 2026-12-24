"use client";

import { useMemo, useState } from "react";
import { Eye } from "lucide-react";
import { countryName, poolForDifficulty } from "@/data/countries";
import { flagRatio } from "@/games/flag-scratch/generator";
import { FlagImage } from "@/components/flag-image";
import { usePracticeRounds } from "@/components/game/game-help";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";
import { newRunSeed } from "@/lib/random";
import { getFlagPolicyNote } from "@/lib/flag-policy";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { countryAccepted } from "@/games/aliases";
import { AnswerPanel, RoundFeedback, VisualGameFrame, VisualStage, useVisualSession, type VisualPlayHandlers, type VisualSessionUI } from "@/games/flag-pie/game-kit";
import { buildMosaicRounds, mosaicScore, revealNextTiles, type MosaicRound } from "./generator";

function MosaicRoundView({ round, session, handlers }: { round: MosaicRound; session: VisualSessionUI; handlers: VisualPlayHandlers }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const [revealed, setRevealed] = useState(() => new Set(round.tileOrder.slice(0, round.initialTiles)));
  const totalTiles = round.columns * round.rows;
  const points = mosaicScore(revealed.size, totalTiles, round.initialTiles, handlers.difficulty);
  const answered = Boolean(session.answer);
  const ratio = flagRatio(round.answer.flag);
  const picked = session.answer?.correct ? undefined : round.options.find((country) => countryName(country, locale) === session.answer?.picked);

  function revealTile(tile: number) {
    if (answered || revealed.has(tile)) return;
    haptic.tap();
    setRevealed((current) => new Set([...current, tile]));
  }

  return (
    <VisualStage
      question={t("flagmosaic.prompt")}
      picture={(
        <div className="relative overflow-hidden rounded-xl shadow-[0_14px_34px_-14px_oklch(0.2_0.03_255/.55)]" style={{ width: `min(100cqw, calc((100cqh - 14px) * ${ratio}), 27rem)`, aspectRatio: String(ratio) }}>
          <div aria-hidden={!answered}><FlagImage code={round.answer.flag} alt={answered ? countryName(round.answer, locale) : ""} rounded={false} className="w-full" /></div>
          <div className={cn("absolute inset-0 grid", answered && "pointer-events-none")} style={{ gridTemplateColumns: `repeat(${round.columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${round.rows}, minmax(0, 1fr))` }}>
            {Array.from({ length: totalTiles }, (_, tile) => {
              const open = answered || revealed.has(tile);
              return (
                <button
                  key={tile} type="button" disabled={open} aria-hidden={answered} onClick={() => revealTile(tile)}
                  aria-label={t(open ? "flagmosaic.tileRevealed" : "flagmosaic.revealTile", { n: tile + 1 })}
                  className={cn(
                    "mosaic-tile grid place-items-center outline-none transition-[transform,opacity] duration-300 focus-visible:z-10 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-white motion-reduce:transition-none",
                    open && "scale-50 opacity-0",
                  )}
                  style={answered ? { transitionDelay: `${(tile % round.columns) * 45 + Math.floor(tile / round.columns) * 60}ms` } : undefined}
                >
                  <span aria-hidden className="font-display text-xl font-bold text-white/85">?</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      below={(
        <div className={cn("mx-auto flex w-full max-w-[27rem] items-center justify-between gap-3 transition-opacity", answered && "pointer-events-none opacity-0 max-lg:hidden")} aria-hidden={answered}>
          <p className="min-w-0 text-sm leading-snug" aria-live="polite">
            {!handlers.practice && <><strong className="font-display text-lg font-bold tabular-nums text-primary">{points}</strong> <span className="text-muted-foreground">{de ? "Punkte möglich" : "points possible"}</span></>}
            {handlers.practice && <span className="text-muted-foreground">{t("flagmosaic.visible", { n: revealed.size, total: totalTiles })}</span>}
          </p>
          <Button variant="secondary" disabled={answered || revealed.size >= totalTiles} onClick={() => { haptic.tap(); setRevealed((current) => revealNextTiles(current, round.tileOrder, 1)); }}>
            <Eye className="h-4 w-4" aria-hidden />{de ? "Feld aufdecken" : "Uncover a tile"}
          </Button>
        </div>
      )}
    >
      <AnswerPanel mode={handlers.mode} options={round.options.map((country) => ({ id: country.cca3, label: countryName(country, locale), flag: country.flag }))}
        correctId={round.answer.cca3} accepted={countryAccepted(round.answer)} answered={answered}
        onAnswer={(correct, value) => { const other = round.options.find((country) => country.cca3 === value); session.commit(correct, correct ? points : 0, other ? countryName(other, locale) : value); }} />
      <RoundFeedback session={session} practice={handlers.practice} answerLabel={countryName(round.answer, locale)} flag={round.answer.flag} place={round.answer}
        picked={picked ? { label: countryName(picked, locale), flag: picked.flag } : session.answer?.picked && handlers.mode === "type" ? { label: session.answer.picked } : undefined}>
        <p>{de ? `Du hast ${revealed.size} von ${totalTiles} Feldern gebraucht.` : `You used ${revealed.size} of ${totalTiles} tiles.`}</p>
        {getFlagPolicyNote(round.answer.flag, locale) && <p>{getFlagPolicyNote(round.answer.flag, locale)}</p>}
      </RoundFeedback>
    </VisualStage>
  );
}

export function FlagMosaicGame(handlers: VisualPlayHandlers) {
  const { locale } = useT();
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  // Duels keep the original decoys, so runs already sent stay the same.
  const all = useMemo(() => buildMosaicRounds(poolForDifficulty(handlers.difficulty), handlers.difficulty, handlers.roundCount, seed, !handlers.challenge), [handlers.difficulty, handlers.roundCount, handlers.challenge, seed]);
  const rounds = usePracticeRounds(all, (round) => round.answer.cca3);
  const hits = useMemo(() => rounds.map((round) => round.answer.cca3), [rounds]);
  const session = useVisualSession({
    ...handlers, total: rounds.length, hits, timeLimitMs: 40000,
    describe: (index) => ({ key: rounds[index].answer.cca3, answer: countryName(rounds[index].answer, locale), flag: rounds[index].answer.flag }),
  });
  const round = rounds[session.index];
  return <VisualGameFrame gameId="flag-mosaic" session={session} handlers={handlers}>
    {round && <MosaicRoundView key={round.answer.cca3} round={round} session={session} handlers={handlers} />}
  </VisualGameFrame>;
}
