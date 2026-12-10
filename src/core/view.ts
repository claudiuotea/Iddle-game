/**
 * Selectors for the screen: everything the Garage screen shows, computed from the state,
 * so the UI never re-implements a rule.
 */
import { CONTENT, type Content, type LineId, type ModifierStat, type ShopItemDef, type ShopItemId } from "../content";
import { levelCost, maxAffordableLevels, nextLockedLineId, shopItemLineLocked } from "./actions";
import { payMultiplier } from "./modifiers";
import { incomePerSecond, lineStats } from "./production";
import { currentEra, type GameState } from "./state";

/** How many levels the level-up button buys: 1, 10, or as many as affordable ("max", at least 1). */
export type BuyAmount = 1 | 10 | "max";

export interface LineView {
  id: LineId;
  name: string;
  status: "locked" | "manual" | "automated";
  isNextUnlock: boolean;
  unlockCost: number;
  canUnlock: boolean;
  level: number;
  repairing: boolean;
  progress: number;
  repairsCompleted: number;
  repairSeconds: number;
  payPerRepair: number;
  /** Pay per repair at level 1 with current multipliers (the "Earns $X per repair" teaser for locked lines). */
  basePayPerRepair: number;
  incomePerSecond: number;
  /** Levels the level-up button buys with the chosen BuyAmount (>= 1). */
  levelCount: number;
  /** Price of those levels. */
  levelCost: number;
  canBuyLevel: boolean;
  /** Extra pay per repair after buying those levels. */
  payGain: number;
  /** Next of the speed milestones, null after the last one. */
  nextMilestone: number | null;
  /** The milestone before nextMilestone (0 before the first). */
  previousMilestone: number;
  mechanicLevel: number;
  mechanicAvailable: boolean;
  mechanicCost: number;
  canHireMechanic: boolean;
}

export interface ShopItemView {
  id: ShopItemId;
  name: string;
  description: string;
  cost: number;
  stat: ModifierStat;
  /** The line the item affects, or "all" (tap power items are "all"). */
  target: LineId | "all";
  multiplier: number;
  owned: boolean;
  canBuy: boolean;
  /** "Bicycle", "All lines" or "Taps": which card the item affects. */
  targetName: string;
  /** The locked line this item waits for, or null if it is available. */
  lockedLineName: string | null;
}

export type GoalView =
  | { kind: "unlockLine"; id: LineId; name: string; cost: number; canBuy: boolean; etaSeconds: number | null }
  | { kind: "shopItem"; id: ShopItemId; name: string; cost: number; canBuy: boolean; etaSeconds: number | null }
  | { kind: "none" };

export interface GarageView {
  eraName: string;
  coins: number;
  incomePerSecond: number;
  lines: LineView[];
  /** Sorted by cost. */
  shop: ShopItemView[];
  shopOwnedCount: number;
  /** Items that can be bought right now (the Shop badge). */
  shopAffordableCount: number;
  goal: GoalView;
}

export function getGarageView(state: GameState, buyAmount: BuyAmount = 1, content: Content = CONTENT): GarageView {
  const era = currentEra(state, content);
  const income = incomePerSecond(state, content);
  const shop = [...era.shop].sort((a, b) => a.cost - b.cost).map((item) => shopItemView(state, item, content));
  return {
    eraName: era.name,
    coins: state.coins,
    incomePerSecond: income,
    lines: era.lines.map((def) => lineView(state, def.id, buyAmount, content)),
    shop,
    shopOwnedCount: shop.filter((i) => i.owned).length,
    shopAffordableCount: shop.filter((i) => i.canBuy).length,
    goal: getGoal(state, content),
  };
}

function lineView(state: GameState, lineId: LineId, buyAmount: BuyAmount, content: Content): LineView {
  const def = currentEra(state, content).lines.find((l) => l.id === lineId)!;
  const line = state.lines[lineId]!;
  const unlocked = line.level >= 1;
  const stats = lineStats(state, lineId, content);
  const isNextUnlock = nextLockedLineId(state, content) === lineId;
  const levelCount = !unlocked ? 1 : buyAmount === "max" ? Math.max(1, maxAffordableLevels(state, lineId, content)) : buyAmount;
  const cost = unlocked ? levelCost(state, lineId, levelCount, content) : 0;
  const milestones = content.lines.speedMilestones;
  const nextMilestone = milestones.find((m) => m > line.level) ?? null;
  const previousMilestone = [...milestones].reverse().find((m) => m <= line.level) ?? 0;
  const payMult = payMultiplier(state, lineId, content);
  const mechanicAvailable = unlocked && line.level >= content.lines.mechanicLevel;
  return {
    id: lineId,
    name: def.name,
    status: !unlocked ? "locked" : line.hasMechanic ? "automated" : "manual",
    isNextUnlock,
    unlockCost: def.unlockCost,
    canUnlock: isNextUnlock && state.coins >= def.unlockCost,
    level: line.level,
    repairing: line.repairing,
    progress: line.progress,
    repairsCompleted: line.repairsCompleted,
    repairSeconds: stats.repairSeconds,
    payPerRepair: stats.payPerRepair,
    basePayPerRepair: def.basePay * payMult,
    incomePerSecond: stats.incomePerSecond,
    levelCount,
    levelCost: cost,
    canBuyLevel: unlocked && Number.isFinite(cost) && state.coins >= cost,
    payGain: def.basePay * levelCount * payMult,
    nextMilestone,
    previousMilestone,
    mechanicLevel: content.lines.mechanicLevel,
    mechanicAvailable,
    mechanicCost: def.mechanicCost,
    canHireMechanic: mechanicAvailable && !line.hasMechanic && state.coins >= def.mechanicCost,
  };
}

function shopItemView(state: GameState, item: ShopItemDef, content: Content): ShopItemView {
  const owned = state.shopOwned.includes(item.id);
  const locked = shopItemLineLocked(state, item);
  const target = item.effect.stat === "tapPower" ? "taps" : item.effect.target;
  const lineName = (id: string) => currentEra(state, content).lines.find((l) => l.id === id)?.name ?? id;
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    cost: item.cost,
    stat: item.effect.stat,
    target: item.effect.stat === "tapPower" ? "all" : item.effect.target,
    multiplier: item.effect.multiplier,
    owned,
    canBuy: !owned && !locked && state.coins >= item.cost,
    targetName: target === "taps" ? "Taps" : target === "all" ? "All lines" : lineName(target),
    lockedLineName: locked ? lineName(item.effect.target) : null,
  };
}

/**
 * The goal strip: the next locked line; otherwise the cheapest Shop item not owned and available;
 * otherwise nothing. (From M4 the era goal joins this list.)
 */
export function getGoal(state: GameState, content: Content = CONTENT): GoalView {
  const era = currentEra(state, content);
  const income = incomePerSecond(state, content);
  const eta = (cost: number): number | null =>
    state.coins >= cost ? 0 : income > 0 ? (cost - state.coins) / income : null;

  const lineId = nextLockedLineId(state, content);
  if (lineId !== null) {
    const def = era.lines.find((l) => l.id === lineId)!;
    const cost = def.unlockCost;
    return { kind: "unlockLine", id: lineId, name: def.name, cost, canBuy: state.coins >= cost, etaSeconds: eta(cost) };
  }
  const item = [...era.shop]
    .sort((a, b) => a.cost - b.cost)
    .find((i) => !state.shopOwned.includes(i.id) && !shopItemLineLocked(state, i));
  if (item) {
    return { kind: "shopItem", id: item.id, name: item.name, cost: item.cost, canBuy: state.coins >= item.cost, etaSeconds: eta(item.cost) };
  }
  return { kind: "none" };
}
