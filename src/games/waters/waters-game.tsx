"use client";

import { useEffect, useMemo, useState } from "react";
import { geoCentroid } from "d3-geo";
import type { PlayHandlers } from "@/components/game/game-shell";
import { QuizGame, type QuizRound } from "@/games/quiz-core";
import { FeatureMap } from "@/components/map/feature-map";
import { loadWaters, waterLabel, waterPoolForDifficulty, type Water } from "@/lib/waters";
import { sample, shuffle } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";
import { createSeededRandom } from "@/lib/random";
import { GameLoadState } from "@/games/load-state";
import { pickFresh } from "@/games/recent";

export function WatersGame({ difficulty, mode, roundCount, timed, practice, seed, challenge, recent, onFinish, onExit }: PlayHandlers) {
  const { locale } = useT();
  const [waters, setWaters] = useState<Water[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    loadWaters().then(setWaters).catch(() => setLoadFailed(true));
  }, []);

  const rounds = useMemo<QuizRound[]>(() => {
    if (!waters) return [];
    const random = seed ? createSeededRandom(seed) : Math.random;
    const pool = waterPoolForDifficulty(waters, difficulty);
    const count = roundCount === 0 ? pool.length : roundCount;
    return pickFresh(pool, (water) => water.id, count, random, recent).map((answer) => {
      const distractors = sample(
        waters.filter((w) => w.id !== answer.id && w.kind === answer.kind),
        3,
        random
      );
      const options = shuffle([answer, ...distractors], random).map((w) => ({ id: w.id, label: waterLabel(w, locale) }));
      const [lng, lat] = geoCentroid({ type: "Feature", properties: null, geometry: answer.geometry });
      return {
        key: answer.id,
        prompt: (
          <div className="relative h-[100cqh] w-[100cqw] overflow-hidden rounded-3xl ring-1 ring-inset ring-border">
            <FeatureMap geometry={answer.geometry} kind={answer.kind} />
          </div>
        ),
        picture: true,
        options,
        correctId: answer.id,
        accepted: answer.accepted,
        answerLabel: waterLabel(answer, locale),
        at: [lat, lng],
      };
    });
  }, [waters, difficulty, roundCount, locale, seed, recent]);

  if (loadFailed || !waters || rounds.length === 0) return <GameLoadState onExit={onExit} failed={loadFailed} empty={!!waters && !rounds.length} />;

  return (
    <QuizGame gameId="waters" question={locale === "de" ? "Wie heißt dieses Gewässer?" : "What is this water called?"} rounds={rounds} mode={mode} difficulty={difficulty} timed={timed} practice={practice} challenge={challenge} onFinish={onFinish} onExit={onExit} />
  );
}
