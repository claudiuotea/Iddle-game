/**
 * What the screens of defending say (docs/ui/defending.md §7, with the user's decisions of 2026-12-15): "Welcome back" with raid news,
 * the shield chip, the damaged card, the raid log and the revenge sheet. Pure, so it is unit-tested. The damage is fixed with "Fix"
 * (decision D1), and the limits of raids are never shown (decision D9). No betting words.
 */
import { CONTENT } from "../content";
import type { DefenseView, RaidLogView } from "../core/defense";
import type { RaidLevelView, RaidsView } from "../core/raid";
import { formatHours, formatMoney, formatTimeMinutes } from "./format";
import { raidLevelTexts, type RaidLevelTexts } from "./raidTexts";

/** "+50%": the revenge bonus on the loot. */
export function revengeBonusText(bonus = CONTENT.defense.revengeBonus): string {
  return `+${Math.round((bonus - 1) * 100)}%`;
}

/** "half" for 50%, otherwise "70%". */
export function damagedShare(factor = CONTENT.defense.damagedPay): string {
  return factor === 0.5 ? "half" : `${Math.round(factor * 100)}%`;
}

/** The ribbon on a damaged card's stage. */
export function damagedRibbon(factor = CONTENT.defense.damagedPay): string {
  return `DAMAGED · ${Math.round(factor * 100)}%`;
}

/** Added to a damaged line's pay line: "(half)". */
export function damagedPayNote(factor = CONTENT.defense.damagedPay): string {
  return `(${damagedShare(factor)})`;
}

/** Said at a tap on Fix without the coins: the wait at today's income, if there is any. */
export function fixTooExpensive(cost: number, coins: number, incomePerSecond: number): string {
  const missing = cost - coins;
  const wait = missing > 0 && incomePerSecond > 0 ? ` About ${formatTimeMinutes(missing / incomePerSecond)} to go.` : "";
  return `Fix needs ${formatMoney(cost, "up")}.${wait}`;
}

/** The shield chip: owned and empty pips; null before the era of defending (nothing is drawn). */
export function shieldPips(view: Pick<DefenseView, "open" | "shields" | "maxShields">): { owned: number; max: number } | null {
  return view.open ? { owned: view.shields, max: view.maxShields } : null;
}

/** The levels whose safes can hold a shield ("Find more in Bold safes."). */
function shieldSources(): string {
  const names = CONTENT.raids.levels.filter((l) => l.safes.some((s) => s.safe.kind === "shield")).map((l) => l.name);
  return names.length > 0 ? ` Find more in ${names.join(" and ")} safes.` : "";
}

/** Said at a tap on the shield chip. No limits of raids (decision D9). */
export function shieldMessage({ shields, maxShields }: Pick<DefenseView, "shields" | "maxShields">): string {
  if (shields >= maxShields) return `Shields stop raids while you're away: ${shields} of ${maxShields}, full.`;
  return `Shields stop raids while you're away: ${shields} of ${maxShields}.${shieldSources()}`;
}

/** The first arrival in the era of defending (after the era title). */
export function defenseArrivalMessage(shields: number): string {
  const yours = shields === 1 ? "Your shield stops them" : shields > 1 ? `Your ${shields} shields stop them` : "Shields stop them";
  return `New: raiders may visit while you're away. ${yours}, and collected coins are safe.`;
}

/** "just now", "35m ago", "2h ago", "1d 3h ago". */
export function agoText(seconds: number): string {
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h ago`;
}

/** "18h left", "45m left". */
export function leftText(seconds: number): string {
  const minutes = Math.max(1, Math.floor(seconds / 60));
  return minutes < 60 ? `${minutes}m left` : `${Math.floor(minutes / 60)}h left`;
}

export interface RevengeButtonTexts {
  line1: string;
  line2: string;
  canStart: boolean;
  /** Energy against the cheapest raid, 0..1, for the fill of a button that can't start. */
  progress: number;
}

/** A REVENGE button in "Welcome back" or the log: "+50% loot", or why it can't start. Null when revenge on this raid is over. */
export function revengeButtonTexts(entry: RaidLogView, raids: Pick<RaidsView, "raid" | "energy" | "minEnergy">): RevengeButtonTexts | null {
  if (entry.revengeSecondsLeft === null) return null;
  if (raids.raid !== null) return { line1: "REVENGE", line2: "Raid open", canStart: false, progress: 0 };
  const { amount } = raids.energy;
  if (amount < raids.minEnergy) return { line1: "REVENGE", line2: `${amount}/${raids.minEnergy} energy`, canStart: false, progress: Math.min(1, amount / raids.minEnergy) };
  return { line1: "REVENGE", line2: `${revengeBonusText()} loot`, canStart: true, progress: 1 };
}

/** Said at a tap on a REVENGE button that can't start. */
export function revengeRefusal(entry: RaidLogView, raids: Pick<RaidsView, "raid" | "energy" | "minEnergy">): string {
  if (entry.revengeSecondsLeft === null) return revengeTooLate(entry.raiderName);
  if (raids.raid !== null) return "Finish your open raid first.";
  return `Revenge needs ${raids.minEnergy} energy. You have ${raids.energy.amount}.`;
}

export const revengeTooLate = (raiderName: string): string => `Too late: ${raiderName}'s trail went cold.`;

/** Said when the energy for a revenge with this bag is missing. */
export function revengeNeedsEnergy(energy: number, view: Pick<RaidsView, "energy">, secondsToEnergy: number | null): string {
  const ready = secondsToEnergy === null ? "." : `: ready in ${formatTimeMinutes(secondsToEnergy)}.`;
  return `Revenge needs ${energy} energy. You have ${view.energy.amount}${ready}`;
}

export interface TheftCardTexts {
  entryId: number;
  raiderId: string;
  line1: string;
  line2: string;
  line3: string;
}

export interface BlockedRowTexts {
  text: string;
  shieldsLeft: number;
  maxShields: number;
}

export interface RaidNewsTexts {
  /** All thefts not seen yet, as one card (its entry and face: the newest one's). */
  theft: TheftCardTexts | null;
  /** The blocked raids not seen yet, as one row. */
  blocked: BlockedRowTexts | null;
  /** When the deposit amount is what is left after thefts, the words under it ("left after the raid(s)"); otherwise null. */
  leftAfterRaid: string | null;
}

/**
 * The raid news of "Welcome back" (§2, §7.1; one card for the whole absence, user decisions of 2026-12-15): one theft names its raider
 * ("Rocket Rita stole $12.4K"); several say how often and how much ("You were raided 3 times" / "and lost $1.43ab!"), and who it was is
 * on Revenge and in the log. The line damaged; blocked raids as their own row. Null when there is nothing unseen. The same card opens after a
 * return and at load (news not seen before a reload).
 */
export function raidNewsTexts(defense: DefenseView): RaidNewsTexts | null {
  const unseen = defense.log.filter((e) => defense.unseen.includes(e.id));
  if (unseen.length === 0) return null;
  const thefts = defense.thefts;
  const newest = thefts && unseen.find((e) => e.id === thefts.newestId);
  const blocked = unseen.filter((e) => e.outcome === "blocked");
  const damagedNow = defense.damage?.lineName ?? null;
  let card: TheftCardTexts | null = null;
  if (thefts && newest) {
    const line3 = damagedNow === null ? "" : `Your ${damagedNow} earns ${damagedShare()} until fixed.`;
    const empty = thefts.stolen <= 0;
    const money = formatMoney(thefts.stolen, "down");
    const damaged = thefts.damagedLineName;
    let line1: string;
    let line2: string;
    if (thefts.count === 1) {
      const who = newest.raiderName;
      line1 = empty ? `${who} found your deposit empty${damaged === null ? "." : ","}` : `${who} stole ${money}`;
      line2 = damaged !== null ? `${empty ? "but" : "and"} damaged your ${damaged}!` : damagedNow !== null ? `Your ${damagedNow} is still damaged.` : "";
    } else {
      line1 = `You were raided ${thefts.count} times`;
      line2 = empty ? "but your deposit was empty." : `and lost ${money}!`;
    }
    card = { entryId: newest.id, raiderId: newest.raiderId, line1, line2, line3 };
  }
  return {
    theft: card,
    blocked:
      blocked.length === 0
        ? null
        : {
            text: blocked.length === 1 ? `Your shield stopped ${blocked[0]!.raiderName}!` : `Your shields stopped ${blocked.length} raids!`,
            shieldsLeft: defense.shields,
            maxShields: defense.maxShields,
          },
    leftAfterRaid: thefts !== null && thefts.stolen > 0 ? (thefts.count === 1 ? "left after the raid" : "left after the raids") : null,
  };
}

/** In place of the theft card's REVENGE button once revenge on it is over (UI check, finding 2): a muted chip, not tappable. */
export const TOO_LATE_FOR_REVENGE = "Too late for revenge";

/** The theft card shows TOO_LATE_FOR_REVENGE: revenge on it ran out (not taken). */
export const revengeTooLateOn = (entry: Pick<RaidLogView, "revengeSecondsLeft" | "revenged">): boolean => entry.revengeSecondsLeft === null && !entry.revenged;

/**
 * The "You were away" line of "Welcome back"; null when the return was shorter than a real absence (QA M6 §2.3: news opened by a reload
 * said "You were away 0.1 s").
 */
export function awayLine(awaySeconds: number, minAwaySeconds = CONTENT.offline.minAwaySeconds): string | null {
  return awaySeconds < minAwaySeconds ? null : `You were away ${formatTimeMinutes(awaySeconds)}`;
}

/** The line in "Welcome back" when the raid rest ended while away (only with energy for a raid). */
export const RESTED_LINE = "Rested! Time for a raid";

/** "Welcome back" with an empty deposit. */
export const NOTHING_IN_DEPOSIT = "Nothing in the deposit this time.";

export interface FixButtonTexts {
  line1: string;
  price: string;
  canPay: boolean;
  /** Coins against the price, 0..1, for the fill of a button that can't pay. */
  progress: number;
}

/** The Fix button on the card, or in "Welcome back" with the deposit counted (it is collected first). */
export function fixButtonTexts(cost: number, coins: number): FixButtonTexts {
  const canPay = coins >= cost;
  return { line1: "Fix", price: formatMoney(cost, "up"), canPay, progress: canPay ? 1 : cost > 0 ? Math.min(1, coins / cost) : 1 };
}

// ---------- Raid log ----------

export const LOG_TITLE = "Raids on you";
export const LOG_SUBTITLE = "Shields protect you while you're away.";

export function logShieldTexts({ shields, maxShields }: Pick<DefenseView, "shields" | "maxShields">): { title: string; note: string } {
  return { title: shields >= maxShields ? `${shields} of ${maxShields} shields, full` : `${shields} of ${maxShields} shields`, note: "Each one stops a raid." };
}

export function logRevengeNote(): string {
  return `Revenge: ${revengeBonusText()} loot, for ${formatHours(CONTENT.defense.revengeSeconds)} after a raid. It doesn't wait for a rest.`;
}

export const EMPTY_LOG = ["No raids on you yet.", "Shields protect you while you're away."] as const;

/** How many entries the log sheet shows (no scrolling until M10). */
export const LOG_ENTRIES = 4;

export interface LogEntryTexts {
  id: number;
  raiderId: string;
  title: string;
  line2: string;
  line3: string;
  /** A theft (danger stripe) or a block (shield stripe). */
  blocked: boolean;
  /** revenge: the REVENGE button; avenged / late: a chip or nothing. */
  right: { kind: "revenge"; left: string } | { kind: "avenged" } | { kind: "late" };
}

export function logEntryTexts(e: RaidLogView): LogEntryTexts {
  const blocked = e.outcome === "blocked";
  const right: LogEntryTexts["right"] = e.revengeSecondsLeft !== null ? { kind: "revenge", left: leftText(e.revengeSecondsLeft) } : e.revenged ? { kind: "avenged" } : { kind: "late" };
  const line2 = blocked ? "Stopped by your shield" : e.stolen > 0 ? `Stole ${formatMoney(e.stolen, "down")}` : "Found your deposit empty";
  const damage = e.damagedLineName === null ? "" : `Damaged your ${e.damagedLineName}`;
  const line3 = right.kind === "late" ? (damage === "" ? "Too late for revenge" : `${damage} · too late for revenge`) : damage;
  return { id: e.id, raiderId: e.raiderId, title: `${e.raiderName} · ${agoText(e.agoSeconds)}`, line2, line3, blocked, right };
}

/** The log's badge in the bottom bar: revenges that can be taken. */
export function openRevenges(defense: Pick<DefenseView, "log">): number {
  return defense.log.filter((e) => e.revengeSecondsLeft !== null).length;
}

/** The newest raid that can still be avenged (for the link in the rest panel), or null. */
export function newestOpenRevenge(defense: Pick<DefenseView, "log">): RaidLogView | null {
  return defense.log.find((e) => e.revengeSecondsLeft !== null) ?? null;
}

// ---------- Revenge sheet ----------

export function revengeTitle(raiderName: string): string {
  return `Revenge on ${raiderName}`;
}

/** The link in the rest panel while a revenge is open (§5.4). */
export function revengeLink(raiderName: string): string {
  return `Revenge on ${raiderName} doesn't wait  ›`;
}

/** A level of the revenge sheet: as a raid's, with REVENGE on its button and no rest. */
export function revengeLevelTexts(level: RaidLevelView, chosen: number | null, shieldsFull = false): RaidLevelTexts {
  const t = raidLevelTexts(level, chosen, null, shieldsFull);
  return { ...t, go: t.go.replace(/^RAID/, "REVENGE") };
}

/** The end page's rest line after a revenge: it never starts a rest. */
export function revengeRestLine(restSecondsLeft: number | null): string {
  return restSecondsLeft === null ? "No rest after revenge. Raid whenever you like." : `Your rest goes on: next raid in ${formatTimeMinutes(restSecondsLeft)}.`;
}
