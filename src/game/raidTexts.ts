/**
 * What the energy, the RAID button and the raid sheet say (docs/milestones/M5a.md §5, docs/ui/raid-stake-and-rest.md). Pure, so it is
 * unit-tested. The stake is called "bag size" on screen; no betting words (user decision C4, 2026-12-14).
 */
import type { SafeDef } from "../content";
import type { OpenedSafe, RaidLevelView, RaidsView, RaidStakeView, RunningRaidView } from "../core/raid";
import { formatHours, formatMoney, formatTime, formatTimeMinutes } from "./format";
import { formatClock } from "./turboTexts";

/** "7/10"; null before the raids' era: nothing is drawn. */
export function energyText({ open, energy }: RaidsView): string | null {
  return open ? `${energy.amount}/${energy.max}` : null;
}

/** Said at a tap on the energy. */
export function energyMessage({ energy, rest }: RaidsView): string {
  if (rest !== null) {
    const next = `Next raid in ${formatTimeMinutes(rest.secondsLeft)}.`;
    return energy.secondsToNext === null ? `Your energy is full. ${next}` : `Next energy in ${formatClock(energy.secondsToNext)}. ${next}`;
  }
  return energy.secondsToNext === null ? "Your energy is full. Time for a raid!" : `Next energy in ${formatClock(energy.secondsToNext)}`;
}

/** "Small bag ×1", "Big bag ×2", "Huge bag ×3" (other sizes: "Bag ×4"). */
export function bagName(stake: number): string {
  const name = ["Small bag", "Big bag", "Huge bag"][stake - 1] ?? "Bag";
  return `${name} ×${stake}`;
}

export interface RaidButtonTexts {
  /** waiting: a raid is open; resting; low: too little energy for any raid; full: energy is being wasted; ready. */
  kind: "waiting" | "resting" | "low" | "full" | "ready";
  label: string;
  /** The icon is faded while nothing can be done. */
  faded: boolean;
  badge: "go" | "rest" | "low" | null;
}

/** The RAID button in the bottom bar (raid-stake-and-rest.md §7); null before the raids' era. */
export function raidButtonTexts(view: RaidsView): RaidButtonTexts | null {
  if (!view.open) return null;
  if (view.raid !== null) return { kind: "waiting", label: "RAID", faded: false, badge: "go" };
  if (view.rest !== null) return { kind: "resting", label: formatTimeMinutes(view.rest.secondsLeft), faded: true, badge: "rest" };
  if (view.energy.amount < view.minEnergy) {
    const wait = Math.min(...view.levels.map((l) => l.stakes[0]?.secondsToEnergy ?? Number.POSITIVE_INFINITY));
    return { kind: "low", label: Number.isFinite(wait) ? formatTimeMinutes(wait) : "RAID", faded: true, badge: "low" };
  }
  if (view.energy.amount >= view.energy.max) return { kind: "full", label: "RAID", faded: false, badge: "go" };
  return { kind: "ready", label: "RAID", faded: false, badge: null };
}

/** The bag sizes of the sheet: one level's (they cost the same at every level). */
const bagsOf = (view: RaidsView): RaidStakeView[] => view.levels[0]?.stakes ?? [];

export interface StakeTexts {
  stake: number;
  name: string;
  /** "6 energy", or "4/6 energy" when there isn't enough. */
  energy: string;
  affordable: boolean;
  /** Energy against the cost, 0..1, for the fill of a bag that can't be paid yet. */
  progress: number;
}

/** The bag size choice (§2.3). `affordable` is about the energy only; the rest hides the choice. */
export function stakeTexts(view: RaidsView): StakeTexts[] {
  const { amount } = view.energy;
  return bagsOf(view).map((b) => {
    const affordable = amount >= b.energy;
    return { stake: b.stake, name: bagName(b.stake), energy: affordable ? `${b.energy} energy` : `${amount}/${b.energy} energy`, affordable, progress: Math.min(1, amount / b.energy) };
  });
}

/**
 * The line under the bag sizes (§2.5): it always speaks of the chosen size. `danger`: red, with the alarm lamp. With a big bag the risk is
 * said only of the levels with an alarm (a level without one can't lose the loot); each such row also says "you lose it all".
 */
export function stakeNote(view: RaidsView, chosen: number | null): { text: string; danger: boolean } {
  const bags = bagsOf(view);
  const bag = bags.find((b) => b.stake === chosen);
  const smallest = bags[0];
  if (!bag && smallest && view.energy.amount < smallest.energy) return { text: notEnoughForABag(smallest), danger: false };
  if (!bag) return { text: "Pick a bag size. A bigger bag holds more loot.", danger: false };
  if (bag.stake > 1) {
    const alarms = view.levels.some((l) => l.safes.some((s) => s.safe.kind === "alarm"));
    const loot = `×${bag.stake} loot for ${bag.energy} energy.`;
    return alarms ? { text: `${loot} Where there is an alarm, it takes it all.`, danger: true } : { text: loot, danger: false };
  }
  const next = bags.find((b) => view.energy.amount < b.energy && b.secondsToEnergy !== null);
  if (next) return { text: `Enough for a ${bagName(next.stake)} in ${formatTimeMinutes(next.secondsToEnergy!)}`, danger: false };
  return { text: "Small bag: an alarm takes this raid's loot.", danger: false };
}

/** No bag can be paid for (UI check, finding 3): "Not enough energy: a Small bag ×1 in 39m". */
function notEnoughForABag(smallest: RaidStakeView): string {
  const when = smallest.secondsToEnergy === null ? "" : ` in ${formatTimeMinutes(smallest.secondsToEnergy)}`;
  return `Not enough energy: a ${bagName(smallest.stake)}${when}`;
}

/** Said at a tap on a level before a bag is picked: pick one, or, when none can be paid for, how long until the smallest can. */
export function pickBagRefusal(view: RaidsView): string {
  const smallest = bagsOf(view)[0];
  return smallest && view.energy.amount < smallest.energy ? stakeTooBig(view, smallest.stake) : PICK_A_BAG;
}

/** Said at a tap on a bag that the energy can't pay for. */
export function stakeTooBig(view: RaidsView, stake: number): string {
  const bag = bagsOf(view).find((b) => b.stake === stake)!;
  const ready = bag.secondsToEnergy === null ? "." : `: ready in ${formatTimeMinutes(bag.secondsToEnergy)}.`;
  return `${bagName(stake)} needs ${bag.energy} energy. You have ${view.energy.amount}${ready}`;
}

export interface RestTexts {
  title: string;
  left: string;
  /** How much of the rest has passed, 0..1 (the bar fills toward "ready"). */
  fill: number;
  energy: string;
}

/** The rest panel (§3.2, §5.2); null without a rest. */
export function restTexts(view: RaidsView): RestTexts | null {
  const { rest, energy } = view;
  if (rest === null) return null;
  const bags = bagsOf(view);
  const enoughFor = (amount: number) => {
    const biggest = bags.filter((b) => b.energy <= amount).at(-1);
    return biggest && biggest.stake > 1 ? `, enough for a ${bagName(biggest.stake)}!` : "";
  };
  let line: string;
  if (energy.amount >= energy.max) line = `Energy is full: ${energy.amount}/${energy.max}${enoughFor(energy.amount)}`;
  else if (rest.energyAtEnd >= energy.max) line = `Energy keeps filling: full by then${enoughFor(rest.energyAtEnd)}`;
  else line = `Energy keeps filling: ${rest.energyAtEnd} by then${enoughFor(rest.energyAtEnd)}`;
  return { title: "Lying low after your raid", left: `Next raid in ${formatTime(rest.secondsLeft)}`, fill: Math.min(1, Math.max(0, 1 - rest.secondsLeft / rest.length)), energy: line };
}

/** Said at a tap on a level while resting. */
export function restingMessage(view: RaidsView): string {
  return `Lying low: next raid in ${formatTime(view.rest?.secondsLeft ?? 0)}`;
}

/** The rest line of the end page. */
export function restLine(restSeconds: number): string {
  const length = Number.isInteger(restSeconds / 3600) ? formatHours(restSeconds) : formatTimeMinutes(restSeconds);
  return `Lying low for ${length}. Energy keeps filling.`;
}

/** A toast when the rest ends while the game is open and the sheet closed (only with energy for a raid). */
export const REST_OVER = "Rested! Time for a raid.";

/** Said at a tap on a level before a bag size is picked. */
export const PICK_A_BAG = "Pick a bag size first.";

/** An energy find shows as a few coins in the pile. */
const ENERGY_IN_PILE = 0.15;

export interface SafeText {
  kind: SafeDef["kind"];
  text: string;
}

/** An opened safe: its amounts come from core, already with the bag size. `shieldsFull`: a shield safe gives nothing now. */
export function safeText({ safe, coins, energy }: OpenedSafe, shieldsFull = false): SafeText {
  switch (safe.kind) {
    case "coins":
      return { kind: "coins", text: formatMoney(coins, "down") };
    case "energy":
      return { kind: "energy", text: `+${energy} energy` };
    case "shield":
      return { kind: "shield", text: shieldsFull ? "Shields full" : "+1 shield" };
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
  /**
   * The button: "Pick a bag" before a size is chosen ("Need energy" when not even the smallest can be paid for), "REST" while resting,
   * otherwise "RAID" or "RAID ×2".
   */
  go: string;
  /** Under it: the energy of the chosen size, the time left of the rest, or nothing. */
  energy: string;
  /** Show the battery icon next to `energy`. */
  battery: boolean;
  /** How many of the safes are alarms. */
  alarms: string;
  risky: boolean;
  /** What is in the safes: the money, and everything else but the alarms. */
  money: string;
  others: string;
  canStart: boolean;
}

/**
 * One level of the list, with the chosen bag size (null: none chosen yet; the amounts are then the small bag's).
 * `rest`: the rest's seconds left, or null. The amounts come from the view, already multiplied. `shieldsFull`: a shield safe gives nothing now.
 */
export function raidLevelTexts(level: RaidLevelView, chosen: number | null = 1, rest: number | null = null, shieldsFull = false): RaidLevelTexts {
  const bag = level.stakes.find((b) => b.stake === chosen) ?? null;
  const safes = bag?.safes ?? level.safes;
  const total = safes.reduce((sum, s) => sum + s.count, 0);
  const alarms = safes.reduce((sum, s) => sum + (s.safe.kind === "alarm" ? s.count : 0), 0);
  const list = (kinds: SafeDef["kind"][]) => safes.filter((s) => kinds.includes(s.safe.kind));
  const big = bag !== null && bag.stake > 1;
  // The smallest bag needs more energy than there is (secondsToEnergy is 0 once there is enough).
  const wait = level.stakes[0]?.secondsToEnergy;
  const noBag = bag === null && wait !== 0 && wait !== undefined;
  const button =
    rest !== null
      ? { go: "REST", energy: formatTimeMinutes(rest), battery: false, canStart: false }
      : noBag
        ? { go: "Need energy", energy: wait === null ? "" : formatTimeMinutes(wait), battery: false, canStart: false }
        : bag === null
          ? { go: "Pick a bag", energy: "", battery: false, canStart: false }
          : { go: big ? `RAID ×${bag.stake}` : "RAID", energy: String(bag.energy), battery: true, canStart: bag.canStart };
  return {
    id: level.id,
    name: level.name,
    ...button,
    alarms: alarms === 0 ? "No alarm" : `Alarm in ${alarms} of ${total} safes${big && rest === null ? ": you lose it all" : ""}`,
    risky: alarms > 0,
    money: list(["coins"])
      .map((s) => `${s.count} × ${formatMoney(s.coins, "down")}`)
      .join("   "),
    others: list(["energy", "shield", "empty"])
      .map((s) => (s.safe.kind === "energy" ? `${s.count} with ${s.energy} energy` : s.safe.kind === "shield" ? `${s.count} with a shield${shieldsFull ? " (shields full)" : ""}` : `${s.count} empty`))
      .join("   "),
  };
}

/** Under the title of the list of levels. */
export function raidListNote({ energy }: RaidsView): string {
  const next = energy.secondsToNext === null ? "" : `, next in ${formatClock(energy.secondsToNext)}`;
  return `Your energy: ${energy.amount}/${energy.max}${next}`;
}

/** Said when the energy for a level and bag size is missing. */
export function notEnoughEnergy(energy: number, view: RaidsView): string {
  const { secondsToNext } = view.energy;
  return `You need ${energy} energy${secondsToNext === null ? "" : `. Next one in ${formatClock(secondsToNext)}`}`;
}

/** "$1.2M", "$1.2M and 2 energy", "2 energy", "$1.2M, 2 energy and 1 shield"; null for nothing. */
function lootText(coins: number, energy: number, shields = 0): string | null {
  const parts = [
    coins > 0 ? formatMoney(coins, "down") : null,
    energy > 0 ? `${energy} energy` : null,
    shields > 0 ? `${shields} ${shields === 1 ? "shield" : "shields"}` : null,
  ].filter((p) => p !== null);
  if (parts.length === 0) return null;
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

/** What a raid brings home: coins, energy and shields (QA M6 §2.2: a shield is loot, not "nothing"). */
export interface Loot {
  coins: number;
  energy: number;
  shields?: number;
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
  /** The loot cap is reached: the safes can't be tapped, only the stop button is left. */
  bagFull: boolean;
}

/** The line in place of the alarm odds once the bag is full (user, 2026-12-15). */
export const BAG_FULL = "Bag full! Take the loot and go.";

export function runningRaidTexts(raid: RunningRaidView): RunningRaidTexts {
  const loot = lootText(raid.coins, raid.energy, raid.shields);
  const safes = raid.picksLeft === 1 ? "safe" : "safes";
  const word = raid.kind === "revenge" ? "Revenge" : "Raid";
  const title = raid.stake > 1 ? `${word} ×${raid.stake}: ${raid.targetName}` : `${word}: ${raid.targetName}`;
  const stop = !raid.canStop ? null : loot === null ? "Stop with nothing" : `Stop and keep ${loot}`;
  if (raid.bagFull) return { title, note: "Your bag can't hold any more", loot: `Loot: ${loot ?? "nothing yet"}`, risk: BAG_FULL, risky: false, stop, bagFull: true };
  return {
    title,
    note: raid.canStop ? `You can open ${raid.picksLeft} more ${safes}` : `Open up to ${raid.picksLeft} ${safes}`,
    loot: `Loot: ${loot ?? "nothing yet"}`,
    risk: raid.alarmsLeft === 0 ? "No alarm here. Open them all!" : `Alarm: ${raid.alarmsLeft} of ${raid.closedLeft}. It takes all the loot!`,
    risky: raid.alarmsLeft > 0,
    stop,
    bagFull: false,
  };
}

export interface RaidEndTexts {
  headline: string;
  note: string;
}

/**
 * `lost`: the loot before the alarm. `stake`: the bag size (1 if absent), named on an alarm so the loss connects with the choice.
 * `revengeOn`: the raider's name when this was a revenge.
 */
export function raidEndTexts(
  outcome: "stopped" | "finished" | "alarm",
  won: Loot,
  lost: Loot,
  stake = 1,
  revengeOn: string | null = null,
): RaidEndTexts {
  const text = (l: Loot) => lootText(l.coins, l.energy, l.shields ?? 0);
  if (revengeOn !== null) {
    const loot = text(outcome === "alarm" ? lost : won);
    if (outcome === "alarm") return { headline: `Alarm! ${revengeOn} gets away this time.`, note: loot === null ? "You had no loot yet." : `Left behind: ${loot}` };
    return { headline: loot === null ? "Nothing this time" : `Revenge! You got ${loot} back!`, note: "This is what was in all the safes." };
  }
  if (outcome === "alarm") {
    const loot = text(lost);
    if (stake > 1) return { headline: "Alarm! You had to run.", note: loot === null ? `Your ${bagName(stake)} brought nothing back.` : `Left behind: ${loot} (${bagName(stake)})` };
    return { headline: "Alarm! You had to run.", note: loot === null ? "You had no loot yet." : `Left behind: ${loot}` };
  }
  const loot = text(won);
  return { headline: loot === null ? "Nothing this time" : `You got ${loot}!`, note: "This is what was in all the safes." };
}
