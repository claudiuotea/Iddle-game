/**
 * Which cards a full Turbo offers (docs/milestones/M5b.md §3). They are drawn once, when the meter gets full, from the saved
 * random state, and are part of the save: neither waiting nor reloading draws again.
 */
import type { Content } from "../content";
import { createRng } from "./rng";
import { currentEra, type GameState, type TurboState } from "./state";

export const TURBO_CARDS = ["boost", "bag", "sale", "energy"] as const;
export type TurboCard = (typeof TURBO_CARDS)[number];

/** Whether a sale could lower any price of this era's run: a vehicle, mechanic or Shop item is still missing. */
function saleHasUse(state: GameState, content: Content): boolean {
  const era = currentEra(state, content);
  return era.lines.some((l) => !state.lines[l.id]?.hasMechanic) || era.shop.some((i) => !state.shopOwned.includes(i.id));
}

/** Whether the card would do anything now. A card that can't be used isn't drawn, but it can become useless while the meter waits. */
export function cardHasUse(state: GameState, card: TurboCard, content: Content): boolean {
  if (card === "sale") return state.turbo.sale === null && saleHasUse(state, content);
  if (card === "energy") return state.energy.amount < content.raids.energy.maxWithRewards;
  return true;
}

/** Draws the cards of a meter that has just become full; each useful card is equally likely. In the order of TURBO_CARDS. */
export function drawCards(state: GameState, content: Content): Pick<GameState, "rngState"> & Pick<TurboState, "cards"> {
  const cards = TURBO_CARDS.filter((card) => cardHasUse(state, card, content));
  const rng = createRng(state.rngState);
  while (cards.length > content.turbo.cardsOffered) cards.splice(rng.int(0, cards.length - 1), 1);
  return { rngState: rng.getState(), cards };
}
