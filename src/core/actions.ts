/**
 * Player actions. Each returns a new state or a failure reason, and never changes its input.
 */
import { CONTENT, type Content, type LineId, type ShopItemDef, type ShopItemId } from "../content";
import { PROGRESS_EPSILON, addEarnings, lineStats, splitProgress, tapProgress } from "./production";
import { isMeaningful, type GameEvent } from "./events";
import { tapPlayTime } from "./playTime";
import { afterSalePurchase, salePrice } from "./sale";
import { roundPrice } from "./price";
import { currentEra, findLineDef, isLastEra, type GameState, type LineState } from "./state";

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
  | "maxLevel"
  /** buyDepositCap: the next level can only be bought from a later era on. */
  | "eraLocked"
  /** acceptRushOrder: there is no offer right now. */
  | "noOffer"
  /** pickTurboCard: the meter isn't full (or not open yet). */
  | "turboNotFull"
  /** pickTurboCard: this card would do nothing now. */
  | "cardUnavailable"
  /** startRaid: before the era of raids. */
  | "raidsLocked"
  | "notEnoughEnergy"
  /** startRaid: a bag size that isn't offered. */
  | "unknownStake"
  /** startRaid: the rest after the last raid still runs. */
  | "raidResting"
  /** startRaid and changeEra: a raid has to be ended first. */
  | "raidRunning"
  /** openSafe and stopRaid: no raid has started. */
  | "noRaid"
  | "safeOpen"
  /** stopRaid: at least one safe has to be opened. */
  | "nothingOpened"
  /** openSafe: the raid's coins have reached its loot cap; only stopping is left. */
  | "bagFull"
  /** sendCapsule: before its era, or while a flight isn't collected yet. */
  | "capsuleLocked"
  | "capsuleAway"
  /** collectCapsule: none has landed. */
  | "capsuleNotBack"
  /** repairLine: no line is damaged. */
  | "nothingDamaged"
  /** startRevenge: no raid log entry with this id. */
  | "unknownEntry"
  /** startRevenge: already taken, or too long ago. */
  | "revengeOver"
  /** Daily actions before the first day has started. */
  | "noDay"
  /** claimDayGift: today's gift was taken. */
  | "alreadyClaimed"
  /** claimGift: no visit gift is ready (all taken today, too soon after the last, or not on a real visit). */
  | "giftNotReady"
  /** winBackStreak: no broken streak can be won back today. */
  | "noWinBack"
  /** winBackStreak "missions": today's missions aren't all done. */
  | "winBackNotEarned";

export type ActionResult = { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: ActionFailure };

export const fail = (reason: ActionFailure): ActionResult => ({ ok: false, reason });

/** Why the state can't pay `cost`, or null if it can. A non-finite price is never payable. */
export function cannotPay(state: GameState, cost: number): ActionFailure | null {
  if (!Number.isFinite(cost)) return "costNotFinite";
  return state.coins >= cost ? null : "notEnoughCoins";
}

/** A finished purchase. A meaningful one ends the time of being stuck (help.ts). */
export function purchased(state: GameState, event: GameEvent, content: Content): ActionResult {
  const next = isMeaningful(event, content) && state.help.stuckSeconds > 0 ? { ...state, help: { ...state.help, stuckSeconds: 0 } } : state;
  return { ok: true, state: next, events: [event] };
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

  const { maxPerSecond, windowSeconds } = content.taps;
  const now = state.elapsedSeconds;
  const recent = state.recentTapTimes.filter((t) => t > now - windowSeconds);
  if (recent.length >= maxPerSecond) return fail("rateLimited");

  const totalTaps = state.stats.totalTaps + 1;
  let next: GameState = {
    ...state,
    recentTapTimes: [...recent, now],
    stats: { ...state.stats, totalTaps },
  };
  const tapped: GameEvent[] = [{ type: "tapped", lineId, totalTaps }];
  const timed = tapPlayTime(next, lineId, content);
  next = timed.state;
  tapped.push(...timed.events);

  if (!line.repairing) {
    return { ok: true, state: withLine(next, lineId, { ...line, repairing: true, progress: 0 }), events: tapped };
  }

  const total = line.progress + tapProgress(state, content);
  if (total < 1 - PROGRESS_EPSILON) return { ok: true, state: withLine(next, lineId, { ...line, progress: total }), events: tapped };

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
    state: addEarnings(next, earned, content),
    events: [...tapped, { type: "repairsCompleted", lineId, count, earned, via: "tap" }],
  };
}

// ---------- Lines ----------

/** The first locked line of the era, which is the only one that can be unlocked. */
export function nextLockedLineId(state: GameState, content: Content = CONTENT): LineId | null {
  const def = currentEra(state, content).lines.find((l) => (state.lines[l.id]?.level ?? 0) < 1);
  return def ? def.id : null;
}

/** Price of unlocking a line (Infinity for an unknown line). */
export function unlockCost(state: GameState, lineId: LineId, content: Content = CONTENT): number {
  const def = findLineDef(state, lineId, content);
  return def ? salePrice(state, def.unlockCost, content) : Number.POSITIVE_INFINITY;
}

export function unlockLine(state: GameState, lineId: LineId, content: Content = CONTENT): ActionResult {
  const line = state.lines[lineId];
  if (!findLineDef(state, lineId, content) || !line) return fail("unknownId");
  if (line.level >= 1) return fail("alreadyOwned");
  if (nextLockedLineId(state, content) !== lineId) return fail("notNextLine");
  const cost = unlockCost(state, lineId, content);
  const unpaid = cannotPay(state, cost);
  if (unpaid) return fail(unpaid);
  const next = withLine(state, lineId, { ...line, level: 1, hasMechanic: false, repairing: false, progress: 0 });
  const { unlockCost: fullPrice } = findLineDef(state, lineId, content)!;
  return purchased(afterSalePurchase({ ...next, coins: state.coins - cost }, fullPrice, cost), { type: "lineUnlocked", lineId, cost }, content);
}

/**
 * Price of `count` level-ups starting from the line's current level. The upgrade from level L
 * costs levelCostBase × levelCostGrowth^(L-1), so several levels are a geometric sum. The total is
 * rounded once, as the button shows it, not per level.
 */
export function levelCost(state: GameState, lineId: LineId, count: number, content: Content = CONTENT): number {
  const def = findLineDef(state, lineId, content);
  const level = state.lines[lineId]?.level ?? 0;
  if (!def) return Number.POSITIVE_INFINITY;
  const first = def.levelCostBase * def.levelCostGrowth ** (Math.max(level, 1) - 1);
  const g = def.levelCostGrowth;
  return roundPrice(g === 1 ? first * count : (first * (g ** count - 1)) / (g - 1));
}

/** How many levels the current coins can buy at once (0 if not even one, or the line is locked). */
export function maxAffordableLevels(state: GameState, lineId: LineId, content: Content = CONTENT): number {
  const def = findLineDef(state, lineId, content);
  const level = state.lines[lineId]?.level ?? 0;
  if (!def || level < 1) return 0;
  const first = def.levelCostBase * def.levelCostGrowth ** (level - 1);
  if (!Number.isFinite(state.coins) || state.coins < levelCost(state, lineId, 1, content)) return 0;
  const g = def.levelCostGrowth;
  let n = g === 1 ? Math.floor(state.coins / first) : Math.floor(Math.log(1 + (state.coins * (g - 1)) / first) / Math.log(g));
  // The logarithm ignores price rounding (and can be off in floating point); settle with levelCost.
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
  return purchased({ ...next, coins: state.coins - cost }, { type: "levelsBought", lineId, count, cost, level }, content);
}

/** Price of a line's mechanic (Infinity for an unknown line). */
export function mechanicCost(state: GameState, lineId: LineId, content: Content = CONTENT): number {
  const def = findLineDef(state, lineId, content);
  return def ? salePrice(state, def.mechanicCost, content) : Number.POSITIVE_INFINITY;
}

/** Whether the line is unlocked and has the level a mechanic needs (true also once hired). */
export function mechanicLevelReached(state: GameState, lineId: LineId, content: Content = CONTENT): boolean {
  const level = state.lines[lineId]?.level ?? 0;
  return level >= 1 && level >= content.lines.mechanicLevel;
}

/** Hires the line's mechanic: from then on it repairs on its own. Starts the line if it was idle. */
export function hireMechanic(state: GameState, lineId: LineId, content: Content = CONTENT): ActionResult {
  const line = state.lines[lineId];
  if (!findLineDef(state, lineId, content) || !line) return fail("unknownId");
  if (line.level < 1) return fail("locked");
  if (line.hasMechanic) return fail("alreadyOwned");
  if (!mechanicLevelReached(state, lineId, content)) return fail("levelTooLow");
  const cost = mechanicCost(state, lineId, content);
  const unpaid = cannotPay(state, cost);
  if (unpaid) return fail(unpaid);
  const next = withLine(state, lineId, { ...line, hasMechanic: true, repairing: true });
  const mechanicsOwned = Object.values(next.lines).filter((l) => l.hasMechanic).length;
  const { mechanicCost: fullPrice } = findLineDef(state, lineId, content)!;
  return purchased(
    afterSalePurchase({ ...next, coins: state.coins - cost }, fullPrice, cost),
    { type: "mechanicHired", lineId, cost, mechanicsOwned },
    content,
  );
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

/** Price of a Shop item (Infinity for an unknown item). */
export function shopItemCost(state: GameState, itemId: ShopItemId, content: Content = CONTENT): number {
  const item = findShopItem(state, itemId, content);
  return item ? salePrice(state, item.cost, content) : Number.POSITIVE_INFINITY;
}

export function buyShopItem(state: GameState, itemId: ShopItemId, content: Content = CONTENT): ActionResult {
  const item = findShopItem(state, itemId, content);
  if (!item) return fail("unknownId");
  if (state.shopOwned.includes(itemId)) return fail("alreadyOwned");
  if (shopItemLineLocked(state, item)) return fail("lineLocked");
  const cost = shopItemCost(state, itemId, content);
  const unpaid = cannotPay(state, cost);
  if (unpaid) return fail(unpaid);
  const next = { ...state, coins: state.coins - cost, shopOwned: [...state.shopOwned, itemId] };
  return purchased(afterSalePurchase(next, item.cost, cost), { type: "shopItemBought", itemId, cost }, content);
}

// ---------- Era goal ----------

/**
 * How much dearer the goal of the last era is after this many finished runs of it. The only place that knows this
 * formula: the user may still change it (docs/milestones/M4a.md §12, decision 5).
 */
function repeatGoalFactor(lastEraRuns: number, content: Content): number {
  return 1 + content.prestige.repeatGoalGrowth * lastEraRuns;
}

/** Price of the current era's goal, e.g. "Move to the Workshop" (bought with changeEra, eraChange.ts). */
export function eraGoalCost(state: Pick<GameState, "eraIndex" | "lastEraRuns">, content: Content = CONTENT): number {
  const { cost } = currentEra(state, content).goal;
  return roundPrice(isLastEra(state, content) ? cost * repeatGoalFactor(state.lastEraRuns, content) : cost);
}
