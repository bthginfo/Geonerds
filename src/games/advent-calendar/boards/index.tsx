"use client";

import type { Puzzle } from "../puzzles";
import { CandlesBoard, MemoryBoard, RibbonsBoard, ScarfBoard, SwapBoard } from "./craft";
import { FinalBoard } from "./final";
import type { BoardProps } from "./kit";
import { LettersBoard } from "./letters";
import { ParcelBoard, RouteBoard, StarsBoard } from "./maps";
import { PickBoard } from "./pick";
import { CompassBoard, FlightBoard, NorthBoard, OrderBoard } from "./sky";

/** The puzzle behind a door. */
export default function Board({ puzzle, ...rest }: BoardProps<Puzzle>) {
  switch (puzzle.ui) {
    case "pick": return <PickBoard puzzle={puzzle} {...rest} />;
    case "letters": return <LettersBoard puzzle={puzzle} {...rest} />;
    case "stars": return <StarsBoard puzzle={puzzle} {...rest} />;
    case "scarf": return <ScarfBoard puzzle={puzzle} {...rest} />;
    case "ribbons": return <RibbonsBoard puzzle={puzzle} {...rest} />;
    case "compass": return <CompassBoard puzzle={puzzle} {...rest} />;
    case "flight": return <FlightBoard puzzle={puzzle} {...rest} />;
    case "order": return <OrderBoard puzzle={puzzle} {...rest} />;
    case "route": return <RouteBoard puzzle={puzzle} {...rest} />;
    case "candles": return <CandlesBoard puzzle={puzzle} {...rest} />;
    case "memory": return <MemoryBoard puzzle={puzzle} {...rest} />;
    case "swap": return <SwapBoard puzzle={puzzle} {...rest} />;
    case "north": return <NorthBoard puzzle={puzzle} {...rest} />;
    case "parcel": return <ParcelBoard puzzle={puzzle} {...rest} />;
    case "final": return <FinalBoard puzzle={puzzle} {...rest} />;
  }
}
