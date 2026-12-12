/** What the energy, the RAID button and the raid sheet say (docs/milestones/M5a.md §5). Pure, so it is unit-tested. */
import type { SafeDef } from "../content";
import type { RaidLevelView, RaidsView, RunningRaidView } from "../core/raid";
import { formatMoney } from "./format";
import { formatClock } from "./turboTexts";

/** "7/10"; null before the raids' era: nothing is drawn. */
export function energyText({ open, energy }: RaidsView): string | null {
  return open ? `${energy.amount}/${energy.max}` : null;
}

/** Said at a tap on the energy. */
export function energyMessage({ energy }: RaidsView): string {
  return energy.secondsToNext === null ? "Your energy is full. Time for a raid!" : `Next energy in ${formatClock(energy.secondsToNext)}`;
}

/** A mark on the RAID button: energy is being wasted, or a raid is waiting. */
export function raidBadge({ open, energy, raid }: RaidsView): boolean {
  return open && (raid !== null || energy.amount >= energy.max);
}

/** An energy find shows as a few coins in the pile. */
const ENERGY_IN_PILE = 0.15;

export interface SafeText {
  kind: SafeDef["kind"];
  text: string;
}

export function safeText({ safe, coins }: { safe: SafeDef; coins: number }): SafeText {
  switch (safe.kind) {
    case "coins":
      return { kind: "coins", text: formatMoney(coins, "down") };
    case "energy":
      return { kind: "energy", text: `+${safe.energy} energy` };
    case "empty":
      return { kind: "empty", text: "Empty" };
    case "alarm":
      return { kind: "alarm", text: "ALARM" };
  }
}

/** Units of the best find of a level; Infinity if all its finds are equal, because then none is special. */
export function jackpotUnits(level: Pick<RaidLevelView, "safes">): number {
  const units = level.safes.flatMap(({ safe }) => (safe.kind === "coins" ? [safe.units] : []));
  return units.length > 1 ? Math.max(...units) : Number.POSITIVE_INFINITY;
}

export const isJackpot = (safe: SafeDef, jackpot: number): boolean => safe.kind === "coins" && safe.units >= jackpot;

/** Size of the pile of loot on screen, 0..1: against the best that this level can give. */
export function pileSize(raid: RunningRaidView, level: Pick<RaidLevelView, "safes">): number {
  const best = Math.max(...level.safes.map(({ safe }) => (safe.kind === "coins" ? safe.units : 0)));
  const opened = raid.safes.filter((s) => s !== null);
  const units = opened.reduce((sum, { safe }) => sum + (safe.kind === "coins" ? safe.units : 0), 0);
  return Math.min(1, units / (best * (opened.length + raid.picksLeft)) + (raid.energy > 0 ? ENERGY_IN_PILE : 0));
}

export interface RaidLevelTexts {
  id: string;
  name: string;
  energy: string;
  /** How many of the safes are alarms. */
  alarms: string;
  risky: boolean;
  /** What is in the safes: the money, and everything else but the alarms. */
  money: string;
  others: string;
  canStart: boolean;
}

export function raidLevelTexts(level: RaidLevelView): RaidLevelTexts {
  const total = level.safes.reduce((sum, s) => sum + s.count, 0);
  const alarms = level.safes.reduce((sum, s) => sum + (s.safe.kind === "alarm" ? s.count : 0), 0);
  const list = (kinds: SafeDef["kind"][]) => level.safes.filter((s) => kinds.includes(s.safe.kind));
  return {
    id: level.id,
    name: level.name,
    energy: String(level.energy),
    alarms: alarms === 0 ? "No alarm" : `Alarm in ${alarms} of ${total} safes`,
    risky: alarms > 0,
    money: list(["coins"])
      .map((s) => `${s.count} × ${formatMoney(s.coins, "down")}`)
      .join("   "),
    others: list(["energy", "empty"])
      .map((s) => (s.safe.kind === "energy" ? `${s.count} with ${s.safe.energy} energy` : `${s.count} empty`))
      .join("   "),
    canStart: level.canStart,
  };
}

/** Under the title of the list of levels. */
export function raidListNote({ energy }: RaidsView): string {
  const next = energy.secondsToNext === null ? "" : `, next in ${formatClock(energy.secondsToNext)}`;
  return `Your energy: ${energy.amount}/${energy.max}${next}`;
}

/** Said when a level's energy is missing. */
export function notEnoughEnergy(level: RaidLevelView, view: RaidsView): string {
  const { secondsToNext } = view.energy;
  return `You need ${level.energy} energy${secondsToNext === null ? "" : `. Next one in ${formatClock(secondsToNext)}`}`;
}

/** "$1.2M", "$1.2M and 2 energy", "2 energy"; null for nothing. */
function lootText(coins: number, energy: number): string | null {
  const parts = [coins > 0 ? formatMoney(coins, "down") : null, energy > 0 ? `${energy} energy` : null].filter((p) => p !== null);
  return parts.length > 0 ? parts.join(" and ") : null;
}

export interface RunningRaidTexts {
  title: string;
  note: string;
  loot: string;
  /** The real chance that the next safe is an alarm. */
  risk: string;
  risky: boolean;
  /** null: nothing is opened yet, so there is nothing to stop. */
  stop: string | null;
}

export function runningRaidTexts(raid: RunningRaidView): RunningRaidTexts {
  const loot = lootText(raid.coins, raid.energy);
  const safes = raid.picksLeft === 1 ? "safe" : "safes";
  return {
    title: `Raid: ${raid.targetName}`,
    note: raid.canStop ? `You can open ${raid.picksLeft} more ${safes}` : `Open up to ${raid.picksLeft} ${safes}`,
    loot: `Loot: ${loot ?? "nothing yet"}`,
    risk: raid.alarmsLeft === 0 ? "No alarm here. Open them all!" : `Alarm: ${raid.alarmsLeft} of ${raid.closedLeft}. It takes all the loot!`,
    risky: raid.alarmsLeft > 0,
    stop: !raid.canStop ? null : loot === null ? "Stop with nothing" : `Stop and keep ${loot}`,
  };
}

export interface RaidEndTexts {
  headline: string;
  note: string;
}

/** `lost`: the loot before the alarm. */
export function raidEndTexts(outcome: "stopped" | "finished" | "alarm", won: { coins: number; energy: number }, lost: { coins: number; energy: number }): RaidEndTexts {
  if (outcome === "alarm") {
    const loot = lootText(lost.coins, lost.energy);
    return { headline: "Alarm! You had to run.", note: loot === null ? "You had no loot yet." : `Left behind: ${loot}` };
  }
  const loot = lootText(won.coins, won.energy);
  return { headline: loot === null ? "Nothing this time" : `You got ${loot}!`, note: "This is what was in all the safes." };
}
