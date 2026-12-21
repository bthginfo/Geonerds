import type { Metadata } from "next";
import { GAMES } from "@/games/registry";
import { GameAbout } from "@/components/game/game-about";
import { gameMetadata } from "@/lib/game-seo";

type Props = { params: Promise<{ game: string }> };

/** Every current game is prerendered; other ids (e.g. retired games) still render on demand. */
export function generateStaticParams() {
  return GAMES.map((game) => ({ game: game.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return gameMetadata((await params).game, "de");
}

export default async function PlayLayout({ children, params }: Props & { children: React.ReactNode }) {
  const { game } = await params;
  return <>{children}<GameAbout id={game} locale="de" /></>;
}
