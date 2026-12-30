import { resolveTap, type TapResult } from "@/components/map/tap-target";
import { sizeOf, type Spot } from "@/games/jigsaw/region";
import { fromScreen, type Size, type View } from "./camera";
import { DOT_PX, dotsOf } from "./night-map";
import { landsNear, type Land, type Plane } from "./plane";

/** Which country a finger or a pointer means. */

const FINGER_PX = 18, POINTER_PX = 3;
/** Dots farther away than this do not matter. */
const DOT_REACH_PX = 60;

const sizeOn = (land: Land, view: View) => sizeOf(land.main) * view.k;

export function aimAt(plane: Plane, view: View, size: Size, point: Spot, { touch, canZoom }: { touch: boolean; canZoom: boolean }): TapResult {
  const near = landsNear(plane, fromScreen(view, size, point), (touch ? FINGER_PX : POINTER_PX) / view.k);
  const target = ({ land }: { land: Land }) => ({ ccn3: land.code!, size: sizeOn(land, view) });
  const dots = dotsOf(plane, view, size)
    .map(({ land, at: [x, y] }) => ({ ccn3: land.code!, x, y, distance: Math.hypot(x - point[0], y - point[1]) }))
    .filter((dot) => dot.distance < DOT_REACH_PX);
  const direct = near[0]?.distance === 0 ? target(near[0]) : null;
  return resolveTap({ dots, dotRadius: DOT_PX, direct, around: near.map(target), touch, canZoom });
}
