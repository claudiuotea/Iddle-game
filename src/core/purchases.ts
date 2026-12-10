/**
 * What can be bought right now, as one list (used by the simulator; the screen's "can…" flags come from
 * the same predicates and prices). No rules of its own: availability and prices are in actions.ts and deposit.ts.
 */
import { CONTENT, type Content, type LineId, type ShopItemId } from "../content";
import {
  buyLevels,
  buyShopItem,
  cannotPay,
  hireMechanic,
  levelCost,
  mechanicCost,
  mechanicLevelReached,
  nextLockedLineId,
  shopItemCost,
  shopItemLineLocked,
  unlockCost,
  unlockLine,
  type ActionResult,
} from "./actions";
import { buyDepositCap, depositCapCost, depositCapOpen, nextDepositCapLevel } from "./deposit";
import { currentEra, type GameState } from "./state";

export type PurchaseOption =
  | { kind: "unlockLine" | "mechanic"; lineId: LineId; cost: number; affordable: boolean }
  | { kind: "levels"; lineId: LineId; count: number; cost: number; affordable: boolean }
  | { kind: "shopItem"; itemId: ShopItemId; cost: number; affordable: boolean }
  | { kind: "depositCap"; level: number; cost: number; affordable: boolean };

/**
 * Everything the rules allow buying now, affordable or not; one "levels" option (count 1) per unlocked line.
 * The era change isn't in the list: a simulated player's mistake must never change era.
 */
export function purchaseOptions(state: GameState, content: Content = CONTENT): PurchaseOption[] {
  const era = currentEra(state, content);
  const options: PurchaseOption[] = [];
  const price = (cost: number) => ({ cost, affordable: cannotPay(state, cost) === null });

  const nextLine = nextLockedLineId(state, content);
  if (nextLine !== null) options.push({ kind: "unlockLine", lineId: nextLine, ...price(unlockCost(state, nextLine, content)) });
  for (const { id: lineId } of era.lines) {
    const line = state.lines[lineId];
    if (!line || line.level < 1) continue;
    options.push({ kind: "levels", lineId, count: 1, ...price(levelCost(state, lineId, 1, content)) });
    if (!line.hasMechanic && mechanicLevelReached(state, lineId, content)) {
      options.push({ kind: "mechanic", lineId, ...price(mechanicCost(state, lineId, content)) });
    }
  }
  for (const item of era.shop) {
    if (state.shopOwned.includes(item.id) || shopItemLineLocked(state, item)) continue;
    options.push({ kind: "shopItem", itemId: item.id, ...price(shopItemCost(state, item.id, content)) });
  }
  const capLevel = nextDepositCapLevel(state, content);
  if (capLevel !== null && depositCapOpen(state, capLevel, content)) {
    options.push({ kind: "depositCap", level: capLevel, ...price(depositCapCost(state, capLevel, content)) });
  }
  return options;
}

/** Runs the matching action. */
export function applyPurchase(state: GameState, option: PurchaseOption, content: Content = CONTENT): ActionResult {
  switch (option.kind) {
    case "unlockLine":
      return unlockLine(state, option.lineId, content);
    case "mechanic":
      return hireMechanic(state, option.lineId, content);
    case "levels":
      return buyLevels(state, option.lineId, option.count, content);
    case "shopItem":
      return buyShopItem(state, option.itemId, content);
    case "depositCap":
      return buyDepositCap(state, content);
  }
}
