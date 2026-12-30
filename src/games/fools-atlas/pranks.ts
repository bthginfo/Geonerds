import { CITIES } from "./names";
import type { Code, LineId, Spot } from "./pages";

export type Prank =
  /** Two countries carry each other's name. */
  | { kind: "names"; a: Code; b: Code }
  | { kind: "flipped"; code: Code; how: "mirrored" | "turned" }
  /** Drawn so many times as large as it is. */
  | { kind: "size"; code: Code; times: number }
  | { kind: "missing"; code: Code }
  /** A copy lies in the sea. */
  | { kind: "twin"; code: Code; to: Spot }
  | { kind: "moved"; code: Code; to: Spot }
  | { kind: "island"; id: string; at: Spot }
  | { kind: "capital"; how: "swapped"; a: Code; b: Code }
  /** The star stands in a foreign country. */
  | { kind: "capital"; how: "strayed"; code: Code; into: Code; to: Spot }
  /** The star stands at a bigger city that is not the capital. */
  | { kind: "capital"; how: "city"; code: Code; city: string }
  | { kind: "flags"; a: Code; b: Code }
  | { kind: "seas"; a: string; b: string }
  | { kind: "line"; how: "shifted"; id: LineId; lat: number }
  /** A line carries another one's name, or two lines on the page have exchanged theirs. */
  | { kind: "line"; how: "renamed" | "swapped"; id: LineId; as: LineId }
  | { kind: "compass"; how: "down" | "left" | "right" | "eastwest" }
  | { kind: "title"; as: string };

export type Kind = Prank["kind"];
export type Layer = "capitals" | "flags" | "plain";

/** Reads one entry of the lists in pages.ts; `spots` holds where its pieces go. */
export function readPrank(text: string, spots: Readonly<Record<string, Spot>>): Prank {
  const [key, what] = text.split(":"), [a, b] = what.split(/[-*>@](?=[^@]*$)/);
  const spot = (): Spot => { const at = spots[text]; if (!at) throw new Error(`No place for ${text}`); return at; };
  switch (key) {
    case "names": return { kind: "names", a, b };
    case "mirrored": case "turned": return { kind: "flipped", code: what, how: key };
    case "size": return { kind: "size", code: a, times: Number(b) };
    case "missing": return { kind: "missing", code: what };
    case "twin": case "moved": return { kind: key, code: what, to: spot() };
    case "island": return { kind: "island", id: what, at: spot() };
    case "capitals": return { kind: "capital", how: "swapped", a, b };
    case "strayed": return { kind: "capital", how: "strayed", code: a, into: b, to: spot() };
    case "city": return { kind: "capital", how: "city", code: CITIES[what].code, city: what };
    case "flags": return { kind: "flags", a, b };
    case "seas": return { kind: "seas", a, b };
    case "shifted": { const [id, lat] = what.split("@"); return { kind: "line", how: "shifted", id: id as LineId, lat: Number(lat) }; }
    case "renamed": case "swapped": return { kind: "line", how: key, id: a as LineId, as: b as LineId };
    case "compass": return { kind: "compass", how: what as "down" };
    case "title": return { kind: "title", as: what };
    default: throw new Error(`Unknown prank ${text}`);
  }
}

/** Countries whose whole outline a page needs, because a prank moves or bends them. */
export const wholeOf = (pranks: readonly Prank[]): Code[] => pranks.flatMap((prank) => (prank.kind === "flipped" || prank.kind === "size" || prank.kind === "twin" || prank.kind === "moved" ? [prank.code] : []));

/** The country a prank is about, for the collection. */
export function subjectOf(prank: Prank): Code | undefined {
  const code = "code" in prank ? prank.code : prank.kind === "names" || prank.kind === "flags" || prank.kind === "capital" ? prank.a : undefined;
  return code?.length === 3 ? code : undefined;
}
