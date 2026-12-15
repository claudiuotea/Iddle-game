/**
 * Shields (GDD §9.3, docs/milestones/M7.md §3.7): the one place that gives them and fits them to the most a player can hold. Every source
 * (the era of defending, a raid's shield safe, the day gift, the all-three bonus) goes through addShields.
 */
import { CONTENT, type Content } from "../content";
import type { GameEvent } from "./events";
import { perks } from "./perks";
import { eraReached, type GameState } from "./state";

export type ShieldSource = "unlock" | "safe" | "daily" | "bonus";

/** The most shields this player can hold: the streak perk's slot adds one (perks.ts). */
export function shieldsMax(state: Pick<GameState, "daily">, content: Content = CONTENT): number {
  return content.shields.max + Math.floor(perks(state, content).shieldSlots);
}

/** A shield count fitted to the rules: a whole number in [0, max]. */
export function clampShields(shields: number, max: number): number {
  return Math.min(max, Math.max(0, Math.floor(shields)));
}

/** How many more shields fit now: none before the era of defending. */
export function shieldsRoom(state: Pick<GameState, "eraIndex" | "defense" | "daily">, content: Content = CONTENT): number {
  if (!eraReached(state, content.defense.era, content)) return 0;
  return Math.max(0, shieldsMax(state, content) - state.defense.shields);
}

/** Gives up to `n` shields: nothing before the era of defending, never above the max. `shieldsGained` only when some were gained. */
export function addShields(
  state: GameState,
  n: number,
  source: ShieldSource,
  content: Content = CONTENT,
): { state: GameState; gained: number; events: GameEvent[] } {
  const gained = Number.isFinite(n) ? Math.max(0, Math.min(Math.floor(n), shieldsRoom(state, content))) : 0;
  if (gained === 0) return { state, gained, events: [] };
  return {
    state: { ...state, defense: { ...state.defense, shields: state.defense.shields + gained } },
    gained,
    events: [{ type: "shieldsGained", amount: gained, source }],
  };
}
