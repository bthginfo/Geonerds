import { SITE_URL } from "@/lib/site";
import type { MetadataRoute } from "next";
import { GAMES } from "@/games/registry";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes = ["", "/daily", "/weekly", "/collection", "/leaderboard", "/challenges", "/badges", "/how-to", "/privacy", "/impressum"].map(
    (path) => ({
      url: `${SITE_URL}${path}`,
      changeFrequency: "weekly" as const,
      priority: path === "" ? 1 : 0.6,
    })
  );

  // English and German game pages name each other, so both can rank in their language.
  const languages = (path: string) => ({ languages: { en: `${SITE_URL}${path}`, de: `${SITE_URL}/de${path}` } });
  const gameRoutes = GAMES.flatMap((g) => ["", "/de"].map((prefix) => ({
    url: `${SITE_URL}${prefix}/play/${g.id}`,
    changeFrequency: "monthly" as const,
    priority: 0.8,
    alternates: languages(`/play/${g.id}`),
  })));
  gameRoutes.push({ url: `${SITE_URL}/de`, changeFrequency: "monthly", priority: 1, alternates: languages("") });

  return [...staticRoutes, ...gameRoutes];
}
