import type { GameConfig } from "@/games/registry";
import { cn } from "@/lib/utils";

/** Bump after rebuilding covers, so that browsers fetch the new pictures. */
const COVER_VERSION = 1;

export function coverUrl(id: string, width: 480 | 960): string {
  return `/covers/${id}-${width}.webp?v=${COVER_VERSION}`;
}

/** The picture of a game (scripts/covers). Decorative: the name always stands next to it. */
export function CoverArt({ id, gradient, className, sizes = "(min-width: 1024px) 270px, 46vw", eager = false }: { id: string; gradient?: string; className?: string; sizes?: string; eager?: boolean }) {
  return (
    <span aria-hidden="true" className={cn("relative block overflow-hidden bg-gradient-to-br", gradient ?? "from-sky-500 to-indigo-600", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={coverUrl(id, 480)} srcSet={`${coverUrl(id, 480)} 480w, ${coverUrl(id, 960)} 960w`} sizes={sizes}
        width={480} height={300} alt="" decoding="async" loading={eager ? "eager" : "lazy"}
        className="absolute inset-0 h-full w-full object-cover"
      />
    </span>
  );
}

export function GameArt({ game, ...rest }: { game: Pick<GameConfig, "id" | "gradient">; className?: string; sizes?: string; eager?: boolean }) {
  return <CoverArt id={game.id} gradient={game.gradient} {...rest} />;
}
