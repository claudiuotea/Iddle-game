/**
 * Player actions. Each returns a new state or a failure reason, and never changes its input.
 */
import { CONTENT, type Content, type LineId, type ShopItemDef, type ShopItemId } from "../content";
import { tapPower } from "./modifiers";
import { PROGRESS_EPSILON, addEarnings, lineStats, splitProgress } from "./production";
import type { GameEvent } from "./events";
import { currentEra, findLineDef, type GameState, type LineState } from "./state";

export type ActionFailure =
  | "unknownId"
  | "locked"
  | "notNextLine"
  | "notEnoughCoins"
  | "levelTooLow"
  | "alreadyOwned"
  | "lineLocked"
  | "rateLimited"
  /** The price overflowed to Infinity (or is NaN): nothing can pay it. */
  | "costNotFinite"
  /** collectDeposit: nothing to collect. */
  | "depositEmpty"
  /** buyDepositCap: already at the highest level. */
  | "maxLevel";

export type ActionResult = { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: ActionFailure };

export const fail = (reason: ActionFailure): ActionResult => ({ ok: false, reason });

/** Why the state can't pay `cost`, or null if it can. A non-finite price is never payable. */
export function cannotPay(state: GameState, cost: number): ActionFailure | null {
  if (!Number.isFinite(cost)) return "costNotFinite";
  return state.coins >= cost ? null : "notEnoughCoins";
}

function withLine(state: GameState, lineId: LineId, line: LineState): GameState {
  return { ...state, lines: { ...state.lines, [lineId]: line } };
}

// ---------- Taps ----------

/**
 * Taps a vehicle at game time state.elapsedSeconds. On an idle manual line the tap starts a repair;
 * on a repairing line it adds progressPerTap × tap power, paying out when the repair completes.
 * At most taps.maxPerSecond taps are accepted per sliding window, across all lines.
 */
export function tapLine(state: GameState, lineId: LineId, content: Content = CONTENT): ActionResult {
  const line = state.lines[lineId];
  if (!findLineDef(state, lineId, content) || !line) return fail("unknownId");
  if (line.level < 1) return fail("locked");

  const { maxPerSecond, windowSeconds, progressPerTap } = content.taps;
  const now = state.elapsedSeconds;
  const recent = state.recentTapTimes.filter((t) => t > now - windowSeconds);
  if (recent.length >= maxPerSecond) return fail("rateLimited");

  const totalTaps = state.stats.totalTaps + 1;
  let next: GameState = {
    ...state,
    recentTapTimes: [...recent, now],
    stats: { ...state.stats, totalTaps },
  };
  const tapped: GameEvent = { type: "tapped", lineId, totalTaps };

  if (!line.repairing) {
    return { ok: true, state: withLine(next, lineId, { ...line, repairing: true, progress: 0 }), events: [tapped] };
  }

  const total = line.progress + progressPerTap * tapPower(state, content);
  if (total < 1 - PROGRESS_EPSILON) return { ok: true, state: withLine(next, lineId, { ...line, progress: total }), events: [tapped] };

  const { payPerRepair } = lineStats(state, lineId, content);
  let count = 1;
  if (line.hasMechanic) {
    const { completions, progress } = splitProgress(total);
    count = completions;
    next = withLine(next, lineId, { ...line, progress, repairsCompleted: line.repairsCompleted + completions });
  } else {
    next = withLine(next, lineId, { ...line, repairing: false, progress: 0, repairsCompleted: line.repairsCompleted + 1 });
  }
  const earned = count * payPerRepair;
  return {
    ok: true,
    state: addEarnings(next, earned),
    events: [tapped, { type: "repairsCompleted", lineId, count, earned, via: "tap" }],
  };
}

// ---------- Lines ----------

/** The first locked line of the era, which is the only one that can be unlocked. */
export function nextLockedLineId(state: GameState, content: Content = CONTENT): LineId | null {
  const def = currentEra(state, content).lines.find((l) => (state.lines[l.id]?.level ?? 0) < 1);
  return def ? def.id : null;
}

export function unlockLine(state: GameState, lineId: LineId, content: Content = CONTENT): ActionResult {
  const def = findLineDef(state, lineId, content);
  const line = state.lines[lineId];
  if (!def || !line) return fail("unknownId");
  if (line.level >= 1) return fail("alreadyOwned");
  if (nextLockedLineId(state, content) !== lineId) return fail("notNextLine");
  const unpaid = cannotPay(state, def.unlockCost);
  if (unpaid) return fail(unpaid);
  const next = withLine(state, lineId, { ...line, level: 1, hasMechanic: false, repairing: false, progress: 0 });
  return {
    ok: true,
    state: { ...next, coins: state.coins - def.unlockCost },
    events: [{ type: "lineUnlocked", lineId, cost: def.unlockCost }],
  };
}

/**
 * Price of `count` level-ups starting from the line's current level. The upgrade from level L
 * costs levelCostBase × levelCostGrowth^(L-1), so several levels are a geometric sum.
 */
export function levelCost(state: GameState, lineId: LineId, count: number, content: Content = CONTENT): number {
  const def = findLineDef(state, lineId, content);
  const level = state.lines[lineId]?.level ?? 0;
  if (!def) return Number.POSITIVE_INFINITY;
  const first = def.levelCostBase * def.levelCostGrowth ** (Math.max(level, 1) - 1);
  const g = def.levelCostGrowth;
  return g === 1 ? first * count : (first * (g ** count - 1)) / (g - 1);
}

/** How many levels the current coins can buy at once (0 if not even one, or the line is locked). */
export function maxAffordableLevels(state: GameState, lineId: LineId, content: Content = CONTENT): number {
  const def = findLineDef(state, lineId, content);
  const level = state.lines[lineId]?.level ?? 0;
  if (!def || level < 1) return 0;
  const first = def.levelCostBase * def.levelCostGrowth ** (level - 1);
  if (!Number.isFinite(state.coins) || !(state.coins >= first)) return 0;
  const g = def.levelCostGrowth;
  let n = g === 1 ? Math.floor(state.coins / first) : Math.floor(Math.log(1 + (state.coins * (g - 1)) / first) / Math.log(g));
  // The logarithm can be off by one in floating point; settle on the exact answer with levelCost.
  n = Math.max(n, 1);
  while (levelCost(state, lineId, n + 1, content) <= state.coins) n++;
  while (n > 0 && levelCost(state, lineId, n, content) > state.coins) n--;
  return n;
}

/** Buys `count` levels (an integer >= 1), all or nothing. */
export function buyLevels(state: GameState, lineId: LineId, count: number, content: Content = CONTENT): ActionResult {
  if (!Number.isInteger(count) || count < 1) throw new RangeError(`count must be an integer >= 1, got ${count}`);
  const line = state.lines[lineId];
  if (!findLineDef(state, lineId, content) || !line) return fail("unknownId");
  if (line.level < 1) return fail("locked");
  const cost = levelCost(state, lineId, count, content);
  const unpaid = cannotPay(state, cost);
  if (unpaid) return fail(unpaid);
  const level = line.level + count;
  const next = withLine(state, lineId, { ...line, level });
  return {
    ok: true,
    state: { ...next, coins: state.coins - cost },
    events: [{ type: "levelsBought", lineId, count, cost, level }],
  };
}

/** Hires the line's mechanic: from then on it repairs on its own. Starts the line if it was idle. */
export function hireMechanic(state: GameState, lineId: LineId, content: Content = CONTENT): ActionResult {
  const def = findLineDef(state, lineId, content);
  const line = state.lines[lineId];
  if (!def || !line) return fail("unknownId");
  if (line.level < 1) return fail("locked");
  if (line.hasMechanic) return fail("alreadyOwned");
  if (line.level < content.lines.mechanicLevel) return fail("levelTooLow");
  const unpaid = cannotPay(state, def.mechanicCost);
  if (unpaid) return fail(unpaid);
  const next = withLine(state, lineId, { ...line, hasMechanic: true, repairing: true });
  const mechanicsOwned = Object.values(next.lines).filter((l) => l.hasMechanic).length;
  return {
    ok: true,
    state: { ...next, coins: state.coins - def.mechanicCost },
    events: [{ type: "mechanicHired", lineId, cost: def.mechanicCost, mechanicsOwned }],
  };
}

// ---------- Shop ----------

export function findShopItem(state: GameState, itemId: ShopItemId, content: Content = CONTENT): ShopItemDef | undefined {
  return currentEra(state, content).shop.find((i) => i.id === itemId);
}

/** True when the item targets a single line that is still locked (it can't be bought yet). */
export function shopItemLineLocked(state: GameState, item: ShopItemDef): boolean {
  const target = item.effect.stat === "tapPower" ? "all" : item.effect.target;
  return target !== "all" && (state.lines[target]?.level ?? 0) < 1;
}

export function buyShopItem(state: GameState, itemId: ShopItemId, content: Content = CONTENT): ActionResult {
  const item = findShopItem(state, itemId, content);
  if (!item) return fail("unknownId");
  if (state.shopOwned.includes(itemId)) return fail("alreadyOwned");
  if (shopItemLineLocked(state, item)) return fail("lineLocked");
  const unpaid = cannotPay(state, item.cost);
  if (unpaid) return fail(unpaid);
  return {
    ok: true,
    state: { ...state, coins: state.coins - item.cost, shopOwned: [...state.shopOwned, itemId] },
    events: [{ type: "shopItemBought", itemId, cost: item.cost }],
  };
}
