/**
 * Selectors for the screen: everything the Garage screen shows, computed from the state,
 * so the UI never re-implements a rule.
 */
import { CONTENT, type Content, type LineId, type ModifierStat, type ShopItemDef, type ShopItemId } from "../content";
import {
  cannotPay,
  levelCost,
  maxAffordableLevels,
  mechanicCost,
  mechanicLevelReached,
  nextLockedLineId,
  shopItemCost,
  shopItemLineLocked,
  unlockCost,
} from "./actions";
import { depositCapCost, depositCapSeconds, nextDepositCapLevel } from "./deposit";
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
  /** Pay per repair at level 1 with current multipliers = what every level adds (the teaser for locked lines). */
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

export interface DepositView {
  amount: number;
  filledSeconds: number;
  capSeconds: number;
  /** The fill time reached the cap: further time away earns nothing until the player collects. */
  full: boolean;
  /** Production per second while away (automated lines only). */
  fillRatePerSecond: number;
  /** Any mechanic hired: time away fills the deposit. */
  earnsAway: boolean;
  capLevel: number;
  /** Cap hours of every level (the cap ladder), index = cap level. */
  capHours: number[];
  /** What a full deposit holds at the current income, at the current and the next cap. */
  capAmount: number;
  nextCapAmount: number | null;
  /** Next cap level's hours and price; null at the top level. */
  nextCapHours: number | null;
  nextCapCost: number | null;
  canUpgrade: boolean;
}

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
  deposit: DepositView;
}

/** Affordability for every button: the same rule as the actions. */
const canPay = (state: GameState, cost: number): boolean => cannotPay(state, cost) === null;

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
    deposit: getDepositView(state, content),
  };
}

export function getDepositView(state: GameState, content: Content = CONTENT): DepositView {
  const levels = content.deposit.capLevels;
  const capSeconds = depositCapSeconds(state, content);
  const income = incomePerSecond(state, content);
  const nextLevel = nextDepositCapLevel(state, content);
  const next = nextLevel === null ? null : levels[nextLevel]!;
  const nextCapCost = nextLevel === null ? null : depositCapCost(state, nextLevel, content);
  const nextCapSeconds = next ? next.hours * 3600 : null;
  return {
    amount: state.deposit.amount,
    filledSeconds: state.deposit.filledSeconds,
    capSeconds,
    full: state.deposit.filledSeconds >= capSeconds,
    fillRatePerSecond: income,
    earnsAway: Object.values(state.lines).some((l) => l.hasMechanic),
    capLevel: state.deposit.capLevel,
    capHours: levels.map((l) => l.hours),
    capAmount: capSeconds * income,
    nextCapAmount: nextCapSeconds === null ? null : nextCapSeconds * income,
    nextCapHours: next ? next.hours : null,
    nextCapCost,
    canUpgrade: nextCapCost !== null && canPay(state, nextCapCost),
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
  const mechanicAvailable = mechanicLevelReached(state, lineId, content);
  const unlockPrice = unlockCost(state, lineId, content);
  const mechanicPrice = mechanicCost(state, lineId, content);
  return {
    id: lineId,
    name: def.name,
    status: !unlocked ? "locked" : line.hasMechanic ? "automated" : "manual",
    isNextUnlock,
    unlockCost: unlockPrice,
    canUnlock: isNextUnlock && canPay(state, unlockPrice),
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
    canBuyLevel: unlocked && canPay(state, cost),
    payGain: def.basePay * levelCount * payMult,
    nextMilestone,
    previousMilestone,
    mechanicLevel: content.lines.mechanicLevel,
    mechanicAvailable,
    mechanicCost: mechanicPrice,
    canHireMechanic: mechanicAvailable && !line.hasMechanic && canPay(state, mechanicPrice),
  };
}

function shopItemView(state: GameState, item: ShopItemDef, content: Content): ShopItemView {
  const owned = state.shopOwned.includes(item.id);
  const locked = shopItemLineLocked(state, item);
  const cost = shopItemCost(state, item.id, content);
  const target = item.effect.stat === "tapPower" ? "taps" : item.effect.target;
  const lineName = (id: string) => currentEra(state, content).lines.find((l) => l.id === id)?.name ?? id;
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    cost,
    stat: item.effect.stat,
    target: item.effect.stat === "tapPower" ? "all" : item.effect.target,
    multiplier: item.effect.multiplier,
    owned,
    canBuy: !owned && !locked && canPay(state, cost),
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
    canPay(state, cost) ? 0 : income > 0 ? (cost - state.coins) / income : null;

  const lineId = nextLockedLineId(state, content);
  if (lineId !== null) {
    const def = era.lines.find((l) => l.id === lineId)!;
    const cost = unlockCost(state, lineId, content);
    return { kind: "unlockLine", id: lineId, name: def.name, cost, canBuy: canPay(state, cost), etaSeconds: eta(cost) };
  }
  const item = [...era.shop]
    .sort((a, b) => a.cost - b.cost)
    .find((i) => !state.shopOwned.includes(i.id) && !shopItemLineLocked(state, i));
  if (item) {
    const cost = shopItemCost(state, item.id, content);
    return { kind: "shopItem", id: item.id, name: item.name, cost, canBuy: canPay(state, cost), etaSeconds: eta(cost) };
  }
  return { kind: "none" };
}
