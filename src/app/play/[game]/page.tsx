"use client";

import { useParams } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";
import NotFound from "@/app/not-found";
import { SuggestedGames } from "@/components/home/suggested-games";
import { Loader2 } from "lucide-react";
import type { GameId } from "@/lib/types";
import { getGame } from "@/games/registry";
import { GameShell, type PlayHandlers } from "@/components/game/game-shell";
import { useT } from "@/i18n/I18nProvider";
import { isRetiredGame, RETIRED_GAMES } from "@/games/retired";

function ColorFlagLoading() {
  const { t } = useT();
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="flex flex-1 items-center justify-center gap-2 px-4 py-12 text-sm text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
      <span>{t("common.loading")}</span>
    </div>
  );
}

// Only load the game being played, not the full catalogue and all its datasets.
// Literal import paths let Next produce a separate, preloadable chunk per game.
const FlagGame = dynamic(() => import("@/games/flags/flag-game").then((m) => m.FlagGame), { loading: ColorFlagLoading });
const CapitalsGame = dynamic(() => import("@/games/capitals/capitals-game").then((m) => m.CapitalsGame), { loading: ColorFlagLoading });
const OutlineGame = dynamic(() => import("@/games/outline/outline-game").then((m) => m.OutlineGame), { loading: ColorFlagLoading });
const HigherLowerGame = dynamic(() => import("@/games/higher-lower/higher-lower-game").then((m) => m.HigherLowerGame), { loading: ColorFlagLoading });
const MapClickGame = dynamic(() => import("@/games/map-click/map-click-game").then((m) => m.MapClickGame), { loading: ColorFlagLoading });
const DrawGame = dynamic(() => import("@/games/draw/draw-game").then((m) => m.DrawGame), { loading: ColorFlagLoading });
const BorderChainGame = dynamic(() => import("@/games/border-chain/border-chain-game").then((m) => m.BorderChainGame), { loading: ColorFlagLoading });
const RankingGame = dynamic(() => import("@/games/ranking/ranking-game").then((m) => m.RankingGame), { loading: ColorFlagLoading });
const PinGame = dynamic(() => import("@/games/pin/pin-game").then((m) => m.PinGame), { loading: ColorFlagLoading });
const RouteGame = dynamic(() => import("@/games/route/route-game").then((m) => m.RouteGame), { loading: ColorFlagLoading });
const WatersGame = dynamic(() => import("@/games/waters/waters-game").then((m) => m.WatersGame), { loading: ColorFlagLoading });
const NeighborsGame = dynamic(() => import("@/games/neighbors/neighbors-game").then((m) => m.NeighborsGame), { loading: ColorFlagLoading });
const OriginGame = dynamic(() => import("@/games/origin/origin-game").then((m) => m.OriginGame), { loading: ColorFlagLoading });
const NameAllGame = dynamic(() => import("@/games/nameall/name-all-game").then((m) => m.NameAllGame), { loading: ColorFlagLoading });
const GeoNerdGame = dynamic(() => import("@/games/geonerd/geonerd-game").then((m) => m.GeoNerdGame), { loading: ColorFlagLoading });
const JigsawGame = dynamic(() => import("@/games/jigsaw/jigsaw-game").then((m) => m.JigsawGame), { loading: ColorFlagLoading });
const ConnectionsGame = dynamic(() => import("@/games/connections/connections-game").then((m) => m.ConnectionsGame), { loading: ColorFlagLoading });
const GridGame = dynamic(() => import("@/games/grid/grid-game").then((m) => m.GridGame), { loading: ColorFlagLoading });
const MinesweeperGame = dynamic(() => import("@/games/minesweeper/minesweeper-game").then((m) => m.MinesweeperGame), { loading: ColorFlagLoading });
const FlagPieGame = dynamic(() => import("@/games/flag-pie/flag-pie-game").then((m) => m.FlagPieGame), { loading: ColorFlagLoading });
const FlagMosaicGame = dynamic(() => import("@/games/flag-mosaic/flag-mosaic-game").then((m) => m.FlagMosaicGame), { loading: ColorFlagLoading });
const CountryRadarGame = dynamic(() => import("@/games/country-radar/country-radar-game").then((m) => m.CountryRadarGame), { loading: ColorFlagLoading });
const AdastraGame = dynamic(() => import("@/games/adastra/adastra-game").then((m) => m.AdastraGame), { loading: ColorFlagLoading });

const ColorFlagGame = dynamic(
  () => import("@/games/colorflag/color-flag-game").then((module) => module.ColorFlagGame),
  { loading: ColorFlagLoading },
);

const AtlasMatchGame = dynamic(
  () => import("@/games/atlas-match/atlas-match-game").then((module) => module.AtlasMatchGame),
  { loading: ColorFlagLoading },
);

const GeoGroupsGame = dynamic(() => import("@/games/geo-groups/geo-groups-game").then((m) => m.GeoGroupsGame), { loading: ColorFlagLoading });
const LetterAtlasGame = dynamic(() => import("@/games/letter-atlas/letter-atlas-game").then((m) => m.LetterAtlasGame), { loading: ColorFlagLoading });
const PlaceTrailsGame = dynamic(() => import("@/games/place-trails/place-trails-game").then((m) => m.PlaceTrailsGame), { loading: ColorFlagLoading });
const GeoBracketsGame = dynamic(() => import("@/games/geo-brackets/geo-brackets-game").then((m) => m.GeoBracketsGame), { loading: ColorFlagLoading });
const AtlasBlastGame = dynamic(() => import("@/games/atlas-blast/atlas-blast-game").then((m) => m.AtlasBlastGame), { loading: ColorFlagLoading });

const RareFindsGame = dynamic(() => import("@/games/rare-finds/rare-finds-game").then((m) => m.RareFindsGame), { loading: ColorFlagLoading });

const CityFinderGame = dynamic(() => import("@/games/city-finder/city-finder-game").then((m) => m.CityFinderGame), { loading: ColorFlagLoading });

const FlagScratchGame = dynamic(() => import("@/games/flag-scratch/flag-scratch-game").then((m) => m.FlagScratchGame), { loading: ColorFlagLoading });

const FivePinsGame = dynamic(() => import("@/games/five-pins/five-pins-game").then((m) => m.FivePinsGame), { loading: ColorFlagLoading });
const SkyCourierGame = dynamic(() => import("@/games/sky-courier/sky-courier-game").then((m) => m.SkyCourierGame), { loading: ColorFlagLoading });
const ChickParadeGame = dynamic(() => import("@/games/chick-parade/chick-parade-game").then((m) => m.ChickParadeGame), { loading: ColorFlagLoading });
const SunsetLanternsGame = dynamic(() => import("@/games/sunset-lanterns/sunset-lanterns-game").then((m) => m.SunsetLanternsGame), { loading: ColorFlagLoading });
const JourneyHomeGame = dynamic(() => import("@/games/journey-home/journey-home-game").then((m) => m.JourneyHomeGame), { loading: ColorFlagLoading });
const HalfwayHeartsGame = dynamic(() => import("@/games/halfway-hearts/halfway-hearts-game").then((m) => m.HalfwayHeartsGame), { loading: ColorFlagLoading });
const PowderPlanetGame = dynamic(() => import("@/games/powder-planet/powder-planet-game").then((m) => m.PowderPlanetGame), { loading: ColorFlagLoading });
const FoolsAtlasGame = dynamic(() => import("@/games/fools-atlas/fools-atlas-game").then((m) => m.FoolsAtlasGame), { loading: ColorFlagLoading });
const MidsummerSunGame = dynamic(() => import("@/games/midsummer-sun/midsummer-sun-game").then((m) => m.MidsummerSunGame), { loading: ColorFlagLoading });
const SeaOfLightsGame = dynamic(() => import("@/games/sea-of-lights/sea-of-lights-game").then((m) => m.SeaOfLightsGame), { loading: ColorFlagLoading });
const GhostCountriesGame = dynamic(() => import("@/games/ghost-countries/ghost-countries-game").then((m) => m.GhostCountriesGame), { loading: ColorFlagLoading });
const AdventCalendarGame = dynamic(() => import("@/games/advent-calendar/advent-calendar-game").then((m) => m.AdventCalendarGame), { loading: ColorFlagLoading });
const SleighDropGame = dynamic(() => import("@/games/sleigh-drop/sleigh-drop-game").then((m) => m.SleighDropGame), { loading: ColorFlagLoading });
const AdventDoorsGame = dynamic(() => import("@/games/advent-doors/advent-doors-game").then((m) => m.AdventDoorsGame), { loading: ColorFlagLoading });
const MidnightChaseGame = dynamic(() => import("@/games/midnight-chase/midnight-chase-game").then((m) => m.MidnightChaseGame), { loading: ColorFlagLoading });
const FlagFireworksGame = dynamic(() => import("@/games/flag-fireworks/flag-fireworks-game").then((m) => m.FlagFireworksGame), { loading: ColorFlagLoading });
const SizeUpGame = dynamic(() => import("@/games/size-up/size-up-game").then((m) => m.SizeUpGame), { loading: ColorFlagLoading });
const CountryGolfGame = dynamic(() => import("@/games/country-golf/country-golf-game").then((m) => m.CountryGolfGame), { loading: ColorFlagLoading });
const BalloonVoyageGame = dynamic(() => import("@/games/balloon-voyage/balloon-voyage-game").then((m) => m.BalloonVoyageGame), { loading: ColorFlagLoading });
const WorldEmpireGame = dynamic(() => import("@/games/world-empire/world-empire-game").then((m) => m.WorldEmpireGame), { loading: ColorFlagLoading });
const SpeedDuelGame = dynamic(() => import("@/games/speed-duel/speed-duel-game").then((m) => m.SpeedDuelGame), { loading: ColorFlagLoading });

const COMPONENTS: Partial<Record<GameId, (h: PlayHandlers) => React.ReactNode>> = {
  jigsaw: (h) => <JigsawGame {...h} />,
  connections: (h) => <ConnectionsGame {...h} />,
  flags: (h) => <FlagGame {...h} />,
  capitals: (h) => <CapitalsGame {...h} />,
  outline: (h) => <OutlineGame {...h} />,
  "higher-lower": (h) => <HigherLowerGame {...h} />,
  "map-click": (h) => <MapClickGame {...h} />,
  draw: (h) => <DrawGame {...h} />,
  "border-chain": (h) => <BorderChainGame {...h} />,
  grid: (h) => <GridGame {...h} />,
  minesweeper: (h) => <MinesweeperGame {...h} />,
  ranking: (h) => <RankingGame {...h} />,
  pin: (h) => <PinGame {...h} />,
  route: (h) => <RouteGame {...h} />,
  waters: (h) => <WatersGame {...h} />,
  neighbors: (h) => <NeighborsGame {...h} />,
  origin: (h) => <OriginGame {...h} />,
  nameall: (h) => <NameAllGame {...h} />,
  colorflag: (h) => <ColorFlagGame {...h} />,
  millionaire: (h) => <GeoNerdGame {...h} />,
  "flag-pie": (h) => <FlagPieGame {...h} />,
  "flag-mosaic": (h) => <FlagMosaicGame {...h} />,
  "country-radar": (h) => <CountryRadarGame {...h} />,
  adastra: (h) => <AdastraGame {...h} />,
  "atlas-match": (h) => <AtlasMatchGame {...h} />,
  "geo-groups": (h) => <GeoGroupsGame {...h} />,
  "letter-atlas": (h) => <LetterAtlasGame {...h} />,
  "place-trails": (h) => <PlaceTrailsGame {...h} />,
  "geo-brackets": (h) => <GeoBracketsGame {...h} />,
  "atlas-blast": (h) => <AtlasBlastGame {...h} />,
  "rare-finds": (h) => <RareFindsGame {...h} />,
  "city-finder": (h) => <CityFinderGame {...h} />,
  "flag-scratch": (h) => <FlagScratchGame {...h} />,
  "five-pins": (h) => <FivePinsGame {...h} />,
  "sky-courier": (h) => <SkyCourierGame {...h} />,
  "sleigh-drop": (h) => <SleighDropGame {...h} />,
  "chick-parade": (h) => <ChickParadeGame {...h} />,
  "sunset-lanterns": (h) => <SunsetLanternsGame {...h} />,
  "journey-home": (h) => <JourneyHomeGame {...h} />,
  "halfway-hearts": (h) => <HalfwayHeartsGame {...h} />,
  "powder-planet": (h) => <PowderPlanetGame {...h} />,
  "fools-atlas": (h) => <FoolsAtlasGame {...h} />,
  "midsummer-sun": (h) => <MidsummerSunGame {...h} />,
  "sea-of-lights": (h) => <SeaOfLightsGame {...h} />,
  "ghost-countries": (h) => <GhostCountriesGame {...h} />,
  "advent-calendar": (h) => <AdventCalendarGame {...h} />,
  "advent-doors": (h) => <AdventDoorsGame {...h} />,
  "midnight-chase": (h) => <MidnightChaseGame {...h} />,
  "flag-fireworks": (h) => <FlagFireworksGame {...h} />,
  "size-up": (h) => <SizeUpGame {...h} />,
  "country-golf": (h) => <CountryGolfGame {...h} />,
  "balloon-voyage": (h) => <BalloonVoyageGame {...h} />,
  "world-empire": (h) => <WorldEmpireGame {...h} />,
  "speed-duel": (h) => <SpeedDuelGame {...h} />,
};

export default function PlayPage() {
  const params = useParams<{ game: string }>();
  const { locale } = useT();
  const config = getGame(params.game);

  const render = config ? COMPONENTS[config.id] : undefined;
  if (!config || !render) {
    if (!isRetiredGame(params.game)) return <NotFound />;
    const de = locale === "de";
    return (
      <div className="geo-page flex flex-1 flex-col items-center justify-center text-center">
        <h1 className="text-balance font-display text-4xl font-bold leading-none sm:text-5xl">{RETIRED_GAMES[params.game][locale]}</h1>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted-foreground sm:text-base">
          {de ? "Dieses Spiel ist nicht mehr im Programm. Deine Punkte, Abzeichen und alten Duelle bleiben erhalten." : "This game is no longer in the lineup. Your points, badges and past duels are kept."}
        </p>
        <Link href="/" className="mt-5 inline-flex min-h-12 items-center rounded-2xl bg-primary px-6 font-semibold text-primary-foreground">{de ? "Alle Spiele ansehen" : "See all games"}</Link>
        <SuggestedGames />
      </div>
    );
  }

  return <GameShell gameId={config.id}>{render}</GameShell>;
}
