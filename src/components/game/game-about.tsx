import Link from "next/link";
import { Check } from "lucide-react";
import { HowToText } from "@/components/game/how-to-text";
import { CoverArt } from "@/components/home/game-art";
import { getGame } from "@/games/registry";
import { gameAbout, gameJsonLd } from "@/lib/game-seo";
import type { Locale } from "@/lib/types";

/**
 * Server-rendered description below the setup screen. It is readable without
 * JavaScript (search engines, AI assistants) and hidden while a game runs.
 */
export function GameAbout({ id, locale }: { id: string; locale: Locale }) {
  const game = getGame(id);
  if (!game) return null;
  const de = locale === "de";
  const about = gameAbout(game, locale);
  const prefix = de ? "/de" : "";
  return (
    <section lang={locale} className="game-about mx-auto w-full max-w-5xl px-4 pb-12 pt-4 lg:px-5" aria-labelledby="game-about-title">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(gameJsonLd(game, locale)).replace(/</g, "\\u003c") }} />
      <h2 id="game-about-title" className="geo-section-title">{de ? `So funktioniert ${about.name}` : `How ${about.name} works`}</h2>
      <HowToText text={about.howTo} className="mt-2 max-w-3xl" />
      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
        {about.facts.map((fact) => <li key={fact} className="flex items-start gap-2"><Check className="mt-1 h-4 w-4 shrink-0 text-success" aria-hidden />{fact}</li>)}
      </ul>
      {about.related.length > 0 && (
        <>
          <h2 className="geo-section-title mt-10">{de ? "Ähnliche Spiele" : "Similar games"}</h2>
          <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
            {about.related.map((entry) => (
              <li key={entry.id}>
                <Link href={`${prefix}/play/${entry.id}`} className="group block rounded-2xl">
                  <CoverArt id={entry.id} gradient={getGame(entry.id)?.gradient} sizes="(min-width: 1024px) 236px, 46vw" className="aspect-[8/5] w-full rounded-2xl" />
                  <span className="mt-2 block font-semibold leading-snug group-hover:text-primary">{entry.name}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{entry.short}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
