/**
 * The single place where multipliers are combined. Later systems (Blueprints, damage, boosts)
 * only add sources to activeModifiers; the rest stays the same.
 */
import { CONTENT, type Content, type LineId, type Modifier, type ModifierStat } from "../content";
import { currentEra, type GameState } from "./state";

export function activeModifiers(state: GameState, content: Content = CONTENT): Modifier[] {
  const shop = currentEra(state, content).shop;
  return shop.filter((item) => state.shopOwned.includes(item.id)).map((item) => item.effect);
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

/** Number of speed milestones reached at this level. */
export function milestonesReached(level: number, content: Content = CONTENT): number {
  return content.lines.speedMilestones.filter((m) => level >= m).length;
}

export function payMultiplier(state: GameState, lineId: LineId, content: Content = CONTENT): number {
  return product(state, "pay", lineId, content);
}

export function speedMultiplier(state: GameState, lineId: LineId, content: Content = CONTENT): number {
  const level = state.lines[lineId]?.level ?? 0;
  const milestones = content.lines.milestoneSpeedMultiplier ** milestonesReached(level, content);
  return milestones * product(state, "speed", lineId, content);
}

export function tapPower(state: GameState, content: Content = CONTENT): number {
  return product(state, "tapPower", null, content);
}
