import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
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
    <section lang={locale} className="game-about mx-auto w-full max-w-xl px-4 pb-12" aria-labelledby="game-about-title">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(gameJsonLd(game, locale)).replace(/</g, "\\u003c") }} />
      <h2 id="game-about-title" className="text-lg font-bold tracking-tight">{de ? `So funktioniert ${about.name}` : `How ${about.name} works`}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{about.howTo}</p>
      <ul className="mt-4 space-y-1.5 text-sm">
        {about.facts.map((fact) => <li key={fact} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />{fact}</li>)}
      </ul>
      {about.related.length > 0 && (
        <>
          <h2 className="mt-8 text-lg font-bold tracking-tight">{de ? "Ähnliche Spiele" : "Similar games"}</h2>
          <ul className="mt-3 overflow-hidden rounded-2xl bg-card">
            {about.related.map((entry) => (
              <li key={entry.id} className="geo-game-row">
                <Link href={`${prefix}/play/${entry.id}`} className="flex min-h-14 items-center gap-3 px-4 py-3 text-sm focus-visible:outline-offset-[-3px]">
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{entry.name}</span><span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{entry.short}</span></span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
