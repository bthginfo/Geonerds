import type { World } from "@/games/jigsaw/region";
import type { Difficulty, Locale } from "@/lib/types";
import { keyOf, type Ghost } from "./ghosts";
import { layFlat } from "./plane";
import type { Scene } from "./scene";
import { shapesFor } from "./shapes";
import { windowFor } from "./window";

const LOOKS: Record<Difficulty, Scene["look"]> = { easy: "map", medium: "outline", hard: "sheet" };
/** The round before, this one and the next. */
const KEPT = 3;

/** Draws the maps and ghosts of a run. The next one can be made while the player still reads. */
export class Atlas {
  private readonly scenes = new Map<string, Scene>();

  constructor(private readonly world: World, private readonly difficulty: Difficulty, private readonly locale: Locale, private readonly seed: string) {}

  scene(ghost: Ghost): Scene {
    const key = keyOf(ghost), known = this.scenes.get(key);
    if (known) return known;
    const { spot, today } = ghost, region = windowFor(this.world, ghost, this.seed), plane = layFlat(this.world.list, region);
    const scene: Scene = {
      plane, shapes: shapesFor(ghost, this.world, region), look: LOOKS[this.difficulty], homes: today, seams: today.length > 1, grand: Boolean(ghost.boss),
      spot: spot && { at: plane.project(spot.at), name: spot[this.locale] },
    };
    this.scenes.set(key, scene);
    for (const old of [...this.scenes.keys()].slice(0, -KEPT)) this.scenes.delete(old);
    return scene;
  }
}
