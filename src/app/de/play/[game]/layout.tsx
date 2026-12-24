import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GAMES, getGame } from "@/games/registry";
import { isRetiredGame } from "@/games/retired";
import { GameAbout } from "@/components/game/game-about";
import { gameMetadata } from "@/lib/game-seo";

type Props = { params: Promise<{ game: string }> };

/** Every current game is prerendered; retired ones render on demand, and any other id is a 404. */
export function generateStaticParams() {
  return GAMES.map((game) => ({ game: game.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return gameMetadata((await params).game, "de");
}

export default async function PlayLayout({ children, params }: Props & { children: React.ReactNode }) {
  const { game } = await params;
  if (!getGame(game) && !isRetiredGame(game)) notFound();
  return <>{children}<GameAbout id={game} locale="de" /></>;
}
