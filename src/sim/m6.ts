/**
 * Measurements of the M6 study (docs/milestones/M6-sim.md), taken with SimOptions.m6. The rules themselves are the game's (src/core/defense.ts
 * since M6b): the simulator only counts what they did.
 */
import type { Content, LineId } from "../content";
import { normalState } from "../core/modifiers";
import { lineStats } from "../core/production";
import type { GameState } from "../core/state";

/** What the study measures per era. */
export interface M6EraStats {
  /** The player's own raids (revenge included), and energy that couldn't refill because it was at its limit (in energy). */
  raids: number;
  energyWasted: number;
  /** Returns from time away, those of 30 minutes or more, and those that showed a theft. */
  returns: number;
  longReturns: number;
  returnsRaided: number;
  thefts: number;
  /** Raids stopped by a shield. */
  blocked: number;
  /** Offline income without raids (nobody raids, no line damaged), and what thefts and damage took of it. */
  offlineGross: number;
  stolen: number;
  damageLost: number;
  /** Highest share of one absence's offline income lost to thefts and damage. */
  worstShare: number;
  /** Highest share of one absence's offline income taken by its thefts alone (the 20-30% cap per absence, user decision 2026-12-15). */
  worstTheftShare: number;
  repairs: number;
  repairCost: number;
  /** Returns with a damaged line whose repair cost more than the coins at hand (the player tries again at the next return). */
  repairsUnaffordable: number;
  /** Per repair: its cost ÷ the income the damage takes per hour (so: hours of damage the repair is worth). */
  repairHoursSum: number;
  /** Revenge raids taken. */
  revenges: number;
}

export const newM6Stats = (): M6EraStats => ({
  raids: 0,
  energyWasted: 0,
  returns: 0,
  longReturns: 0,
  returnsRaided: 0,
  thefts: 0,
  blocked: 0,
  offlineGross: 0,
  stolen: 0,
  damageLost: 0,
  worstShare: 0,
  worstTheftShare: 0,
  repairs: 0,
  repairCost: 0,
  repairsUnaffordable: 0,
  repairHoursSum: 0,
  revenges: 0,
});

/** The same content without raids on the player: what an absence would have earned (the counterfactual of offlineGross). */
export function withoutIncomingRaids(content: Content): Content {
  return { ...content, defense: { ...content.defense, maxRaidsPerWindow: 0 } };
}

/** Income per hour that the damage takes from the line (normal income: without boosts and without the damage itself). */
export function damageCostPerHour(state: GameState, lineId: LineId, content: Content): number {
  return (1 - content.defense.damagedPay) * lineStats(normalState(state), lineId, content).incomePerSecond * 3600;
}
