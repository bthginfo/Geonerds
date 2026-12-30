import type { Difficulty } from "@/lib/types";
import type { Recent } from "@/games/recent";
import { createSeededRandom } from "@/lib/random";
import { shuffle } from "@/lib/utils";
import { GHOSTS, keyOf, type Ghost } from "./ghosts";

/** Chooses the ten ghosts of a run and their order. */

export const RUN_LENGTH = 10;
/** Broken countries before the big one at the end. */
const BROKEN = 2;
/** Countries that only changed their name: the plain question, for a steady rhythm between capitals and small places. */
const RENAMED: Record<Difficulty, number> = { easy: 3, medium: 3, hard: 2 };
/** So many ghosts of the level below: a breather between the unknown names. */
const EASIER: Record<Difficulty, number> = { easy: 0, medium: 2, hard: 2 };
const BELOW: Record<Difficulty, Difficulty> = { easy: "easy", medium: "easy", hard: "medium" };
const ORDERS = 2000;

/** Old mistakes first, then ghosts the player has not met, then those met longest ago. */
function ranked(pool: readonly Ghost[], random: () => number, recent?: Recent): Ghost[] {
  const order = shuffle(pool, random);
  if (!recent) return order;
  const missed = new Set(recent.missed), age = new Map(recent.seen.map((key, i) => [key, i]));
  const back = order.filter((ghost) => missed.has(keyOf(ghost))).slice(0, 2);
  const rest = order.filter((ghost) => !back.includes(ghost)).sort((a, b) => (age.get(keyOf(a)) ?? -1) - (age.get(keyOf(b)) ?? -1));
  return [...back, ...rest];
}

const isBroken = (ghost: Ghost) => ghost.today.length > 1;
const isRenamed = (ghost: Ghost) => ghost.today.length === 1 && ghost.ask === "name";

/** A gentle start, no broken countries side by side, and a new part of the world every time. */
const isGoodOrder = (order: readonly Ghost[], gentle: Difficulty) => isRenamed(order[0]) && order[0].level === gentle
  && order.every((ghost, i) => !i || (ghost.region !== order[i - 1].region && !(isBroken(ghost) && isBroken(order[i - 1]))));

export function planRun(difficulty: Difficulty, seed: string, recent?: Recent): Ghost[] {
  const random = createSeededRandom(`ghost-countries:${difficulty}:${seed}`);
  const bosses = ranked(GHOSTS.filter((ghost) => ghost.boss && ghost.level === (difficulty === "hard" ? "hard" : "easy")), random, recent);
  // Bosses met lately wait their turn as well, but a missed one may come back at once.
  const boss = bosses[0];
  const used = new Set<string>(boss.today.length > 10 ? [] : boss.today), regions = new Map<string, number>([[boss.region, 1]]);
  const chosen: Ghost[] = [];
  const take = (from: readonly Ghost[], count: number) => {
    for (const ghost of from) {
      if (count <= 0) return;
      if (chosen.includes(ghost) || ghost.today.some((code) => used.has(code)) || (regions.get(ghost.region) ?? 0) >= 2) continue;
      chosen.push(ghost);
      ghost.today.forEach((code) => used.add(code));
      regions.set(ghost.region, (regions.get(ghost.region) ?? 0) + 1);
      count--;
    }
  };
  const own = ranked(GHOSTS.filter((ghost) => !ghost.boss && ghost.level === difficulty), random, recent);
  const below = EASIER[difficulty] ? ranked(GHOSTS.filter((ghost) => !ghost.boss && !isBroken(ghost) && ghost.level === BELOW[difficulty]), random, recent) : [];
  take(own.filter(isBroken), BROKEN);
  take(below.filter(isRenamed), Math.min(1, EASIER[difficulty]));
  take(below, EASIER[difficulty] - 1);
  take(own.filter(isRenamed), RENAMED[difficulty]);
  take(own.filter((ghost) => !isBroken(ghost)), RUN_LENGTH - 1 - chosen.length);
  let order = chosen;
  for (let i = 0; i < ORDERS; i++) {
    order = shuffle(chosen, random);
    if (isGoodOrder(order, BELOW[difficulty]) && order[order.length - 1].region !== boss.region && !isBroken(order[order.length - 1])) break;
  }
  return [...order, boss];
}
