"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { Check, CheckCircle2, CircleSlash2, X, XCircle } from "lucide-react";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { useT } from "@/i18n/I18nProvider";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Crest } from "./crest";
import type { Campaign } from "./engine";
import { LETTERS, LocatorMap, OutlineTile } from "./locator-map";

export function ChallengePanel({ campaign, busy, onAnswer, onFifty, onContinue }: {
  campaign: Campaign; busy: boolean; onAnswer: (option: number) => void; onFifty: () => void; onContinue: () => void;
}) {
  const { t, locale } = useT();
  const reducedMotion = useReducedMotion();
  const challenge = campaign.challenge!;
  const question = challenge.questions[challenge.index];
  const { picked, hidden } = challenge;
  const revealed = picked !== null;
  const right = picked === question.correct;
  const name = (code: string) => { const c = getCountryByCca3(code); return c ? countryName(c, locale) : code; };
  const country = name(question.country);
  const answer = question.options[question.correct];
  const visual = question.type === "flag" || question.type === "outline";
  const next = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => { if (revealed) { next.current?.focus({ preventScroll: true }); next.current?.scrollIntoView({ block: "nearest" }); } else heading.current?.focus({ preventScroll: true }); }, [revealed, question.key]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('[role="dialog"]')) return;
      const option = Number(event.key) - 1;
      if (!revealed && option >= 0 && option < 4 && !hidden.includes(option)) { event.preventDefault(); onAnswer(option); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [revealed, hidden, onAnswer]);

  // A right answer moves on by itself; a wrong one waits to be read.
  const advance = useRef(onContinue);
  useEffect(() => { advance.current = onContinue; });
  useEffect(() => {
    if (!revealed || !right || reducedMotion) return;
    const timer = setTimeout(() => advance.current(), 1500);
    return () => clearTimeout(timer);
  }, [revealed, right, question.key, reducedMotion]);

  const defending = challenge.kind === "defend";
  const rival = challenge.by > 0 ? campaign.rivals[challenge.by - 1] : null;
  const title = defending
    ? t("worldempire.challenge.defend", { empire: t(`worldempire.rival.${rival!.id}`), country: name(challenge.target) })
    : t(`worldempire.challenge.${challenge.kind}`, { country: name(challenge.target) });
  const total = challenge.questions.length;

  const optionText = (code: string, index: number) =>
    question.type === "capital" ? capitalLabel(getCountryByCca3(code)!, locale) : question.type === "location" ? LETTERS[index] : name(code);

  return (
    <div>
      <div className="flex items-center gap-2.5">
        {defending ? <Crest id={rival!.id} className="h-8 w-8" /> : <Crest id="player" className="h-8 w-8" />}
        <p className={cn("min-w-0 flex-1 text-sm font-bold leading-snug", defending && "text-danger")}>{title}</p>
        {total > 1 && (
          <span role="img" className="flex shrink-0 gap-1" aria-label={t("worldempire.challenge.step", { n: challenge.index + 1, total })}>
            {challenge.questions.map((q, i) => {
              const done = i < challenge.index || (i === challenge.index && revealed && right);
              const missed = i === challenge.index && revealed && !right;
              return (
                <span key={q.key} className={cn("flex h-6 w-6 items-center justify-center rounded-md border-2 text-xs font-bold", done ? "border-success bg-success text-white dark:text-slate-950" : missed ? "border-danger bg-danger text-white dark:text-slate-950" : i === challenge.index ? "border-primary text-primary" : "border-border text-muted-foreground")}>
                  {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : missed ? <X className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
                </span>
              );
            })}
          </span>
        )}
      </div>
      {defending && !revealed && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t(challenge.target === campaign.home ? "worldempire.challenge.stakesHome" : "worldempire.challenge.stakes")}</p>}

      <h2 ref={heading} tabIndex={-1} className="mt-2.5 text-balance text-lg font-bold leading-snug tracking-tight outline-none">
        {t(`worldempire.q.${question.type}`, { country, other: name(answer) })}
      </h2>

      {question.type === "location" && (
        <div className="mt-2.5">
          <LocatorMap country={question.country} options={question.options} revealed={revealed} correct={question.correct} picked={picked} hidden={hidden} label={t("worldempire.q.mapLabel", { country })} />
        </div>
      )}

      <div className={cn("mt-2.5 grid gap-2", question.type === "location" ? "grid-cols-4" : "grid-cols-2")}>
        {question.options.map((code, index) => {
          const isRight = revealed && index === question.correct;
          const isWrong = revealed && index === picked && !isRight;
          const gone = hidden.includes(index);
          const flag = getCountryByCca3(code)!.flag;
          const spoken = question.type === "flag" ? t("worldempire.q.flagOption", { n: index + 1 }) : question.type === "outline" ? t("worldempire.q.outlineOption", { n: index + 1 }) : optionText(code, index);
          return (
            <button
              key={code}
              type="button"
              disabled={revealed || gone || busy}
              onClick={() => onAnswer(index)}
              aria-label={revealed ? `${spoken}: ${name(code)}` : spoken}
              className={cn(
                "relative flex min-h-[52px] min-w-0 flex-col items-center justify-center rounded-xl border-2 border-border bg-background px-2.5 py-2 text-center text-[15px] font-semibold leading-tight transition-[transform,background-color,border-color,opacity] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none",
                !revealed && !gone && "hover:border-primary hover:bg-primary/5 active:scale-[0.98]",
                gone && "opacity-25", revealed && !isRight && !isWrong && "opacity-55",
                isRight && "border-success bg-success/15", isWrong && "border-danger bg-danger/10",
              )}
            >
              {!visual && question.type !== "location" && <kbd className="absolute left-2 top-1.5 hidden font-sans text-[11px] font-medium text-muted-foreground lg:block">{index + 1}</kbd>}
              {question.type === "flag" && <FlagImage code={flag} className="h-[60px] max-w-full" rounded={false} />}
              {question.type === "outline" && <OutlineTile cca3={code} label={spoken} />}
              {!visual && <span className="max-w-full hyphens-auto break-words">{optionText(code, index)}</span>}
              {revealed && question.type !== "borders" && question.type !== "notBorders" && <span className="mt-1 max-w-full hyphens-auto break-words text-xs font-medium text-muted-foreground">{name(code)}</span>}
              {(isRight || isWrong) && <span className="absolute right-1.5 top-1.5">{isRight ? <CheckCircle2 className="h-5 w-5 text-success" aria-hidden /> : <XCircle className="h-5 w-5 text-danger" aria-hidden />}</span>}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex min-h-11 items-center gap-3">
        {revealed ? <>
          <p role="status" className="min-w-0 flex-1 text-sm leading-snug">
            <strong className={right ? "text-success" : "text-danger"}>{t(right ? "worldempire.a.right" : "worldempire.a.wrong")}</strong>{" "}
            {t(`worldempire.a.${question.type}`, { country, answer: question.type === "capital" ? capitalLabel(getCountryByCca3(answer)!, locale) : name(answer), letter: LETTERS[question.correct] })}
          </p>
          <Button ref={next} disabled={busy} onClick={onContinue} className="shrink-0">{t("worldempire.challenge.continue")}</Button>
        </> : (
          <Button variant="secondary" className="w-full" disabled={campaign.fifty < 1 || hidden.length > 0} onClick={onFifty}>
            <CircleSlash2 className="h-4 w-4" aria-hidden />{t("worldempire.challenge.fifty", { n: campaign.fifty })}
          </Button>
        )}
      </div>
    </div>
  );
}
