/** Energy for raids (GDD §7): refills with game time, the same in play and away. Never sold. */
import type { Content } from "../content";
import { eraReached, type EnergyState, type GameState } from "./state";

/** A whole refill this close counts as done (float noise of many small steps). */
const NOISE = 1e-6;

/** The refill of `seconds` of game time. Nothing refills before the era of raids, or at the maximum and above. */
export function refillEnergy(state: Pick<GameState, "energy" | "eraIndex">, seconds: number, content: Content): EnergyState {
  const { energy } = state;
  const { max, refillSeconds } = content.raids.energy;
  if (energy.amount >= max || !eraReached(state, content.raids.era, content)) return energy;
  const total = energy.refillSeconds + seconds;
  const amount = Math.min(max, energy.amount + Math.floor((total + NOISE) / refillSeconds));
  if (amount >= max) return { amount, refillSeconds: 0 };
  return { amount, refillSeconds: Math.max(0, total - (amount - energy.amount) * refillSeconds) };
}

/** Energy from a reward: can go above the refill's maximum, but not above what rewards may reach. */
export function addEnergy(energy: EnergyState, reward: number, content: Content): EnergyState {
  if (reward === 0) return energy;
  const { max, maxWithRewards } = content.raids.energy;
  const amount = Math.min(maxWithRewards, energy.amount + reward);
  return { amount, refillSeconds: amount >= max ? 0 : energy.refillSeconds };
}

/** Energy of a loaded save, within the rules. */
export function normalizeEnergy(energy: EnergyState, content: Content): EnergyState {
  const { max, maxWithRewards, refillSeconds } = content.raids.energy;
  const amount = Math.min(maxWithRewards, Math.max(0, Math.floor(energy.amount)));
  return { amount, refillSeconds: amount >= max ? 0 : Math.min(refillSeconds, Math.max(0, energy.refillSeconds)) };
}
