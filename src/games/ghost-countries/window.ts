import { COUNTRIES } from "@/data/countries";
import { boxOf, type Box, type Spot, type World } from "@/games/jigsaw/region";
import { createSeededRandom } from "@/lib/random";
import type { Ghost } from "./ghosts";
import { featureOf, landAt, layFlat, projector, type Land, type Plane } from "./plane";
import { REGIONS, type Region } from "./regions";

/**
 * Moves the window of a region for one round. The windows are cut around the countries in play,
 * so the country in the middle would be the answer far too often, and the lantern starts there.
 */

const KM_PER_DEGREE = 111.195, RAD = Math.PI / 180, TRIES = 30;
/** Where countries in play may lie, as parts of the window. Below come the hint and the answer. */
const FREE: Box = [[-0.36, -0.34], [0.36, 0.28]];
/** From here on the zoom buttons could cover a small country. */
const CORNER: Spot = [0.2, 0.1];
/** Fewer countries than this would leave nothing to think about. */
const OTHERS = 6;
/** In so many rounds the answer is not in the middle. Never would be a clue as well. */
const SHY = 0.88;

const lerp = (low: number, high: number, t: number) => low + (high - low) * t;

/** How far the countries may move along one axis so that all of them stay where they can be seen. A large one may run a little out of the window. */
function range(points: readonly number[], [low, high]: Spot, free: Spot, length: number): Spot | null {
  const edge = length * 0.485 + (high - low) * 0.18, from = Math.max(free[0] * length - Math.min(...points), -edge - low), to = Math.min(free[1] * length - Math.max(...points), edge - high);
  return from < to ? [from, to] : null;
}

/** Counts the countries around those in play and tells whether one of these is the nearest to the middle. */
function lookAt(region: Region, codes: ReadonlySet<string>): { others: number; middle: boolean } {
  const project = projector(region);
  let others = 0, least = Infinity, middle = false;
  for (const { cca3, latlng } of COUNTRIES) {
    if (!latlng) continue;
    const [x, y] = project([latlng[1], latlng[0]]), far = Math.hypot(x, y), inPlay = codes.has(cca3);
    if (!inPlay && Math.abs(x) < region.wide * 0.47 && Math.abs(y) < region.tall * 0.47) others++;
    if (far < least) { least = far; middle = inPlay; }
  }
  return { others, middle };
}

/** Points spread over the window, as parts of it. */
const SAMPLES = [-0.4, -0.2, 0, 0.2, 0.4].flatMap((x) => [-0.36, -0.12, 0.12, 0.36].map((y): Spot => [x, y]));
/** How much of the window is land once the map in it has moved by (dx, dy). */
const landShare = (plane: Plane, dx: number, dy: number) => SAMPLES.filter(([x, y]) => landAt(plane, [x * plane.region.wide - dx, y * plane.region.tall - dy])).length / SAMPLES.length;

/** The window for a ghost: the same one for everybody who plays the same run. */
export function windowFor(world: World, ghost: Ghost, seed: string): Region {
  const random = createSeededRandom(`ghost-countries:window:${seed}:${ghost.id}`), region = REGIONS[ghost.region], { wide, tall, at: [lng, lat] } = region;
  const codes = new Set([...ghost.today, ...(ghost.also ?? [])]), inPlay = (land: Land) => land.code !== null && codes.has(land.code);
  const plane = layFlat(world.list, region), lands = [...codes].flatMap((code) => plane.byCode.get(code) ?? []), extra = ghost.spot ? [plane.project(ghost.spot.at)] : [], homes = [...codes].flatMap((code) => featureOf(world, code) ?? []);
  const points = [...lands.map((land) => land.at), ...extra], [[x0, y0], [x1, y1]] = boxOf([...lands.map((land) => land.main), extra]);
  const across = range(points.map(([x]) => x), [x0, x1], [FREE[0][0], FREE[1][0]], wide), down = range(points.map(([, y]) => y), [y0, y1], [FREE[0][1], FREE[1][1]], tall);
  const enough = Math.min(OTHERS, lookAt(region, codes).others), shy = random() < SHY, ground = Math.min(0.5, landShare(plane, 0, 0) * 0.8);
  let best = region, most = 0;
  for (let i = 0; i < TRIES && most < 3; i++) {
    const dx = across ? lerp(...across, random()) : 0, dy = down ? lerp(...down, random()) : 0;
    if (points.some(([x, y]) => x + dx > CORNER[0] * wide && y + dy > CORNER[1] * tall)) continue;
    const north = lat + dy / KM_PER_DEGREE, moved: Region = { ...region, at: [lng - dx / (KM_PER_DEGREE * Math.cos(north * RAD)), north] };
    const { others, middle } = lookAt(moved, codes), under = landAt(plane, [-dx, -dy]);
    if (others < enough) continue;
    // Best of all, the light begins on another country, and there is more to see than the sea.
    const worth = shy && (middle || (under && inPlay(under))) ? 1 : under && landShare(plane, dx, dy) >= ground ? 3 : 2;
    if (worth <= most) continue;
    // The round earth bends the way a little, and a country of islands could suddenly show another one of them.
    const after = layFlat(homes, moved).lands, stays = ({ code, at: [x, y] }: Land) => {
      const now = after.find((land) => land.code === code)?.at;
      return now && Math.abs(now[0]) < wide * 0.42 && Math.abs(now[1]) < tall * 0.42 && Math.hypot(now[0] - x - dx, now[1] - y - dy) < Math.max(wide, tall) * 0.12;
    };
    if (lands.every(stays)) { best = moved; most = worth; }
  }
  return best;
}
