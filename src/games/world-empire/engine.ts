import type { Difficulty } from "@/lib/types";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { createSeededRandom } from "@/lib/random";
import { countryOf, empireMap, incomeOf, isSeaLink, tierOf, type MapId } from "./maps";
import { planQuestions, type Question, type QuestionType } from "./questions";

/* Pure campaign rules: every function takes a campaign and returns a new one. */

export type Persona = "explorer" | "raider" | "guardian" | "opportunist";
export type RivalId = "compass" | "ember" | "dusk" | "moss" | "quill";
export const RIVAL_PROFILES: { id: RivalId; persona: Persona }[] = [
  { id: "compass", persona: "explorer" },
  { id: "ember", persona: "raider" },
  { id: "dusk", persona: "opportunist" },
  { id: "moss", persona: "guardian" },
  { id: "quill", persona: "explorer" },
];

export const NEUTRAL = -1;
export const PLAYER = 0;

export interface Rival { id: RivalId; persona: Persona; home: string; alive: boolean }
/** Someone tries to take `to`, starting from `from`. */
export interface Move { by: number; from: string; to: string; previous: number; success: boolean; blocked?: boolean }
export interface Threat { by: number; from: string; target: string }
export type ChallengeKind = "attack" | "defend" | "envoy" | "wager";
export interface Challenge {
  kind: ChallengeKind;
  target: string;
  from: string | null;
  /** Empire that attacks (defend) or owns the target (attack). */
  by: number;
  questions: Question[];
  index: number;
  picked: number | null;
  hidden: number[];
}
export type EventId = "harvest" | "storm" | "merchant" | "envoy" | "wager" | "unrest";
export interface GameEvent { id: EventId; country: string | null; rival: number | null }
export type Phase = "orders" | "challenge" | "event" | "won" | "lost";
export type Perk = "heart" | "fifty" | "spy" | "shield";
export type EndReason = "goal" | "last" | "hearts" | "rival";

export interface Campaign {
  version: 1;
  map: MapId;
  difficulty: Difficulty;
  seed: string;
  /** Number of random streams already used. */
  step: number;
  turn: number;
  home: string;
  owner: Record<string, number>;
  /** Fortified until the end of this turn (neutral and rival countries). */
  fort: Record<string, number>;
  /** Own countries whose next attack bounces off. */
  shields: string[];
  rivals: Rival[];
  hearts: number;
  heartsBought: number;
  gold: number;
  fifty: number;
  orders: number;
  /** Turn for which question topics are revealed. */
  spyTurn: number;
  /** Rivals pause up to and including this turn. */
  calmUntil: number;
  lastEvent: number;
  attempts: Record<string, number>;
  asked: string[];
  threats: Threat[];
  challenge: Challenge | null;
  event: GameEvent | null;
  phase: Phase;
  reason: EndReason | null;
  stats: { correct: number; total: number; score: number; claimed: number; defended: number; lost: number };
}

export interface Target {
  cca3: string;
  owner: number;
  need: number;
  from: string;
  sea: boolean;
  fortified: boolean;
}

export const MAX_HEARTS = 5;
export const START_HEARTS = 3;
export const REGION_BONUS = 6;

interface Tuning {
  /** Average claims per rival and turn. */
  pace: number;
  /** Average challenges per turn from a rival that borders the player. */
  aggression: number;
  /** Challenges against the player per turn at most. */
  threats: number;
  /** First turn on which rivals may challenge the player. */
  truce: number;
}
export const TUNING: Record<Difficulty, Tuning> = {
  easy: { pace: 0.8, aggression: 0.55, threats: 2, truce: 4 },
  medium: { pace: 1.1, aggression: 0.95, threats: 3, truce: 3 },
  hard: { pace: 1.35, aggression: 1.5, threats: 4, truce: 2 },
};
/** Rivals grow bolder with every turn. */
const ESCALATION = 0.05;
const PERSONA: Record<Persona, { pace: number; aggression: number; versusRivals: number }> = {
  explorer: { pace: 1.3, aggression: 0.7, versusRivals: 0.6 },
  raider: { pace: 1, aggression: 1.5, versusRivals: 1.4 },
  guardian: { pace: 0.8, aggression: 0.7, versusRivals: 0.8 },
  opportunist: { pace: 1, aggression: 1.1, versusRivals: 1.1 },
};
/** How likely a rival takes a neutral country, by its strength. */
const CLAIM_CHANCE = [0, 0.9, 0.65, 0.45];

const copy = (c: Campaign): Campaign => structuredClone(c);
function stream(c: Campaign): () => number {
  c.step++;
  return createSeededRandom(`empire:${c.seed}:${c.step}`);
}
function pick<T>(list: readonly T[], random: () => number): T {
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
}

// ── Reading a campaign ────────────────────────────────────────────────

export function countriesOf(c: Campaign, empire: number): string[] {
  return empireMap(c.map).countries.filter((code) => c.owner[code] === empire);
}
export function shareOf(c: Campaign, empire: number): number {
  return countriesOf(c, empire).length / empireMap(c.map).countries.length;
}
/** Countries needed to win. */
export function goalCount(map: MapId): number {
  const { countries, goal } = empireMap(map);
  return Math.ceil(countries.length * goal);
}
export function isFortified(c: Campaign, cca3: string): boolean {
  return (c.fort[cca3] ?? 0) >= c.turn;
}
/** Right answers in a row needed to claim a country. */
export function needFor(c: Campaign, cca3: string): number {
  const owner = c.owner[cca3];
  const rival = owner > 0 ? c.rivals[owner - 1] : null;
  const base = Math.min(3, tierOf(cca3) + (rival && (rival.persona === "guardian" || rival.home === cca3) ? 1 : 0));
  return base + (isFortified(c, cca3) ? 1 : 0);
}
export function targetsOf(c: Campaign): Target[] {
  const { links, countries } = empireMap(c.map);
  const result: Target[] = [];
  for (const cca3 of countries) {
    if (c.owner[cca3] === PLAYER) continue;
    const origins = links[cca3].filter((code) => c.owner[code] === PLAYER);
    if (!origins.length) continue;
    const from = origins.find((code) => !isSeaLink(code, cca3)) ?? origins[0];
    result.push({ cca3, owner: c.owner[cca3], need: needFor(c, cca3), from, sea: isSeaLink(from, cca3), fortified: isFortified(c, cca3) });
  }
  return result.sort((a, b) => a.need - b.need || countryOf(b.cca3).population - countryOf(a.cca3).population);
}
/** Own countries next to a rival. */
export function frontier(c: Campaign): string[] {
  const { links } = empireMap(c.map);
  return countriesOf(c, PLAYER).filter((code) => links[code].some((other) => c.owner[other] > 0));
}
function plan(c: Campaign, cca3: string, count: number): Question[] {
  return planQuestions(cca3, count, c.difficulty, `${c.seed}:${c.attempts[cca3] ?? 0}`, new Set(c.asked));
}
/** What a spy reports: the topics of the next challenge for this country. */
export function topicsFor(c: Campaign, cca3: string): QuestionType[] {
  return plan(c, cca3, needFor(c, cca3)).map((question) => question.type);
}

const REGION_CACHE = new Map<MapId, Map<string, string[]>>();
/** Sub-regions with at least three countries; holding one completely pays a bonus. */
export function regionsOf(map: MapId): Map<string, string[]> {
  let regions = REGION_CACHE.get(map);
  if (!regions) {
    regions = new Map();
    for (const code of empireMap(map).countries) {
      const name = countryOf(code).subregion;
      regions.set(name, [...(regions.get(name) ?? []), code]);
    }
    for (const [name, codes] of regions) if (codes.length < 3) regions.delete(name);
    REGION_CACHE.set(map, regions);
  }
  return regions;
}
export function heldRegions(c: Campaign): string[] {
  return [...regionsOf(c.map)].filter(([, codes]) => codes.every((code) => c.owner[code] === PLAYER)).map(([name]) => name);
}
export function incomeFor(c: Campaign): number {
  return countriesOf(c, PLAYER).reduce((sum, code) => sum + incomeOf(code), 0) + heldRegions(c).length * REGION_BONUS;
}
export function perkCost(c: Campaign, perk: Perk): number {
  return perk === "heart" ? 40 + 25 * c.heartsBought : perk === "fifty" ? 20 : perk === "shield" ? 20 : 12;
}

// ── Starting ──────────────────────────────────────────────────────────

function hops(map: MapId, from: string): Map<string, number> {
  const { links } = empireMap(map);
  const distance = new Map([[from, 0]]);
  const queue = [from];
  for (const code of queue) for (const next of links[code]) {
    if (distance.has(next)) continue;
    distance.set(next, distance.get(code)! + 1);
    queue.push(next);
  }
  return distance;
}

/** Smaller homes start with a fuller treasury. */
export function startGold(home: string): number {
  return [0, 40, 25, 10][tierOf(home)];
}

export function newCampaign({ map, home, difficulty, seed }: { map: MapId; home: string; difficulty: Difficulty; seed: string }): Campaign {
  const { countries, links, rivals: rivalCount, orders } = empireMap(map);
  if (!countries.includes(home)) throw new Error(`${home} is not on the ${map} map`);
  const c: Campaign = {
    version: 1, map, difficulty, seed, step: 0, turn: 1, home,
    owner: Object.fromEntries(countries.map((code) => [code, NEUTRAL])),
    fort: {}, shields: [], rivals: [], hearts: START_HEARTS, heartsBought: 0, gold: startGold(home), fifty: 1, orders, spyTurn: 0, calmUntil: 0, lastEvent: 1,
    attempts: {}, asked: [], threats: [], challenge: null, event: null, phase: "orders", reason: null,
    stats: { correct: 0, total: 0, score: 0, claimed: 0, defended: 0, lost: 0 },
  };
  c.owner[home] = PLAYER;
  const random = stream(c);
  const profiles = [...RIVAL_PROFILES];
  const distances = [hops(map, home)];
  for (let index = 0; index < rivalCount; index++) {
    const [profile] = profiles.splice(Math.floor(random() * profiles.length), 1);
    // Rivals start well apart from everyone else, but not always in the same corner.
    let best = { code: "", score: -1 };
    for (let tries = 0; tries < 10; tries++) {
      const code = pick(countries, random);
      if (c.owner[code] !== NEUTRAL || links[code].length < 2) continue;
      const score = Math.min(4, ...distances.map((d) => d.get(code) ?? 0)) + random() * 0.5;
      if (score > best.score) best = { code, score };
    }
    if (!best.code) best.code = countries.find((code) => c.owner[code] === NEUTRAL)!;
    c.owner[best.code] = index + 1;
    c.rivals.push({ ...profile, home: best.code, alive: true });
    distances.push(hops(map, best.code));
  }
  return c;
}

// ── Challenges ────────────────────────────────────────────────────────

function open(c: Campaign, kind: ChallengeKind, target: string, from: string | null, by: number, count: number) {
  c.challenge = { kind, target, from, by, questions: plan(c, target, count), index: 0, picked: null, hidden: [] };
  c.attempts[target] = (c.attempts[target] ?? 0) + 1;
  c.phase = "challenge";
}

export function startAttack(campaign: Campaign, cca3: string): Campaign {
  const target = targetsOf(campaign).find((entry) => entry.cca3 === cca3);
  if (campaign.phase !== "orders" || campaign.orders < 1 || !target) return campaign;
  const c = copy(campaign);
  c.orders--;
  open(c, "attack", cca3, target.from, target.owner, target.need);
  return c;
}

export function answer(campaign: Campaign, option: number): Campaign {
  const current = campaign.challenge;
  if (campaign.phase !== "challenge" || !current || current.picked !== null || current.hidden.includes(option)) return campaign;
  const c = copy(campaign);
  const challenge = c.challenge!;
  const question = challenge.questions[challenge.index];
  challenge.picked = option;
  if (!c.asked.includes(question.key)) c.asked.push(question.key);
  c.stats.total++;
  if (option === question.correct) {
    c.stats.correct++;
    c.stats.score += Math.round(30 * DIFFICULTY_MULTIPLIER[c.difficulty]);
  }
  return c;
}

export function fiftyFifty(campaign: Campaign): Campaign {
  const current = campaign.challenge;
  if (!current || current.picked !== null || current.hidden.length || campaign.fifty < 1) return campaign;
  const c = copy(campaign);
  const question = current.questions[current.index];
  const wrong = [0, 1, 2, 3].filter((index) => index !== question.correct);
  wrong.splice(Math.floor(stream(c)() * wrong.length), 1);
  c.challenge!.hidden = wrong;
  c.fifty--;
  return c;
}

export interface Step { campaign: Campaign; moves: Move[] }

/** Moves on after an answered question: next question, or the outcome on the map. */
export function proceed(campaign: Campaign): Step {
  const current = campaign.challenge;
  if (campaign.phase !== "challenge" || !current || current.picked === null) return { campaign, moves: [] };
  const c = copy(campaign);
  const challenge = c.challenge!;
  const correct = challenge.picked === challenge.questions[challenge.index].correct;
  if (correct && challenge.index + 1 < challenge.questions.length) {
    challenge.index++;
    challenge.picked = null;
    challenge.hidden = [];
    return { campaign: c, moves: [] };
  }
  c.challenge = null;
  c.phase = "orders";
  const { kind, target, from, by } = challenge;
  const moves: Move[] = [];
  if (kind === "attack" || kind === "envoy") {
    const previous = c.owner[target];
    if (from) moves.push({ by: PLAYER, from, to: target, previous, success: correct });
    if (correct) claim(c, target);
    else if (kind === "attack") c.fort[target] = c.turn + 2;
  } else if (kind === "wager") {
    c.gold = Math.max(0, c.gold + (correct ? 40 : -15));
  } else {
    if (from) moves.push({ by, from, to: target, previous: PLAYER, success: !correct && target !== c.home, blocked: correct });
    if (correct) {
      c.stats.defended++;
      c.gold += 5;
    } else {
      c.hearts--;
      if (target !== c.home) {
        c.owner[target] = by;
        c.stats.lost++;
      }
    }
  }
  settle(c);
  if (c.phase === "orders" && kind === "defend") nextThreatOrTurn(c);
  return { campaign: c, moves };
}

function claim(c: Campaign, target: string) {
  c.owner[target] = PLAYER;
  delete c.fort[target];
  c.stats.claimed++;
  c.stats.score += Math.round(20 * tierOf(target) * DIFFICULTY_MULTIPLIER[c.difficulty]);
}

function settle(c: Campaign) {
  c.rivals.forEach((rival, index) => {
    if (!rival.alive) return;
    const lands = countriesOf(c, index + 1);
    if (!lands.length) {
      rival.alive = false;
      c.gold += 30;
    } else if (c.owner[rival.home] !== index + 1) {
      rival.home = lands.reduce((a, b) => (countryOf(b).population > countryOf(a).population ? b : a));
    }
  });
  c.shields = c.shields.filter((code) => c.owner[code] === PLAYER);
  const goal = goalCount(c.map);
  const end = (phase: "won" | "lost", reason: EndReason) => {
    c.phase = phase;
    c.reason = reason;
    c.challenge = null;
    c.event = null;
    c.threats = [];
    if (phase === "won") c.stats.score += Math.round(500 * DIFFICULTY_MULTIPLIER[c.difficulty]);
  };
  if (c.hearts <= 0) end("lost", "hearts");
  else if (countriesOf(c, PLAYER).length >= goal) end("won", "goal");
  else if (c.rivals.every((rival) => !rival.alive)) end("won", "last");
  else if (c.rivals.some((_, index) => countriesOf(c, index + 1).length >= goal)) end("lost", "rival");
}

// ── Rivals ────────────────────────────────────────────────────────────

/** Ends the player's turn: rivals move, then their challenges have to be answered. */
export function endTurn(campaign: Campaign): Step {
  if (campaign.phase !== "orders") return { campaign, moves: [] };
  const c = copy(campaign);
  const moves: Move[] = [];
  c.threats = [];
  if (c.turn > c.calmUntil) {
    const random = stream(c);
    const { links, orders, pressure } = empireMap(c.map);
    const tuning = TUNING[c.difficulty];
    const offset = Math.floor(random() * c.rivals.length);
    for (let turn = 0; turn < c.rivals.length; turn++) {
      const me = ((turn + offset) % c.rivals.length) + 1;
      const rival = c.rivals[me - 1];
      if (!rival.alive) continue;
      const persona = PERSONA[rival.persona];
      const roll = (average: number) => Math.floor(average) + (random() < average % 1 ? 1 : 0);
      const reachable = () => countriesOf(c, me).flatMap((from) => links[from].filter((to) => c.owner[to] !== me).map((to) => ({ from, to })));

      const boldness = tuning.aggression * persona.aggression * pressure * (1 + ESCALATION * Math.max(0, c.turn - tuning.truce));
      const raids = c.turn >= tuning.truce ? Math.min(roll(boldness), tuning.threats + orders - 2 - c.threats.length) : 0;
      for (let raid = 0; raid < raids; raid++) {
        const possible = reachable().filter(({ to }) => c.owner[to] === PLAYER && !c.threats.some((threat) => threat.target === to));
        if (!possible.length) break;
        // Opportunists look for the smallest prize, everyone else picks freely; the home country is a last resort.
        const open = possible.filter(({ to }) => to !== c.home);
        const choices = open.length ? open : possible;
        const smallest = Math.min(...choices.map(({ to }) => tierOf(to)));
        const { from, to } = pick(rival.persona === "opportunist" ? choices.filter((option) => tierOf(option.to) === smallest) : choices, random);
        if (c.shields.includes(to)) {
          c.shields = c.shields.filter((code) => code !== to);
          moves.push({ by: me, from, to, previous: PLAYER, success: false, blocked: true });
        } else c.threats.push({ by: me, from, target: to });
      }

      const actions = roll(tuning.pace * persona.pace * (orders / 2));
      for (let action = 0; action < actions; action++) {
        const options = reachable();
        const against = {
          neutral: options.filter(({ to }) => c.owner[to] === NEUTRAL),
          rival: options.filter(({ to }) => c.owner[to] > 0),
        };
        const versusRival = against.rival.length > 0 && (against.neutral.length === 0 || random() < 0.2 * persona.versusRivals);
        const choices = versusRival ? against.rival : against.neutral;
        if (!choices.length) continue;
        const { from, to } = pick(choices, random);
        const previous = c.owner[to];
        const chance = versusRival ? 0.4 : CLAIM_CHANCE[tierOf(to)];
        const success = random() < chance;
        if (success) c.owner[to] = me;
        moves.push({ by: me, from, to, previous, success });
        if (success && previous > 0) settle(c);
        if (c.phase !== "orders") return { campaign: c, moves };
      }
    }
  }
  settle(c);
  // Another rival may have taken the starting point in the meantime.
  c.threats = c.threats.filter((threat) => c.owner[threat.from] === threat.by && c.owner[threat.target] === PLAYER);
  if (c.phase === "orders") nextThreatOrTurn(c);
  return { campaign: c, moves };
}

function nextThreatOrTurn(c: Campaign) {
  while (c.threats.length) {
    const threat = c.threats.shift()!;
    if (c.owner[threat.from] !== threat.by || c.owner[threat.target] !== PLAYER) continue;
    open(c, "defend", threat.target, threat.from, threat.by, 1);
    return;
  }
  c.turn++;
  c.orders = empireMap(c.map).orders;
  c.gold += incomeFor(c);
  const random = stream(c);
  if (c.turn - c.lastEvent >= 3 && random() < 0.5) {
    c.event = rollEvent(c, random);
    if (c.event) {
      c.lastEvent = c.turn;
      c.phase = "event";
    }
  }
}

// ── Events and perks ──────────────────────────────────────────────────

function rollEvent(c: Campaign, random: () => number): GameEvent | null {
  const { links } = empireMap(c.map);
  const targets = targetsOf(c);
  const neutral = targets.filter((target) => target.owner === NEUTRAL);
  const biggest = c.rivals.map((_, index) => index + 1).reduce((a, b) => (countriesOf(c, b).length > countriesOf(c, a).length ? b : a));
  // Never the last country of a rival, and only one at its edge.
  const restless = countriesOf(c, biggest).filter((code) => code !== c.rivals[biggest - 1].home && links[code].some((other) => c.owner[other] !== biggest));
  const options: GameEvent[] = [
    { id: "harvest", country: null, rival: null },
    { id: "storm", country: null, rival: null },
    { id: "merchant", country: null, rival: null },
  ];
  if (neutral.length) options.push({ id: "envoy", country: pick(neutral, random).cca3, rival: null });
  if (targets.length) options.push({ id: "wager", country: pick(targets, random).cca3, rival: null });
  if (restless.length > 1) options.push({ id: "unrest", country: pick(restless, random), rival: biggest });
  return pick(options, random);
}

export function chooseEvent(campaign: Campaign, choice: 0 | 1): Campaign {
  const event = campaign.event;
  if (campaign.phase !== "event" || !event) return campaign;
  const c = copy(campaign);
  c.event = null;
  c.phase = "orders";
  if (event.id === "harvest") {
    if (choice === 0) c.gold += 30;
    else c.hearts = Math.min(MAX_HEARTS, c.hearts + 1);
  } else if (event.id === "storm") {
    if (choice === 0) c.calmUntil = c.turn;
    else c.orders++;
  } else if (event.id === "merchant") {
    if (choice === 0) c.fifty += 2;
    else {
      const open = (frontier(c).length ? frontier(c) : countriesOf(c, PLAYER)).filter((code) => !c.shields.includes(code));
      c.shields.push(...open.sort((a, b) => incomeOf(b) - incomeOf(a)).slice(0, 2));
    }
  } else if (event.id === "unrest") {
    if (choice === 0) c.owner[event.country!] = NEUTRAL;
    else c.gold += 25;
    settle(c);
  } else if (event.id === "envoy") {
    if (choice === 0) open(c, "envoy", event.country!, targetsOf(c).find((target) => target.cca3 === event.country)?.from ?? null, NEUTRAL, 1);
    else c.gold += 15;
  } else if (choice === 0) open(c, "wager", event.country!, null, NEUTRAL, 1);
  return c;
}

export function canBuy(c: Campaign, perk: Perk, country?: string): boolean {
  if (c.gold < perkCost(c, perk) || (c.phase !== "orders" && !(perk === "fifty" && c.phase === "challenge"))) return false;
  if (perk === "heart") return c.hearts < MAX_HEARTS;
  if (perk === "spy") return c.spyTurn !== c.turn;
  if (perk === "shield") return Boolean(country && c.owner[country] === PLAYER && !c.shields.includes(country));
  return true;
}
export function buy(campaign: Campaign, perk: Perk, country?: string): Campaign {
  if (!canBuy(campaign, perk, country)) return campaign;
  const c = copy(campaign);
  c.gold -= perkCost(c, perk);
  if (perk === "heart") { c.hearts++; c.heartsBought++; }
  else if (perk === "fifty") c.fifty++;
  else if (perk === "spy") c.spyTurn = c.turn;
  else c.shields.push(country!);
  return c;
}
