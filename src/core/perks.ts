/**
 * Streak perks (docs/milestones/M7.md §3.3): small permanent bonuses earned at streak milestones (daily.ts), kept for good like Blueprints.
 * This is the one place where they act. Read by activeModifiers (income), depositCapSeconds (deposit), energy.ts (the refill's maximum and
 * time) and shieldsMax (shield slots). Each kind is at most its content.daily.streak.perkCaps, whatever the save says.
 */
import { CONTENT, type Content, type PerkTotals } from "../content";
import type { GameState } from "./state";

const KINDS = ["incomeShare", "depositSeconds", "energyCap", "refillShare", "shieldSlots"] as const satisfies readonly (keyof PerkTotals)[];

export const NO_PERKS: PerkTotals = { incomeShare: 0, depositSeconds: 0, energyCap: 0, refillShare: 0, shieldSlots: 0 };

/** The sums of the perks the player owns, kind by kind, each at most its cap. */
export function perks(state: Pick<GameState, "daily">, content: Content = CONTENT): PerkTotals {
  const owned = state.daily.streak.perks;
  if (owned.length === 0) return NO_PERKS;
  const { milestones, perkCaps } = content.daily.streak;
  const totals = { ...NO_PERKS };
  for (const day of new Set(owned)) {
    const perk = milestones.find((m) => m.day === day)?.perk;
    if (!perk) continue;
    for (const kind of KINDS) totals[kind] += perk[kind] ?? 0;
  }
  for (const kind of KINDS) totals[kind] = Math.min(perkCaps[kind], Math.max(0, totals[kind]));
  return totals;
}

/** The energy refill with the perks: the most it reaches, and the seconds per energy. */
export function energyRefill(state: Pick<GameState, "daily">, content: Content = CONTENT): { max: number; refillSeconds: number } {
  const { energyCap, refillShare } = perks(state, content);
  const { max, refillSeconds } = content.raids.energy;
  return { max: max + Math.floor(energyCap), refillSeconds: refillSeconds * (1 - refillShare) };
}
