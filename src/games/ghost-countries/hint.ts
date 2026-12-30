import { getCountryByCca3 } from "@/data/countries";
import { windTo, type Wind } from "./compass";
import type { Plane } from "./plane";
import { missing, type Turn } from "./turn";

/** From a wrong country to the nearest one that is still missing: which way, and is it next door? */
export function hintFor(plane: Plane, turn: Turn, code: string): { wind: Wind; close: boolean } | null {
  const from = plane.byCode.get(code);
  if (!from) return null;
  let best: { code: string; far: number } | null = null;
  for (const home of missing(turn)) {
    const land = plane.byCode.get(home);
    if (!land) continue;
    const far = Math.hypot(land.at[0] - from.at[0], land.at[1] - from.at[1]);
    if (!best || far < best.far) best = { code: home, far };
  }
  if (!best) return null;
  return { wind: windTo(from.at, plane.byCode.get(best.code)!.at), close: Boolean(getCountryByCca3(best.code)?.borders.includes(code)) };
}
