import Link from "next/link";
import { CoverArt } from "@/components/home/game-art";
import { getGame } from "@/games/registry";
import { useT } from "@/i18n/I18nProvider";
import { formatNumber } from "@/lib/utils";

/** Games somebody has played, with the best result in each. */
export function GameList({ games }: { games: { id: string; best: number; runs: number }[] }) {
  const { t, locale } = useT();
  const de = locale === "de";
  return (
    <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
      {games.map(({ id, best, runs }) => {
        const game = getGame(id);
        const row = (
          <>
            <CoverArt id={id} gradient={game?.gradient} sizes="96px" className="h-14 w-[5.6rem] shrink-0 rounded-xl" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{t(`games.${id}.name`)}</span>
              <span className="block text-sm text-muted-foreground">{runs} {runs === 1 ? (de ? "Runde" : "run") : (de ? "Runden" : "runs")}</span>
            </span>
            <span className="shrink-0 text-right"><span className="block font-display text-lg font-bold leading-tight tabular-nums">{formatNumber(best, locale)}</span><span className="block text-xs text-muted-foreground">{de ? "Bestwert" : "best"}</span></span>
          </>
        );
        const look = "flex min-h-[4.5rem] min-w-0 items-center gap-3 rounded-2xl py-2 pr-2";
        return <li key={id} className="min-w-0">{game ? <Link href={`/play/${id}`} className={`${look} transition-colors hover:bg-card`}>{row}</Link> : <div className={look}>{row}</div>}</li>;
      })}
    </ul>
  );
}
