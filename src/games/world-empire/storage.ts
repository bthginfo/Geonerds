import type { Campaign } from "./engine";
import { MAX_HEARTS, NEUTRAL, PLAYER, RIVAL_PROFILES } from "./engine";
import { MAP_IDS, empireMap, type MapId } from "./maps";
import type { Question } from "./questions";

export const EMPIRE_STORAGE_KEY = "geonerds-world-empire-v1";

export interface MapRecord { wins: number; losses: number; bestTurns: number | null }
export interface EmpireSave {
  slots: Partial<Record<MapId, Campaign>>;
  records: Partial<Record<MapId, MapRecord>>;
}

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown, max = 1e7): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max;
const isList = (value: unknown, check: (entry: unknown) => boolean): value is unknown[] => Array.isArray(value) && value.every(check);

/** Accepts only a campaign this version can continue; anything else counts as no save. */
export function validCampaign(value: unknown, mapId: MapId): value is Campaign {
  if (!isObject(value) || value.version !== 1 || value.map !== mapId) return false;
  const { countries, rivals: rivalCount } = empireMap(mapId);
  const known = new Set(countries);
  const isCountry = (code: unknown): code is string => typeof code === "string" && known.has(code);
  if (!["easy", "medium", "hard"].includes(String(value.difficulty)) || typeof value.seed !== "string" || !isCountry(value.home)) return false;
  // A finished campaign has nothing left to resume.
  if (!["orders", "challenge", "event"].includes(String(value.phase))) return false;
  for (const key of ["step", "turn", "heartsBought", "gold", "fifty", "orders", "spyTurn", "calmUntil", "lastEvent"]) if (!isCount(value[key])) return false;
  if (!isCount(value.hearts, MAX_HEARTS) || value.hearts < 1) return false;

  const rivals = value.rivals;
  if (!isList(rivals, (rival) => isObject(rival) && RIVAL_PROFILES.some((p) => p.id === rival.id && p.persona === rival.persona) && isCountry(rival.home) && typeof rival.alive === "boolean") || rivals.length !== rivalCount) return false;
  const isRival = (by: unknown) => isCount(by, rivalCount) && by > 0;
  const owner = value.owner;
  if (!isObject(owner) || Object.keys(owner).length !== countries.length) return false;
  if (!countries.every((code) => { const by = owner[code]; return by === NEUTRAL || isCount(by, rivalCount); }) || owner[value.home] !== PLAYER) return false;
  for (const key of ["fort", "attempts"]) {
    const map = value[key];
    if (!isObject(map) || !Object.entries(map).every(([code, n]) => isCountry(code) && isCount(n))) return false;
  }
  if (!isList(value.shields, isCountry) || !isList(value.asked, (key) => typeof key === "string")) return false;
  if (!isList(value.threats, (t) => isObject(t) && isRival(t.by) && isCountry(t.from) && isCountry(t.target))) return false;
  const stats = value.stats;
  if (!isObject(stats) || !["correct", "total", "score", "claimed", "defended", "lost"].every((key) => isCount(stats[key]))) return false;

  if ((value.phase === "event") !== (value.event !== null) || (value.phase === "challenge") !== (value.challenge !== null)) return false;
  if (value.event !== null) {
    const event = value.event;
    if (!isObject(event) || !["harvest", "storm", "merchant", "envoy", "wager", "unrest"].includes(String(event.id))) return false;
    if (["envoy", "wager", "unrest"].includes(String(event.id)) !== isCountry(event.country) || (event.id === "unrest" && !isRival(event.rival))) return false;
  }
  if (value.challenge !== null) {
    const ch = value.challenge;
    if (!isObject(ch) || !["attack", "defend", "envoy", "wager"].includes(String(ch.kind)) || !isCountry(ch.target)) return false;
    if ((ch.from !== null && !isCountry(ch.from)) || (ch.kind === "defend" ? !isRival(ch.by) : ch.by !== NEUTRAL && !isRival(ch.by))) return false;
    // Options may come from outside the map, so check them against the codes used everywhere.
    const world = new Set(empireMap("world").countries);
    if (!isList(ch.questions, (q) => isQuestion(q, world)) || ch.questions.length < 1) return false;
    if (!isCount(ch.index, ch.questions.length - 1) || (ch.picked !== null && !isCount(ch.picked, 3)) || !isList(ch.hidden, (i) => isCount(i, 3))) return false;
  }
  return true;
}

function isQuestion(value: unknown, countries: Set<string>): value is Question {
  return isObject(value)
    && ["flag", "capital", "outline", "borders", "notBorders", "location"].includes(String(value.type))
    && typeof value.key === "string" && countries.has(String(value.country))
    && isList(value.options, (code) => countries.has(String(code))) && value.options.length === 4 && isCount(value.correct, 3);
}

function validRecord(value: unknown): value is MapRecord {
  return isObject(value) && isCount(value.wins) && isCount(value.losses) && (value.bestTurns === null || isCount(value.bestTurns));
}

export function parseSave(raw: string | null): EmpireSave {
  const save: EmpireSave = { slots: {}, records: {} };
  if (!raw) return save;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isObject(data)) return save;
    for (const map of MAP_IDS) {
      const slot = isObject(data.slots) ? data.slots[map] : undefined;
      const record = isObject(data.records) ? data.records[map] : undefined;
      if (validCampaign(slot, map)) save.slots[map] = slot;
      if (validRecord(record)) save.records[map] = record;
    }
  } catch { /* Unreadable data counts as no save. */ }
  return save;
}

export function loadSave(): EmpireSave {
  try { return parseSave(localStorage.getItem(EMPIRE_STORAGE_KEY)); } catch { return { slots: {}, records: {} }; }
}

/** Stores the campaign in its map's slot; a finished one frees the slot and updates the record. */
export function withCampaign(save: EmpireSave, c: Campaign): EmpireSave {
  const slots = { ...save.slots };
  if (c.phase !== "won" && c.phase !== "lost") return { ...save, slots: { ...slots, [c.map]: c } };
  delete slots[c.map];
  const old = save.records[c.map] ?? { wins: 0, losses: 0, bestTurns: null };
  const record: MapRecord = c.phase === "won"
    ? { ...old, wins: old.wins + 1, bestTurns: Math.min(old.bestTurns ?? Infinity, c.turn) }
    : { ...old, losses: old.losses + 1 };
  return { slots, records: { ...save.records, [c.map]: record } };
}

/** False when the browser refuses to store it. */
export function storeCampaign(c: Campaign): boolean {
  try {
    localStorage.setItem(EMPIRE_STORAGE_KEY, JSON.stringify(withCampaign(loadSave(), c)));
    return true;
  } catch { return false; }
}
