/**
 * The single place where multipliers are combined: Shop items and Blueprints (activeModifiers) and a line's level
 * milestones. Later systems (damage, boosts) only add sources to activeModifiers; the rest stays the same.
 */
import { CONTENT, type Content, type LineId, type Milestone, type Modifier, type ModifierStat } from "../content";
import { perks } from "./perks";
import { currentEra, type GameState } from "./state";

export function activeModifiers(state: GameState, content: Content = CONTENT): Modifier[] {
  const shop = currentEra(state, content).shop;
  const modifiers = shop.filter((item) => state.shopOwned.includes(item.id)).map((item) => item.effect);
  if (state.blueprints > 0) {
    modifiers.push({ stat: "pay", target: "all", multiplier: 1 + content.prestige.incomePerBlueprint * state.blueprints });
  }
  // Streak perks (perks.ts): permanent, so part of the normal income, like Blueprints.
  const { incomeShare } = perks(state, content);
  if (incomeShare > 0) modifiers.push({ stat: "pay", target: "all", multiplier: 1 + incomeShare });
  if (state.turbo.boostSeconds > 0) modifiers.push({ stat: "pay", target: "all", multiplier: content.turbo.boostMultiplier });
  // A line damaged by a raider (defense.ts) pays less until it is repaired: in play, away, and in every waiting time.
  const damaged = state.defense.damagedLineId;
  if (damaged !== null) modifiers.push({ stat: "pay", target: damaged, multiplier: content.defense.damagedPay });
  return modifiers;
}

/**
 * The same state without a boost: its real income over time. For everything that looks further ahead than a boost lasts, and for time away:
 * the deposit's filling and waiting times. A damaged line still counts damaged here.
 */
export function withoutBoosts(state: GameState): GameState {
  return state.turbo.boostSeconds > 0 ? { ...state, turbo: { ...state.turbo, boostSeconds: 0 } } : state;
}

/**
 * The same state with its normal income: no boost and no damage. Every reward or price measured in seconds of income uses it (raid loot,
 * capsule, coin bag, sale, rush order, repair), so damage never lowers a reward or makes the repair cheaper (M6b §3.4, decision I).
 */
export function normalState(state: GameState): GameState {
  const plain = withoutBoosts(state);
  return plain.defense.damagedLineId === null ? plain : { ...plain, defense: { ...plain.defense, damagedLineId: null } };
}

function product(state: GameState, stat: ModifierStat, lineId: LineId | null, content: Content): number {
  let result = 1;
  for (const m of activeModifiers(state, content)) {
    if (m.stat !== stat) continue;
    if (lineId !== null && m.target !== "all" && m.target !== lineId) continue;
    result *= m.multiplier;
  }
  return result;
}

/** Product of the milestones for one stat reached at this level. */
export function milestoneMultiplier(level: number, stat: Milestone["stat"], content: Content = CONTENT): number {
  let result = 1;
  for (const m of content.lines.milestones) {
    if (m.level > level) break; // ascending
    if (m.stat === stat) result *= m.multiplier;
  }
  return result;
}

/** The first milestone above this level, or null after the last one. */
export function nextMilestone(level: number, content: Content = CONTENT): Milestone | null {
  return content.lines.milestones.find((m) => m.level > level) ?? null;
}

export function payMultiplier(state: GameState, lineId: LineId, content: Content = CONTENT): number {
  const level = state.lines[lineId]?.level ?? 0;
  return milestoneMultiplier(level, "pay", content) * product(state, "pay", lineId, content);
}

export function speedMultiplier(state: GameState, lineId: LineId, content: Content = CONTENT): number {
  const level = state.lines[lineId]?.level ?? 0;
  return milestoneMultiplier(level, "speed", content) * product(state, "speed", lineId, content);
}

export function tapPower(state: GameState, content: Content = CONTENT): number {
  return product(state, "tapPower", null, content);
}
