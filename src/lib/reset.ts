/** Every persisted gameplay store removed by Settings → Clear data. */
export const GAMEPLAY_STORAGE_KEYS = [
  "geonerds-scores",
  "geonerds-dex",
  "geonerds-progression",
  "geonerds-daily",
  "geonerds-weekly",
  "geonerds-expedition",
  "geonerds-daily-puzzles",
  "geonerds-score-outbox",
  "geonerds-world-empire-v1",
  "geonerds-duel-recordings",
  "geonerds-advent",
  // Leftovers of the removed Poke-Nerds and Wine-Nerds areas on returning devices.
  "poke-nerds-progression",
  "poke-nerds-dex",
  "poke-nerds-scores",
  "poke-nerds-daily",
  "poke-nerds-cards",
  "poke-nerds-session",
  "poke-nerds-competition",
  "wine-nerds-progression",
  "wine-nerds-dex",
  "wine-nerds-scores",
  "wine-nerds-daily",
] as const;

export function clearGameplayStorage(storage: Pick<Storage, "removeItem">) {
  GAMEPLAY_STORAGE_KEYS.forEach((key) => storage.removeItem(key));
}
