"use client";

import { useMemo } from "react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { QuizGame, type QuizRound } from "@/games/quiz-core";
import { COUNTRIES, getCountryByCca3, countryName } from "@/data/countries";
import { countryAccepted } from "@/games/aliases";
import { sample, shuffle } from "@/lib/utils";
import { ITEMS, V2_ORIGIN_ITEMS, LEGACY_ORIGIN_ITEMS, ITEM_MAX_TIER } from "./items";
import { useT } from "@/i18n/I18nProvider";
import { pickFresh } from "@/games/recent";
import { createSeededRandom } from "@/lib/random";
import { isLegacyGeoSeed, isPreviousGeoSeed } from "@/lib/geo-content-version";

export function OriginGame({ difficulty, mode, roundCount, timed, practice, seed, challenge, recent, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();

  // Drop any trailing "(…)" hint (e.g. "Dragon (Bhutan)") so it never gives the answer away.
  const cleanLabel = (s: string) => s.replace(/\s*\([^)]*\)\s*$/, "").trim();

  const rounds = useMemo<QuizRound[]>(() => {
    const random = seed ? createSeededRandom(seed) : Math.random;
    const maxTier = ITEM_MAX_TIER[difficulty];
    const usable = (isLegacyGeoSeed(seed) ? LEGACY_ORIGIN_ITEMS : isPreviousGeoSeed(seed) ? V2_ORIGIN_ITEMS : ITEMS).filter((it) => it.tier <= maxTier && getCountryByCca3(it.cca3))
      // A few places stand in both lists. Seeded runs keep them, so that a duel deals both sides the same questions as ever.
      .filter((it, index, all) => seed || all.findIndex((other) => other.en === it.en) === index);
    const count = roundCount === 0 ? usable.length : roundCount;
    return pickFresh(usable, (item) => `${item.category}-${item.en}`, count, random, recent).map((item) => {
      const answer = getCountryByCca3(item.cca3)!;
      // On hard, draw plausible distractors from the same region.
      const samePool = COUNTRIES.filter((c) => c.cca3 !== answer.cca3 && c.region === answer.region);
      const distractorPool =
        difficulty === "hard" && samePool.length >= 3
          ? samePool
          : COUNTRIES.filter((c) => c.cca3 !== answer.cca3);
      const distractors = sample(distractorPool, 3, random);
      const options = shuffle([answer, ...distractors], random).map((c) => ({ id: c.cca3, label: countryName(c, locale), flag: c.flag }));
      return {
        key: `${item.category}-${item.en}`,
        prompt: (
          <div className="flex flex-col items-center gap-[clamp(6px,4cqh,18px)] text-center">
            <span aria-hidden className="grid place-items-center rounded-[22%] bg-card leading-none shadow-[0_16px_36px_-18px_oklch(0.2_0.03_255/.5)] dark:border dark:border-border" style={{ width: "min(56cqh, 60cqw, 17rem)", height: "min(56cqh, 60cqw, 17rem)", fontSize: "min(33cqh, 36cqw, 10.4rem)" }}>{item.emoji}</span>
            <span className="text-balance font-display font-bold leading-[1.05]" style={{ fontSize: "clamp(1.4rem, min(11cqh, 9cqw), 3rem)" }}>{cleanLabel(locale === "de" ? item.de : item.en)}</span>
            <span className="text-sm font-medium text-muted-foreground">{t(`origin.category.${item.place ? "place" : item.category}`)}</span>
          </div>
        ),
        picture: true,
        subject: cleanLabel(locale === "de" ? item.de : item.en),
        options,
        correctId: answer.cca3,
        accepted: countryAccepted(answer),
        answerLabel: countryName(answer, locale),
        factCountry: answer,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundCount, locale, difficulty, seed, recent]);

  return (
    <QuizGame gameId="origin" question={locale === "de" ? "Woher kommt das?" : "Where is this from?"} rounds={rounds} mode={mode} difficulty={difficulty} timed={timed} practice={practice} challenge={challenge} onFinish={onFinish} onExit={onExit} />
  );
}
