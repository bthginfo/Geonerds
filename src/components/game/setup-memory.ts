import type { AnswerMode, Difficulty } from "@/lib/types";
import type { GameConfig } from "@/games/registry";
import { readDailyRecord } from "@/games/puzzle-kit";

/** What a player chose last time, per game. */
export interface SetupValues { difficulty: Difficulty; mode: AnswerMode; roundCount: number; timed: boolean; variant: string }

const KEY = "geonerds-setup";
const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard"];

export const isPuzzle = (config: GameConfig) => config.variants?.labelKey === "puzzle.variantLabel";

export function defaultSetup(config?: GameConfig): SetupValues {
  return {
    difficulty: "medium",
    mode: config?.modes?.[0] ?? "choice",
    roundCount: config?.countOptions?.[0] ?? 12,
    timed: config?.defaultTimed ?? false,
    variant: config?.variants?.default ?? "",
  };
}

/** Saved choices, but only those the game still offers. */
export function cleanSetup(config: GameConfig, saved: unknown): SetupValues {
  const base = defaultSetup(config);
  if (!saved || typeof saved !== "object") return base;
  const value = saved as Partial<Record<keyof SetupValues, unknown>>;
  return {
    difficulty: config.supportsDifficulty && DIFFICULTIES.includes(value.difficulty as Difficulty) ? value.difficulty as Difficulty : base.difficulty,
    mode: config.modes?.includes(value.mode as AnswerMode) ? value.mode as AnswerMode : base.mode,
    roundCount: config.countOptions?.includes(value.roundCount as number) ? value.roundCount as number : base.roundCount,
    timed: config.supportsTimed && typeof value.timed === "boolean" ? value.timed : base.timed,
    // A daily puzzle comes first every day, whatever was played yesterday.
    variant: !isPuzzle(config) && config.variants?.options.includes(value.variant as string) ? value.variant as string : base.variant,
  };
}

function read(): Record<string, unknown> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  } catch { return {}; }
}

export function readSetup(config: GameConfig): SetupValues {
  const setup = cleanSetup(config, read()[config.id]);
  // Today's board is done: offer the endless mode instead.
  if (isPuzzle(config) && readDailyRecord(config.id, setup.difficulty)) return { ...setup, variant: "endless" };
  return setup;
}

export function writeSetup(config: GameConfig, values: SetupValues) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...read(), [config.id]: values })); } catch { /* Not worth interrupting a game. */ }
}
