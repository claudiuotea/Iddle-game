/**
 * The Turbo meter (GDD §10, docs/milestones/M4b.md §3.3): playing fills it, a full meter gives one of three cards. All three
 * are always offered, so nothing is random yet. How it fills and runs out: playTime.ts. The sale's prices: sale.ts.
 */
import { CONTENT, type Content } from "../content";
import { eraGoalCost, fail, type ActionResult } from "./actions";
import { withoutBoosts } from "./modifiers";
import { addEarnings, playIncomePerSecond } from "./production";
import { currentEra, eraReached, type GameState } from "./state";

export const TURBO_CARDS = ["boost", "bag", "sale"] as const;
export type TurboCard = (typeof TURBO_CARDS)[number];

export interface TurboView {
  /** The player has reached its era. */
  open: boolean;
  charge: number;
  needed: number;
  full: boolean;
  restSeconds: number;
  /** The whole rest after a card. */
  restLength: number;
  boost: { multiplier: number; seconds: number };
  /** Money in the coin bag, exactly what picking it adds. */
  bag: { amount: number };
  /** `available`: false while a sale waits or runs, and when nothing is left to buy with it. */
  sale: { share: number; seconds: number; maxSaving: number; available: boolean };
  /** What is active now. */
  boostSecondsLeft: number;
  activeSale: { secondsLeft: number; started: boolean } | null;
}

/** Whether a sale could lower any price of this era's run: a vehicle, mechanic or Shop item is still missing. */
function saleHasUse(state: GameState, content: Content): boolean {
  const era = currentEra(state, content);
  return era.lines.some((l) => !state.lines[l.id]?.hasMechanic) || era.shop.some((i) => !state.shopOwned.includes(i.id));
}

export function getTurbo(state: GameState, content: Content = CONTENT): TurboView {
  const t = content.turbo;
  const { charge, restSeconds, boostSeconds, sale } = state.turbo;
  const open = eraReached(state, t.era, content);
  const income = playIncomePerSecond(withoutBoosts(state), content);
  return {
    open,
    charge,
    needed: t.tapsToFill,
    full: open && charge >= t.tapsToFill,
    restSeconds,
    restLength: t.restSeconds,
    boost: { multiplier: t.boostMultiplier, seconds: t.boostSeconds },
    bag: { amount: Math.min(income * t.bagIncomeSeconds, eraGoalCost(state, content) * t.bagMaxGoalShare) },
    sale: {
      share: t.saleShare,
      seconds: t.saleSeconds,
      maxSaving: income * t.saleMaxIncomeSeconds,
      available: sale === null && saleHasUse(state, content),
    },
    boostSecondsLeft: boostSeconds,
    activeSale: sale && { secondsLeft: sale.secondsLeft, started: sale.started },
  };
}

/** Takes one card of a full meter. The meter starts empty again, after its rest. */
export function pickTurboCard(state: GameState, card: TurboCard, content: Content = CONTENT): ActionResult {
  const view = getTurbo(state, content);
  if (!view.full) return fail("turboNotFull");
  if (card === "sale" && !view.sale.available) return fail("cardUnavailable");
  const turbo = { ...state.turbo, charge: 0, restSeconds: content.turbo.restSeconds };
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
  }
}
