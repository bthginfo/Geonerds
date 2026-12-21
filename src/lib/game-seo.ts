import type { Metadata } from "next";
import { getGame, type GameConfig } from "@/games/registry";
import { GAME_CATEGORIES } from "@/games/categories";
import { isRetiredGame } from "@/games/retired";
import { translate } from "@/i18n/messages";
import { SITE_URL } from "@/lib/site";
import type { Locale } from "@/lib/types";

const prefix = (locale: Locale) => (locale === "de" ? "/de" : "");

export function gameMetadata(id: string, locale: Locale): Metadata {
  const game = getGame(id);
  if (!game) return { title: isRetiredGame(id) ? translate(locale, `games.${id}.name`) : "GeoNerds", robots: { index: false, follow: true } };
  const name = translate(locale, `games.${id}.name`);
  const short = translate(locale, `games.${id}.short`);
  const path = `${prefix(locale)}/play/${id}`;
  const description = locale === "de"
    ? `${short} Kostenlos online spielen, ohne Anmeldung und ohne Werbung, auf Handy und Computer.`
    : `${short} Free to play online, no sign-up and no ads, on phone and desktop.`;
  return {
    title: locale === "de" ? `${name} – kostenlos online spielen` : `${name} – free online geography game`,
    description,
    alternates: { canonical: path, languages: { en: `/play/${id}`, de: `/de/play/${id}`, "x-default": `/play/${id}` } },
    openGraph: { type: "website", siteName: "GeoNerds", title: `${name} · GeoNerds`, description: short, url: path, locale: locale === "de" ? "de_DE" : "en_US" },
    twitter: { card: "summary_large_image", title: `${name} · GeoNerds`, description: short },
  };
}

export interface GameAboutContent {
  name: string;
  short: string;
  howTo: string;
  facts: string[];
  category: string;
  related: { id: string; name: string; short: string }[];
}

/** Plain facts about one game, taken from the registry so they cannot drift from the product. */
export function gameAbout(game: GameConfig, locale: Locale): GameAboutContent {
  const de = locale === "de";
  const t = (key: string) => translate(locale, key);
  const group = GAME_CATEGORIES.find((category) => category.games.includes(game.id));
  const facts = [de ? "Kostenlos, ohne Werbung und ohne Konto" : "Free, no ads and no account needed"];
  if (game.variants?.options.includes("daily")) facts.push(de ? "Jeden Tag ein neues Rätsel, für alle dasselbe, dazu ein Endlos-Modus" : "A new daily puzzle, the same for everyone, plus an endless mode");
  if (game.supportsDifficulty) facts.push(de ? "Drei Stufen: leicht, mittel, schwer" : "Three levels: easy, medium, hard");
  if (game.modes && game.modes.length > 1) facts.push(de ? "Antworten auswählen oder selbst eintippen" : "Pick an answer or type it yourself");
  if (game.supportsTimed) facts.push(de ? "Auf Wunsch mit Zeitlimit" : "Optional timer");
  facts.push(de ? "Auf Deutsch und Englisch, auf Handy, Tablet und Computer" : "In English and German, on phone, tablet and computer");
  return {
    name: t(`games.${game.id}.name`), short: t(`games.${game.id}.short`), howTo: t(`howto.${game.id}`), facts,
    category: group?.name[locale] ?? "",
    related: (group?.games ?? []).filter((id) => id !== game.id).slice(0, 4).map((id) => ({ id, name: t(`games.${id}.name`), short: t(`games.${id}.short`) })),
  };
}

export function gameJsonLd(game: GameConfig, locale: Locale) {
  const about = gameAbout(game, locale);
  const home = `${SITE_URL}${prefix(locale)}`;
  const url = `${home}/play/${game.id}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["VideoGame", "WebApplication"], name: about.name, url, description: about.short, inLanguage: locale,
        genre: ["Geography", "Educational", about.category].filter(Boolean), gamePlatform: "Web browser", operatingSystem: "Any",
        applicationCategory: "GameApplication", playMode: "SinglePlayer", isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" }, isPartOf: { "@id": `${SITE_URL}/#website` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "GeoNerds", item: home },
          { "@type": "ListItem", position: 2, name: about.name, item: url },
        ],
      },
    ],
  };
}
