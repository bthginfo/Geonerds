import { createSeededRandom } from "@/lib/random";
import { PLAYER, answer, buy, canBuy, chooseEvent, endTurn, fiftyFifty, frontier, proceed, startAttack, targetsOf, type Campaign } from "./engine";
import { incomeOf } from "./maps";

/** Plays a campaign with a fixed chance of knowing each answer. Used to balance the game in tests. */
export function playCampaign(start: Campaign, accuracy: number, seed: string, maxTurns = 400): Campaign {
  const random = createSeededRandom(`bot:${seed}`);
  let c = start;
  while (c.phase !== "won" && c.phase !== "lost" && c.turn < maxTurns) {
    if (c.phase === "event") {
      const id = c.event!.id;
      c = chooseEvent(c, id === "harvest" && c.hearts < 3 ? 1 : id === "wager" && accuracy < 0.4 ? 1 : 0);
      continue;
    }
    if (c.phase === "challenge") {
      const challenge = c.challenge!;
      const knows = random() < accuracy;
      const { correct } = challenge.questions[challenge.index];
      if (!knows && c.fifty > 0 && (challenge.kind === "defend" || challenge.questions.length > 1) && random() < 0.7) c = fiftyFifty(c);
      const options = [0, 1, 2, 3].filter((index) => !c.challenge!.hidden.includes(index));
      const guess = knows || (options.length === 2 && random() < 0.5) ? correct : options.find((index) => index !== correct)!;
      c = proceed(answer(c, guess)).campaign;
      continue;
    }
    if (c.hearts <= 2 && canBuy(c, "heart")) c = buy(c, "heart");
    else if (c.hearts > 2 && c.gold > 70) {
      const edge = frontier(c).filter((code) => !c.shields.includes(code)).sort((a, b) => incomeOf(b) - incomeOf(a))[0];
      if (edge) c = buy(c, "shield", edge);
      if (c.fifty < 3) c = buy(c, "fifty");
    }
    const [target] = targetsOf(c);
    if (c.orders > 0 && target) {
      // Easiest target first, rivals before neutral land when equally hard.
      const best = targetsOf(c).filter((entry) => entry.need === target.need).sort((a, b) => Number(b.owner > PLAYER) - Number(a.owner > PLAYER))[0];
      c = startAttack(c, best.cca3);
    } else c = endTurn(c).campaign;
  }
  return c;
}
