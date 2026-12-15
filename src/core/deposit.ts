/**
 * The deposit (GDD §6): money earned while away waits here until the player collects it. It holds at
 * most cap seconds of production since the last collect; the cap can be raised with coins.
 */
import { CONTENT, type Content } from "../content";
import { cannotPay, fail, purchased, type ActionResult } from "./actions";
import { addEarnings } from "./production";
import { perks } from "./perks";
import { roundPrice } from "./price";
import { eraReached, type GameState } from "./state";

/** Most production seconds the deposit holds at its current cap level, with the streak perks' extra time (every level). */
export function depositCapSeconds(state: Pick<GameState, "deposit" | "daily">, content: Content = CONTENT): number {
  return capLevelDef(state.deposit.capLevel, content).hours * 3600 + perks(state, content).depositSeconds;
}

function capLevelDef(capLevel: number, content: Content): Content["deposit"]["capLevels"][number] {
  const def = content.deposit.capLevels[capLevel];
  if (!def) throw new RangeError(`no deposit cap level ${capLevel}`);
  return def;
}

/**
 * Moves the deposit into coins (counted as run earnings now, not when it was earned) and restarts the
 * cap's fill time. It ends the absence and the deposit's thefts (defense.ts). Fails with "depositEmpty" when there is nothing to collect.
 */
export function collectDeposit(state: GameState, content: Content = CONTENT): ActionResult {
  const amount = state.deposit.amount;
  if (!(amount > 0)) return fail("depositEmpty");
  // Collecting is a real visit: the absence ends, and the thefts start over with the deposit (user decisions 2026-12-15).
  const defense = { ...state.defense, absence: null, theft: null };
  const daily = { ...state.daily, visitSeconds: null };
  const next = addEarnings({ ...state, deposit: { ...state.deposit, amount: 0, filledSeconds: 0 }, defense, daily }, amount, content);
  return { ok: true, state: next, events: [{ type: "depositCollected", amount }] };
}

/** The cap level that can be bought next, or null at the top level. */
export function nextDepositCapLevel(state: Pick<GameState, "deposit">, content: Content = CONTENT): number | null {
  const next = state.deposit.capLevel + 1;
  return next < content.deposit.capLevels.length ? next : null;
}

/** Whether the player has reached the era from which this cap level can be bought. Levels owned earlier stay owned. */
export function depositCapOpen(state: Pick<GameState, "eraIndex">, level: number, content: Content = CONTENT): boolean {
  return eraReached(state, capLevelDef(level, content).era, content);
}

/** Price of a deposit cap level (Infinity for a level that doesn't exist). */
export function depositCapCost(_state: GameState, level: number, content: Content = CONTENT): number {
  const def = content.deposit.capLevels[level];
  return def ? roundPrice(def.cost) : Number.POSITIVE_INFINITY;
}

/** Buys the next deposit cap level. Fails with "maxLevel" at the top, "eraLocked" before its era, "notEnoughCoins" without the coins. */
export function buyDepositCap(state: GameState, content: Content = CONTENT): ActionResult {
  const capLevel = nextDepositCapLevel(state, content);
  if (capLevel === null) return fail("maxLevel");
  if (!depositCapOpen(state, capLevel, content)) return fail("eraLocked");
  const cost = depositCapCost(state, capLevel, content);
  const unpaid = cannotPay(state, cost);
  if (unpaid) return fail(unpaid);
  return purchased(
    { ...state, coins: state.coins - cost, deposit: { ...state.deposit, capLevel } },
    { type: "depositCapUpgraded", capLevel, hours: capLevelDef(capLevel, content).hours, cost },
    content,
  );
}
