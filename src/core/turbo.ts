/**
 * The Turbo meter (GDD §10, docs/milestones/M4b.md §3.3): playing fills it, a full meter gives one of the cards it
 * offers (turboDraw.ts). How it fills and runs out: playTime.ts. The sale's prices: sale.ts.
 */
import { CONTENT, type Content } from "../content";
import { eraGoalCost, fail, type ActionResult } from "./actions";
import { withoutBoosts } from "./modifiers";
import { addEnergy } from "./energy";
import { addEarnings, playIncomePerSecond } from "./production";
import { eraReached, type GameState } from "./state";
import { cardHasUse, type TurboCard } from "./turboDraw";

export { TURBO_CARDS, type TurboCard } from "./turboDraw";

export interface TurboView {
  /** The player has reached its era. */
  open: boolean;
  charge: number;
  needed: number;
  full: boolean;
  /** The cards on offer; empty until it is full. */
  cards: readonly TurboCard[];
  restSeconds: number;
  /** The whole rest after a card. */
  restLength: number;
  boost: { multiplier: number; seconds: number };
  /** Money in the coin bag, exactly what picking it adds. */
  bag: { amount: number };
  /** `available`: false while a sale waits or runs, and when nothing is left to buy with it. */
  sale: { share: number; seconds: number; maxSaving: number; available: boolean };
  /** `available`: false when no more energy fits. */
  energy: { amount: number; available: boolean };
  /** What is active now. */
  boostSecondsLeft: number;
  activeSale: { secondsLeft: number; started: boolean } | null;
}

export function getTurbo(state: GameState, content: Content = CONTENT): TurboView {
  const t = content.turbo;
  const { charge, cards, restSeconds, boostSeconds, sale } = state.turbo;
  const open = eraReached(state, t.era, content);
  const income = playIncomePerSecond(withoutBoosts(state), content);
  return {
    open,
    charge,
    needed: t.tapsToFill,
    full: open && charge >= t.tapsToFill,
    cards,
    restSeconds,
    restLength: t.restSeconds,
    boost: { multiplier: t.boostMultiplier, seconds: t.boostSeconds },
    bag: { amount: Math.min(income * t.bagIncomeSeconds, eraGoalCost(state, content) * t.bagMaxGoalShare) },
    sale: {
      share: t.saleShare,
      seconds: t.saleSeconds,
      maxSaving: income * t.saleMaxIncomeSeconds,
      available: cardHasUse(state, "sale", content),
    },
    energy: { amount: t.energyReward, available: cardHasUse(state, "energy", content) },
    boostSecondsLeft: boostSeconds,
    activeSale: sale && { secondsLeft: sale.secondsLeft, started: sale.started },
  };
}

/** Takes one card of a full meter. The meter starts empty again, after its rest. */
export function pickTurboCard(state: GameState, card: TurboCard, content: Content = CONTENT): ActionResult {
  const view = getTurbo(state, content);
  if (!view.full) return fail("turboNotFull");
  if (!view.cards.includes(card) || !cardHasUse(state, card, content)) return fail("cardUnavailable");
  const turbo = { ...state.turbo, charge: 0, cards: [], restSeconds: content.turbo.restSeconds };
  const picked = (next: GameState, amount: number): ActionResult => ({ ok: true, state: next, events: [{ type: "turboCardPicked", card, amount }] });
  switch (card) {
    case "boost":
      return picked({ ...state, turbo: { ...turbo, boostSeconds: turbo.boostSeconds + view.boost.seconds } }, 0);
    case "bag":
      return picked(addEarnings({ ...state, turbo }, view.bag.amount, content), view.bag.amount);
    case "sale": {
      const { maxSaving, seconds } = view.sale;
      return picked({ ...state, turbo: { ...turbo, sale: { savingLeft: maxSaving, secondsLeft: seconds, started: false } } }, maxSaving);
    }
    case "energy":
      return picked({ ...state, turbo, energy: addEnergy(state.energy, view.energy.amount, content) }, view.energy.amount);
  }
}
