import type { Code, LineId, Side, Spot } from "./pages";
import data from "./places.json";

/** Where everything printed on a page stands. Worked out by a program and looked over by hand; check.test.ts proves that nothing collides. */
export interface Places {
  /** Middle of every country's name on pages with flags or plain ones. */
  names: Readonly<Record<Code, Spot>>;
  /** The same on pages with capitals. */
  seats: Readonly<Record<Code, Spot>>;
  /** Side of the name the flag stands on, side of the star the capital's name stands on. */
  flags: Readonly<Record<Code, Side>>;
  capitals: Readonly<Record<Code, Side>>;
  seas: Readonly<Record<string, Spot>>;
  /** Longitude at which a line carries its name. */
  lines: Readonly<Partial<Record<LineId, number>>>;
  compass: Spot;
  /** Targets of countries that move, of copies, islands and strayed stars, by the text of the prank. */
  spots: Readonly<Record<string, Spot>>;
  cities: Readonly<Record<string, Side>>;
}

export const PLACES = data as unknown as Readonly<Record<string, Places>>;
