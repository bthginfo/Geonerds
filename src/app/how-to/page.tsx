"use client";

import Link from "next/link";
import { ChevronDown, Play } from "lucide-react";
import { HowToText } from "@/components/game/how-to-text";
import { CoverArt } from "@/components/home/game-art";
import { PageHead } from "@/components/layout/page-head";
import { getGameCategories } from "@/games/categories";
import { GAMES, getGame } from "@/games/registry";
import { useSeason } from "@/hooks/use-season";
import { useT } from "@/i18n/I18nProvider";

/** The rules of every game, grouped by theme. The texts stay in the page, so search engines and in-page search find them. */
export default function HowToPage() {
  const { t, locale } = useT();
  const de = locale === "de";
  const season = useSeason();
  const groups = getGameCategories(null, GAMES, season);

  return (
    <div className="geo-page flex-1">
      <PageHead title={t("nav.howto")} text={de ? "Tippe auf ein Spiel, dann siehst du, wie es geht. Beim Spielen findest du dieselbe Erklärung hinter dem Fragezeichen." : "Tap a game to see how it works. While playing, the question mark opens the same explanation."} />
      <nav aria-label={de ? "Themen" : "Themes"} className="mt-5 flex flex-wrap gap-2">
        {groups.map((group) => <a key={group.id} href={`#${group.id}`} className="inline-flex min-h-11 items-center rounded-full bg-card px-4 text-sm font-semibold ring-1 ring-inset ring-border/60 hover:bg-muted">{group.name[locale]}</a>)}
      </nav>
      {groups.map((group) => (
        <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`} className="scroll-mt-24 pt-9">
          <h2 id={`${group.id}-title`} className="geo-section-title">{group.name[locale]}</h2>
          <ul className="mt-3 grid items-start gap-3 lg:grid-cols-2">
            {group.games.map((id) => (
              <li key={id}>
                <details className="group rounded-3xl bg-card ring-1 ring-inset ring-border/60">
                  <summary className="flex min-h-[4.75rem] cursor-pointer list-none items-center gap-3.5 rounded-3xl p-2.5 pr-4 [&::-webkit-details-marker]:hidden">
                    <CoverArt id={id} gradient={getGame(id)?.gradient} sizes="96px" className="h-14 w-[5.6rem] shrink-0 rounded-2xl" />
                    <h3 className="min-w-0 flex-1 font-semibold leading-snug">{t(`games.${id}.name`)}</h3>
                    <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
                  </summary>
                  <div className="px-4 pb-4 pt-1">
                    <HowToText text={t(`howto.${id}`)} />
                    <Link href={`/play/${id}`} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"><Play className="h-4 w-4 fill-current" aria-hidden />{t("common.play")}<span className="sr-only">: {t(`games.${id}.name`)}</span></Link>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
