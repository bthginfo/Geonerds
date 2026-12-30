"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Lightbulb, MapPin } from "lucide-react";
import { ADASTRA_CREDIT, ADASTRA_USAGE_URL } from "@/data/adastra";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import { newRunSeed } from "@/lib/random";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { getAdastraCatalogVersion } from "@/lib/adastra-catalog-version";
import { usePracticeRounds } from "@/components/game/game-help";
import { AnswerPanel, RoundFeedback, VisualGameFrame, VisualStage, useVisualSession, type VisualPlayHandlers, type VisualSessionUI } from "@/games/flag-pie/game-kit";
import { adastraAnswerScore, makeAdastraRounds, type AdastraRound } from "./rounds";
import { NightPhotoViewer } from "./photo-viewer";

export function AdastraGame(handlers: VisualPlayHandlers) {
  const { locale } = useT();
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const all = useMemo(() => makeAdastraRounds({ seed, rounds: handlers.roundCount, difficulty: handlers.difficulty, catalogVersion: getAdastraCatalogVersion(seed, handlers.challenge) }), [seed, handlers.roundCount, handlers.difficulty, handlers.challenge]);
  const rounds = usePracticeRounds(all, (round) => round.photo.id);
  const hits = useMemo(() => rounds.map((round) => (round.city.countryCodes?.length ?? 0) > 1 ? undefined : round.city.cca3), [rounds]);
  const session = useVisualSession({
    ...handlers, timed: false, total: rounds.length, hits,
    describe: (index) => {
      const { city, photo } = rounds[index];
      const country = (city.countryCodes?.length ?? 0) > 1 ? undefined : getCountryByCca3(city.cca3);
      return { key: photo.id, answer: city.name[locale], subject: country && countryName(country, locale), flag: country?.flag, at: city.latlng };
    },
  });
  const round = rounds[session.index];
  const nextSrc = rounds[session.index + 1]?.photo.src;
  useEffect(() => {
    if (!nextSrc) return;
    const preload = new window.Image();
    preload.src = nextSrc;
  }, [nextSrc]);

  return <VisualGameFrame gameId="adastra" session={session} handlers={{ ...handlers, timed: false }}>
    {round && <NightObservation key={`${session.index}:${round.photo.id}`} round={round} session={session} handlers={handlers} />}
  </VisualGameFrame>;
}

function NightObservation({ round, session, handlers }: { round: AdastraRound; session: VisualSessionUI; handlers: VisualPlayHandlers }) {
  const { t, locale } = useT();
  const [ready, setReady] = useState(false);
  const [regionalHint, setRegionalHint] = useState(handlers.difficulty === "easy");
  const [clue, setClue] = useState(false);
  const hints = Number(regionalHint && handlers.difficulty !== "easy") + Number(clue);
  const points = adastraAnswerScore(handlers.difficulty, hints, handlers.practice);
  const answered = Boolean(session.answer);
  const country = (round.city.countryCodes?.length ?? 0) > 1 ? undefined : getCountryByCca3(round.city.cca3);
  const kind = round.city.kind ?? "city";

  const de = locale === "de";
  const picked = session.answer?.correct ? undefined : round.options.find((city) => city.id === session.answer?.picked);

  function answer(correct: boolean, value?: string) {
    if (!ready || answered) return;
    session.commit(correct, points, round.options.find((city) => city.id === value)?.name[locale] ?? value);
  }

  const notes = (regionalHint || clue) && (
    <div className={cn("space-y-1 rounded-2xl bg-card px-3.5 py-2.5 text-sm leading-snug ring-1 ring-inset ring-border/60", answered && "max-lg:hidden")} aria-live="polite">
      {regionalHint && <p className="flex items-start gap-2 font-semibold"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /><span className="sr-only">{t("adastra.region")}: </span>{round.city.regionHint[locale]}</p>}
      {clue && <p className="flex items-start gap-2"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /><span className="sr-only">{t("adastra.clue")}: </span>{round.city.clue[locale]}</p>}
    </div>
  );

  return (
    <VisualStage
      question={t(`adastra.prompt.${kind}`)}
      picture={<NightPhotoViewer photo={round.photo} revealed={answered} onReady={setReady} onExit={handlers.onExit} />}
      below={(
        <div className="grid gap-2">
          <a href={ADASTRA_USAGE_URL} target="_blank" rel="noopener noreferrer" title={ADASTRA_CREDIT} className="-mt-1 inline-flex w-fit max-w-full items-center gap-1.5 text-[11px] leading-snug text-muted-foreground underline decoration-border underline-offset-3 focus-visible:outline-2 focus-visible:outline-ring">{t("adastra.credit")}<ExternalLink className="h-3 w-3 shrink-0" aria-hidden /></a>
          {notes}
          {ready && !answered && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              {!handlers.practice && <p aria-live="polite" className="text-sm"><strong className="font-display text-lg font-bold tabular-nums text-primary">{points}</strong> <span className="text-muted-foreground">{de ? "Punkte möglich" : "points possible"}</span></p>}
              <div className="ml-auto flex gap-2">
                {!regionalHint && <Button variant="secondary" size="sm" title={t("adastra.hintCost")} className="min-h-11" onClick={() => { setRegionalHint(true); haptic.tap(); }}><MapPin className="h-4 w-4" aria-hidden />Region<span className="sr-only">, {t("adastra.hintCost")}</span></Button>}
                {!clue && <Button variant="secondary" size="sm" title={t("adastra.hintCost")} className="min-h-11" onClick={() => { setClue(true); haptic.tap(); }}><Lightbulb className="h-4 w-4" aria-hidden />{de ? "Hinweis" : "Clue"}<span className="sr-only">, {t("adastra.hintCost")}</span></Button>}
              </div>
            </div>
          )}
        </div>
      )}
    >
      {ready && <AnswerPanel mode={handlers.mode} options={round.options.map((city) => ({ id: city.id, label: city.name[locale] }))}
        correctId={round.city.id} accepted={[round.city.name.en, round.city.name.de, ...round.city.aliases]} answered={answered} trim onAnswer={answer} placeholderKey={`adastra.typePlaceholder.${kind}`} />}
      <RoundFeedback session={session} practice={handlers.practice} answerLabel={`${round.city.name[locale]}${country ? `, ${countryName(country, locale)}` : ""}`} flag={country?.flag} place={country}
        picked={picked ? { label: picked.name[locale] } : session.answer?.picked && !session.answer.correct ? { label: session.answer.picked } : undefined}>
        <p>{round.city.explanation[locale]}</p>
        <a href={round.photo.sourceUrl} target="_blank" rel="noopener noreferrer" title={ADASTRA_CREDIT} className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">{t("adastra.record")} {round.photo.id}{round.photo.capturedAt && `, ${round.photo.capturedAt.slice(0, 10)}`}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden /></a>
      </RoundFeedback>
    </VisualStage>
  );
}
