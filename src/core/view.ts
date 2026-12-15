/**
 * Selectors for the screen: everything the Garage screen shows, computed from the state,
 * so the UI never re-implements a rule.
 */
import { CONTENT, type Content, type EraDef, type LineId, type Milestone, type ModifierStat, type ShopItemDef, type ShopItemId } from "../content";
import {
  cannotPay,
  eraGoalCost,
  levelCost,
  maxAffordableLevels,
  mechanicCost,
  mechanicLevelReached,
  nextLockedLineId,
  shopItemCost,
  shopItemLineLocked,
  unlockCost,
} from "./actions";
import { depositCapCost, depositCapOpen, depositCapSeconds, nextDepositCapLevel } from "./deposit";
import { nextMilestone, payMultiplier, withoutBoosts } from "./modifiers";
import { handIncomePerSecond, incomePerSecond, lineStats, playIncomePerSecond } from "./production";
import { currentEra, eraRun, isLastEra, nextRun, type GameState } from "./state";

/** How many levels the level-up button buys: 1, 10, or as many as affordable ("max", at least 1). */
export type BuyAmount = 1 | 10 | "max";

export interface LineView {
  id: LineId;
  name: string;
  status: "locked" | "manual" | "automated";
  isNextUnlock: boolean;
  unlockCost: number;
  /** How much of the price the Turbo sale takes off, 0..1; 0 without a sale. */
  unlockSaleOff: number;
  canUnlock: boolean;
  level: number;
  repairing: boolean;
  progress: number;
  repairsCompleted: number;
  repairSeconds: number;
  payPerRepair: number;
  /** Pay per repair at level 1 with the current multipliers, reached pay milestones included (the teaser for locked lines). */
  basePayPerRepair: number;
  incomePerSecond: number;
  /** Levels the level-up button buys with the chosen BuyAmount (>= 1). */
  levelCount: number;
  /** Price of those levels. */
  levelCost: number;
  canBuyLevel: boolean;
  /** Extra pay per repair after buying those levels, milestones they reach included. */
  payGain: number;
  /** Extra income per second after buying those levels, milestones included; 0 without a mechanic. */
  incomeGain: number;
  /** The next level with a bonus, null after the last one. */
  nextMilestone: Milestone | null;
  /** Level of the milestone before nextMilestone (0 before the first). */
  previousMilestone: number;
  mechanicLevel: number;
  mechanicAvailable: boolean;
  mechanicCost: number;
  mechanicSaleOff: number;
  canHireMechanic: boolean;
  /** A raider damaged it: it pays less (already in its pay and income) until it is repaired (getDefense). */
  damaged: boolean;
}

export interface ShopItemView {
  id: ShopItemId;
  name: string;
  description: string;
  cost: number;
  /** How much of the price the Turbo sale takes off, 0..1. */
  saleOff: number;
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
  | { kind: "unlockLine"; id: LineId; name: string; cost: number; canBuy: boolean; etaSeconds: number | null; saleOff: number }
  | { kind: "shopItem"; id: ShopItemId; name: string; cost: number; canBuy: boolean; etaSeconds: number | null; saleOff: number }
  /** The era change. `id` names the run it starts, e.g. "workshop:1". Previewed and done by eraChange.ts. */
  | { kind: "eraGoal"; id: string; name: string; cost: number; canBuy: boolean; etaSeconds: number | null; saleOff: number };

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
  /** Null also while the level belongs to a later era (nextCapOpensIn). */
  nextCapCost: number | null;
  /** The era from which the next level can be bought, as a phrase ("in the Workshop"); null when it is open, and at the top. */
  nextCapOpensIn: string | null;
  canUpgrade: boolean;
}

export interface GarageView {
  era: {
    index: number;
    /** Number of eras in the game. */
    count: number;
    name: string;
    phrase: EraDef["phrase"];
    /** 1, or which run of the last era this is. */
    run: number;
  };
  blueprints: number;
  /** Extra income from Blueprints: 0.3 = +30%. */
  incomeBonus: number;
  coins: number;
  /** Automated lines: also what fills the deposit. */
  incomePerSecond: number;
  /** Lines without a mechanic, while the player keeps them running. */
  handIncomePerSecond: number;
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

/** The part of a price that the Turbo sale takes off, 0..1. */
function saleOff(state: GameState, price: (state: GameState) => number): number {
  if (state.turbo.sale === null) return 0;
  return 1 - price(state) / price({ ...state, turbo: { ...state.turbo, sale: null } });
}

export function getGarageView(state: GameState, buyAmount: BuyAmount = 1, content: Content = CONTENT): GarageView {
  const era = currentEra(state, content);
  const shop = [...era.shop].sort((a, b) => a.cost - b.cost).map((item) => shopItemView(state, item, content));
  return {
    era: { index: state.eraIndex, count: content.eras.length, name: era.name, phrase: era.phrase, run: eraRun(state, content) },
    blueprints: state.blueprints,
    incomeBonus: state.blueprints * content.prestige.incomePerBlueprint,
    coins: state.coins,
    incomePerSecond: incomePerSecond(state, content),
    handIncomePerSecond: handIncomePerSecond(state, content),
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
  const income = incomePerSecond(withoutBoosts(state), content);
  const nextLevel = nextDepositCapLevel(state, content);
  const next = nextLevel === null ? null : levels[nextLevel]!;
  const open = nextLevel !== null && depositCapOpen(state, nextLevel, content);
  const nextCapCost = open ? depositCapCost(state, nextLevel, content) : null;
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
    nextCapOpensIn: next && !open ? content.eras.find((e) => e.id === next.era)!.phrase.in : null,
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
  const upgraded: GameState = { ...state, lines: { ...state.lines, [lineId]: { ...line, level: line.level + levelCount } } };
  const after = lineStats(upgraded, lineId, content);
  const previousMilestone = content.lines.milestones.filter((m) => m.level <= line.level).at(-1)?.level ?? 0;
  const mechanicAvailable = mechanicLevelReached(state, lineId, content);
  const unlockPrice = unlockCost(state, lineId, content);
  const mechanicPrice = mechanicCost(state, lineId, content);
  return {
    id: lineId,
    name: def.name,
    status: !unlocked ? "locked" : line.hasMechanic ? "automated" : "manual",
    isNextUnlock,
    unlockCost: unlockPrice,
    unlockSaleOff: saleOff(state, (s) => unlockCost(s, lineId, content)),
    canUnlock: isNextUnlock && canPay(state, unlockPrice),
    level: line.level,
    repairing: line.repairing,
    progress: line.progress,
    repairsCompleted: line.repairsCompleted,
    repairSeconds: stats.repairSeconds,
    payPerRepair: stats.payPerRepair,
    basePayPerRepair: def.basePay * payMultiplier(state, lineId, content),
    incomePerSecond: stats.incomePerSecond,
    levelCount,
    levelCost: cost,
    canBuyLevel: unlocked && canPay(state, cost),
    payGain: after.payPerRepair - stats.payPerRepair,
    incomeGain: after.incomePerSecond - stats.incomePerSecond,
    nextMilestone: nextMilestone(line.level, content),
    previousMilestone,
    mechanicLevel: content.lines.mechanicLevel,
    mechanicAvailable,
    mechanicCost: mechanicPrice,
    mechanicSaleOff: saleOff(state, (s) => mechanicCost(s, lineId, content)),
    canHireMechanic: mechanicAvailable && !line.hasMechanic && canPay(state, mechanicPrice),
    damaged: state.defense.damagedLineId === lineId,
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
    saleOff: saleOff(state, (s) => shopItemCost(s, item.id, content)),
    stat: item.effect.stat,
    target: item.effect.stat === "tapPower" ? "all" : item.effect.target,
    multiplier: item.effect.multiplier,
    owned,
    canBuy: !owned && !locked && canPay(state, cost),
    targetName: target === "taps" ? "Taps" : target === "all" ? "All lines" : lineName(target),
    lockedLineName: locked ? lineName(item.effect.target) : null,
  };
}

/** The name of the era goal. In the last era it says which run comes next: "Jump to Galaxy 2". */
export function eraGoalName(state: GameState, content: Content = CONTENT): string {
  const { name } = currentEra(state, content).goal;
  return isLastEra(state, content) ? `${name} ${eraRun(nextRun(state, content), content)}` : name;
}

/**
 * The goal strip, first match: the next locked line; the era goal if it can be paid; the cheapest Shop item that is
 * available and costs less than the era goal; the era goal to save for.
 */
export function getGoal(state: GameState, content: Content = CONTENT): GoalView {
  const era = currentEra(state, content);
  const income = playIncomePerSecond(withoutBoosts(state), content);
  const price = (cost: number) => {
    const canBuy = canPay(state, cost);
    return { cost, canBuy, etaSeconds: canBuy ? 0 : income > 0 ? (cost - state.coins) / income : null };
  };

  const lineId = nextLockedLineId(state, content);
  if (lineId !== null) {
    const { name } = era.lines.find((l) => l.id === lineId)!;
    return { kind: "unlockLine", id: lineId, name, ...price(unlockCost(state, lineId, content)), saleOff: saleOff(state, (s) => unlockCost(s, lineId, content)) };
  }

  const next = nextRun(state, content);
  const id = `${currentEra(next, content).id}:${eraRun(next, content)}`;
  const eraGoal: GoalView = { kind: "eraGoal", id, name: eraGoalName(state, content), ...price(eraGoalCost(state, content)), saleOff: 0 };
  if (eraGoal.canBuy) return eraGoal;

  const item = [...era.shop]
    .sort((a, b) => a.cost - b.cost)
    .find((i) => !state.shopOwned.includes(i.id) && !shopItemLineLocked(state, i));
  const itemCost = item ? shopItemCost(state, item.id, content) : Number.POSITIVE_INFINITY;
  if (item && itemCost < eraGoal.cost) return { kind: "shopItem", id: item.id, name: item.name, ...price(itemCost), saleOff: saleOff(state, (s) => shopItemCost(s, item.id, content)) };
  return eraGoal;
}
