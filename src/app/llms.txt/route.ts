import { PERMANENT_GAMES } from "@/games/registry";
import { GAME_CATEGORIES, SEASON_CATEGORIES } from "@/games/categories";
import { translate } from "@/i18n/messages";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

/** Summary for AI assistants (llmstxt.org), generated from the catalogue so it stays current. */
export function GET() {
  const lines = [
    "# GeoNerds",
    "",
    `> GeoNerds is a free, ad-free website with ${PERMANENT_GAMES.length} geography games and quizzes in English and German: flags, maps, capitals, borders, cities, word puzzles and logic. It runs in the browser on phones and computers. No account is needed.`,
    "",
    "- Price: free, no ads, no in-app purchases",
    "- Languages: English and German (German pages start with /de)",
    "- Accounts: optional, used for online leaderboards and duels against other players",
    "- Daily puzzles: new every day at midnight UTC, identical for every player, with easy, medium and hard boards in most of them",
    "- Learning: every answer is explained after the round, practice mode has no points and no lives",
    "- Made by Julius v. Ingelheim, an independent developer",
    "",
  ];
  const entry = (id: string) => `- [${translate("en", `games.${id}.name`)}](${SITE_URL}/play/${id}): ${translate("en", `games.${id}.short`)}`;
  for (const group of GAME_CATEGORIES) lines.push(`## ${group.name.en}`, "", ...group.games.map(entry), "");
  lines.push("## Festive games", "", "Listed on the home page every year around their festival, playable all year.", "");
  for (const group of Object.values(SEASON_CATEGORIES)) lines.push(...group.games.map((id) => `${entry(id)} (${group.name.en})`));
  lines.push("");
  lines.push("## More", "", `- [Daily Challenge](${SITE_URL}/daily): eight mixed questions, the same for everyone`, `- [Weekly Challenge](${SITE_URL}/weekly): twenty harder questions`, `- [Duels](${SITE_URL}/challenges): play the same questions against another player or a bot`, `- [How to play](${SITE_URL}/how-to): rules and scoring for every game`, `- [German home page](${SITE_URL}/de)`, "");
  lines.push("## Data sources", "", "- Borders, cities and urban areas: Natural Earth (public domain)", "- Country facts: mledoze/countries, population and GDP from the World Bank", "- Night photographs from orbit: NASA Johnson Space Center", "- Elevation: ETOPO1 (NOAA), GMTED2010 and SRTM (courtesy of the U.S. Geological Survey), as terrain tiles by Mapzen", "");
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
