import { useEffect, useRef, useState } from "react";
import { AnswerDock } from "@/components/game/answer-dock";
import { AnswerTiles } from "@/components/game/answers";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ProgressBar, RoundPill } from "@/components/game/hud";
import { preloadLocator } from "@/components/game/locator-globe";
import type { ReviewItem } from "@/components/game/review";
import { countryName } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { GameLoadState } from "@/games/load-state";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sound";
import { shuffle } from "@/lib/utils";
import { ASK } from "./ask";
import { questionCountry } from "./engine";
import { QuestionVisual } from "./question-visual";
import { practiceDeck, reviewItem } from "./tally";

/** The missed questions once more: no rival and no clock, but with an explanation. */
export function Mistakes({ only, onFinish, onExit }: { only: ReadonlySet<string> } & Pick<PlayHandlers, "onFinish" | "onExit">) {
  const { t, locale } = useT();
  const de = locale === "de";
  const [deck] = useState(() => practiceDeck(only, shuffle));
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const run = useRef({ startedAt: Date.now(), review: [] as ReviewItem[], streak: 0, best: 0, hits: [] as string[], finished: false });
  useEffect(preloadLocator, []);
  useEffect(() => { if (!document.querySelector('[role="dialog"]')) heading.current?.focus({ preventScroll: true }); }, [index]);

  const question = deck[index];
  if (!question) return <GameLoadState empty onExit={onExit} />;
  const country = questionCountry(question.answer), good = picked === question.answer, last = index + 1 === deck.length;

  function pick(code: string) {
    const state = run.current;
    if (state.review.length > index) return;
    const ok = code === question.answer;
    state.review.push(reviewItem(question, [question.options.indexOf(code), 0], locale, false));
    state.streak = ok ? state.streak + 1 : 0;
    state.best = Math.max(state.best, state.streak);
    if (ok) { state.hits.push(code); sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); }
    setPicked(code);
  }
  function next() {
    const state = run.current;
    if (!last) { setPicked(null); setIndex(index + 1); return; }
    if (state.finished) return;
    state.finished = true;
    onFinish({ score: 0, correct: state.hits.length, total: deck.length, bestStreak: state.best, durationMs: Date.now() - state.startedAt, countryHits: state.hits, review: state.review });
  }

  const capital = capitalLabel(country, locale);
  return <>
    <GameTopBar title={t("games.speed-duel.name")} onExit={onExit} leave={{ done: index + Number(picked !== null), total: deck.length, practice: true }}>
      <RoundPill current={index + 1} total={deck.length} />
    </GameTopBar>
    <ProgressBar value={(index + Number(picked !== null)) / deck.length} />
    <div className="play-stage">
      <div className="flex min-h-0 flex-1 flex-col lg:flex-none">
        <h2 ref={heading} tabIndex={-1} className="mt-1 text-center font-display text-[22px] font-bold leading-tight outline-none lg:mb-4 lg:text-4xl">{t(ASK[question.kind])}</h2>
        <div key={index} className="play-picture prompt-in my-3 lg:my-0"><div className="flex h-[min(100cqh,20rem)] w-full items-center justify-center lg:h-[min(100cqh,26rem)]"><QuestionVisual question={question} /></div></div>
      </div>
      <div className="flex flex-col gap-3">
        <AnswerTiles options={question.options.map((code) => { const option = questionCountry(code); return { id: code, label: countryName(option, locale), flag: option.flag }; })} correctId={question.answer} picked={picked} answered={picked !== null} onPick={pick} trim />
        {picked !== null && (
          <AnswerDock good={good} answer={countryName(country, locale)} flag={country.flag} picked={good ? undefined : { label: countryName(questionCountry(picked), locale), flag: questionCountry(picked).flag }} place={country} last={last} onNext={next}>
            {capital && <p>{de ? `Hauptstadt: ${capital}` : `Capital: ${capital}`}</p>}
          </AnswerDock>
        )}
      </div>
    </div>
  </>;
}
