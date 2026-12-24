"use client";

import { useMemo, useState } from "react";
import palettes from "@/data/flag-palettes.json";
import { countryName, poolForDifficulty } from "@/data/countries";
import { usePracticeRounds } from "@/components/game/game-help";
import { useT } from "@/i18n/I18nProvider";
import { newRunSeed } from "@/lib/random";
import { getFlagPolicyNote } from "@/lib/flag-policy";
import { AnswerPanel, RoundFeedback, VisualGameFrame, VisualStage, useVisualSession, type VisualPlayHandlers } from "./game-kit";
import { buildFlagPieRounds, colorFamily, donutSlicePath, type FlagPalettes, type FlagPieRound } from "./generator";

/** Shares this large carry their number inside the ring. */
const LABEL_SHARE = 0.06;

function isLight(hex: string) {
  const [r, g, b] = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 150;
}

/** The flag's colours as a ring. Once answered, the flag itself appears in the middle. */
function ColorRing({ round, revealed }: { round: FlagPieRound; revealed: boolean }) {
  const { t, locale } = useT();
  const percent = (share: number) => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: share < 0.1 ? 1 : 0 }).format(share);
  let turn = 0;
  const slices = round.palette.colors.map((color) => {
    const start = turn;
    turn += color.share;
    const middle = (start + color.share / 2) * Math.PI * 2 - Math.PI / 2;
    return { ...color, start, end: turn, x: 120 + Math.cos(middle) * 88, y: 120 + Math.sin(middle) * 88 };
  });
  return (
    <svg viewBox="4 4 232 232" role="img" aria-label={`${t("flagpie.chartLabel")}: ${slices.map((slice) => `${t(`flagpie.color.${colorFamily(slice.hex)}`)} ${percent(slice.share)}`).join(", ")}`} className="overflow-visible drop-shadow-[0_14px_22px_oklch(0.2_0.03_255/.28)]" style={{ width: "min(100cqw, 100cqh, 26rem)", height: "min(100cqw, 100cqh, 26rem)" }}>
      <circle cx="120" cy="120" r="115" className="fill-card" />
      {slices.map((slice, index) => <path key={index} d={donutSlicePath(slice.start, Math.min(slice.end, slice.start + 0.9999), 113, 62)} fill={slice.hex} className="stroke-card" strokeWidth="1.6" />)}
      <circle cx="120" cy="120" r="113" fill="none" className="stroke-foreground/15" strokeWidth="1" />
      <circle cx="120" cy="120" r="62" className="fill-card stroke-foreground/15" strokeWidth="1" />
      {slices.filter((slice) => slice.share >= LABEL_SHARE).map((slice, index) => (
        <text key={index} x={slice.x} y={slice.y} dy="0.35em" textAnchor="middle" className="font-display text-[15px] font-bold tabular-nums" fill={isLight(slice.hex) ? "#0f172a" : "#ffffff"}>{percent(slice.share)}</text>
      ))}
      {revealed
        ? <image href={`/flags-true/${round.answer.flag}.svg`} x="74" y="88" width="92" height="64" className="prompt-in" style={{ transformOrigin: "120px 120px" }} />
        : <text x="120" y="120" dy="0.36em" textAnchor="middle" className="fill-foreground font-display text-[52px] font-bold">?</text>}
    </svg>
  );
}

export function FlagPieGame(handlers: VisualPlayHandlers) {
  const { t, locale } = useT();
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const all = useMemo(() => buildFlagPieRounds(poolForDifficulty(handlers.difficulty), palettes as FlagPalettes,
    handlers.difficulty, handlers.roundCount, seed), [handlers.difficulty, handlers.roundCount, seed]);
  const rounds = usePracticeRounds(all, (round) => round.answer.cca3);
  const hits = useMemo(() => rounds.map((round) => round.answer.cca3), [rounds]);
  const session = useVisualSession({
    ...handlers, mode: "choice", total: rounds.length, hits,
    describe: (index) => ({ key: rounds[index].answer.cca3, answer: countryName(rounds[index].answer, locale), flag: rounds[index].answer.flag }),
  });
  const round = rounds[session.index];
  const picked = session.answer?.correct ? undefined : round?.options.find((country) => countryName(country, locale) === session.answer?.picked);
  const small = round?.palette.colors.filter((color) => color.share < LABEL_SHARE) ?? [];
  const percent = (share: number) => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(share);

  return (
    <VisualGameFrame gameId="flag-pie" session={session} handlers={handlers}>
      {round && (
        <VisualStage
          question={t("flagpie.prompt")}
          picture={<ColorRing key={round.answer.cca3} round={round} revealed={Boolean(session.answer)} />}
          below={small.length > 0 && !session.answer && (
            <p aria-hidden className="flex min-h-6 flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs tabular-nums text-muted-foreground">
              {small.slice(0, 6).map((color, index) => <span key={index} className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded-full ring-1 ring-foreground/20" style={{ backgroundColor: color.hex }} />{percent(color.share)}</span>)}
            </p>
          )}
        >
          <AnswerPanel mode="choice" options={round.options.map((country) => ({ id: country.cca3, label: countryName(country, locale), flag: country.flag }))}
            correctId={round.answer.cca3} accepted={[]} answered={Boolean(session.answer)} onAnswer={(correct, id) => session.commit(correct, undefined, countryName(round.options.find((country) => country.cca3 === id) ?? round.answer, locale))} />
          <RoundFeedback session={session} practice={handlers.practice} answerLabel={countryName(round.answer, locale)} flag={round.answer.flag} place={round.answer}
            picked={picked && { label: countryName(picked, locale), flag: picked.flag }}>
            {getFlagPolicyNote(round.answer.flag, locale) && <p>{getFlagPolicyNote(round.answer.flag, locale)}</p>}
          </RoundFeedback>
        </VisualStage>
      )}
    </VisualGameFrame>
  );
}
