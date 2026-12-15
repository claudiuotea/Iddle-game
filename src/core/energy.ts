/** Energy for raids (GDD §7): refills with game time, the same in play and away. Never sold. Streak perks raise its maximum and speed (perks.ts). */
import type { Content } from "../content";
import { energyRefill } from "./perks";
import { eraReached, type EnergyState, type GameState } from "./state";

/** A whole refill this close counts as done (float noise of many small steps). */
const NOISE = 1e-6;

type EnergyHolder = Pick<GameState, "energy" | "eraIndex" | "daily">;

/** The refill of `seconds` of game time. Nothing refills before the era of raids, or at the maximum and above. */
export function refillEnergy(state: EnergyHolder, seconds: number, content: Content): EnergyState {
  const { energy } = state;
  const { max, refillSeconds } = energyRefill(state, content);
  if (energy.amount >= max || !eraReached(state, content.raids.era, content)) return energy;
  const total = energy.refillSeconds + seconds;
  const amount = Math.min(max, energy.amount + Math.floor((total + NOISE) / refillSeconds));
  if (amount >= max) return { amount, refillSeconds: 0 };
  return { amount, refillSeconds: Math.max(0, total - (amount - energy.amount) * refillSeconds) };
}

/**
 * Seconds of game time until the refill brings energy to `amount`: 0 if it is there already, null if the refill can't reach it
 * (above the maximum, or before the era of raids).
 */
export function secondsUntilEnergy(state: EnergyHolder, amount: number, content: Content): number | null {
  const { energy } = state;
  if (energy.amount >= amount) return 0;
  const { max, refillSeconds } = energyRefill(state, content);
  if (amount > max || !eraReached(state, content.raids.era, content)) return null;
  return (amount - energy.amount) * refillSeconds - energy.refillSeconds;
}

/** Energy from a reward: can go above the refill's maximum, but not above what rewards may reach. */
export function addEnergy(state: Pick<GameState, "energy" | "daily">, reward: number, content: Content): EnergyState {
  const { energy } = state;
  if (reward === 0) return energy;
  const { max } = energyRefill(state, content);
  const amount = Math.min(content.raids.energy.maxWithRewards, energy.amount + reward);
  return { amount, refillSeconds: amount >= max ? 0 : energy.refillSeconds };
}

/** Energy of a loaded save (its perks already fitted), within the rules. */
export function normalizeEnergy(state: Pick<GameState, "energy" | "daily">, content: Content): EnergyState {
  const { energy } = state;
  const { max, refillSeconds } = energyRefill(state, content);
  const amount = Math.min(content.raids.energy.maxWithRewards, Math.max(0, Math.floor(energy.amount)));
  return { amount, refillSeconds: amount >= max ? 0 : Math.min(refillSeconds, Math.max(0, energy.refillSeconds)) };
}
