/**
 * The Turbo sale on vehicles, mechanics and Shop items (docs/milestones/M4b.md §3.3). Part of the price functions in
 * actions.ts, so a price is charged exactly as the screen shows it.
 */
import { CONTENT, type Content } from "../content";
import { roundPrice } from "./price";
import type { GameState } from "./state";

/** The price with the sale, if one is active: never lower than what the sale can still save. */
export function salePrice(state: Pick<GameState, "turbo">, fullPrice: number, content: Content = CONTENT): number {
  const { sale } = state.turbo;
  if (sale === null) return roundPrice(fullPrice);
  return roundPrice(Math.max(fullPrice * (1 - content.turbo.saleShare), fullPrice - sale.savingLeft));
}

/** After a purchase on sale: the clock runs, and what was saved is used up. A purchase that saved nothing (the limit is too small for its price) changes nothing. `state` is the state after paying. */
export function afterSalePurchase(state: GameState, fullPrice: number, paid: number): GameState {
  const { sale } = state.turbo;
  if (sale === null) return state;
  const saved = roundPrice(fullPrice) - paid;
  if (saved <= 0) return state;
  const savingLeft = sale.savingLeft - saved;
  return { ...state, turbo: { ...state.turbo, sale: savingLeft > 0 ? { ...sale, savingLeft, started: true } : null } };
}
