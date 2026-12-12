/**
 * The single place where multipliers are combined: Shop items and Blueprints (activeModifiers) and a line's level
 * milestones. Later systems (damage, boosts) only add sources to activeModifiers; the rest stays the same.
 */
import { CONTENT, type Content, type LineId, type Milestone, type Modifier, type ModifierStat } from "../content";
import { currentEra, type GameState } from "./state";

export function activeModifiers(state: GameState, content: Content = CONTENT): Modifier[] {
  const shop = currentEra(state, content).shop;
  const modifiers = shop.filter((item) => state.shopOwned.includes(item.id)).map((item) => item.effect);
  if (state.blueprints > 0) {
    modifiers.push({ stat: "pay", target: "all", multiplier: 1 + content.prestige.incomePerBlueprint * state.blueprints });
  }
  if (state.turbo.boostSeconds > 0) modifiers.push({ stat: "pay", target: "all", multiplier: content.turbo.boostMultiplier });
  return modifiers;
}

/**
 * The same state with its normal income. For everything that looks further ahead than a boost lasts, and for time away:
 * deposit, waiting times, coin bag, rush order.
 */
export function withoutBoosts(state: GameState): GameState {
  return state.turbo.boostSeconds > 0 ? { ...state, turbo: { ...state.turbo, boostSeconds: 0 } } : state;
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
