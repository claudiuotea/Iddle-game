/**
 * What the daily screens say (docs/ui/daily.md): the gift popup, the Daily sheet, the stamp cards and toasts. Pure, so it is unit-tested.
 * Words: gift, streak, milestone, perk, visit gift, mission, surprise, win back. Never loss words, no pressure, nothing about paying.
 */
import { CONTENT, type MissionCount, type PerkDef, type PerkTotals } from "../content";
import type { PaidReward } from "../core/daily";
import type { DailyView, MissionView, PrizeKind } from "../core/dailyView";
import { formatMoney, formatTime } from "./format";

export type RewardIcon = "coin" | "energy" | "turbo" | "shield";

export interface RewardItem {
  icon: RewardIcon;
  text: string;
}

/** The parts of a paid (or to be paid) reward, in a fixed order. */
export function rewardItems(r: PaidReward): RewardItem[] {
  const items: RewardItem[] = [];
  if (r.coins > 0) items.push({ icon: "coin", text: formatMoney(r.coins) });
  if (r.energy > 0) items.push({ icon: "energy", text: `+${r.energy} energy` });
  if (r.turbo) items.push({ icon: "turbo", text: "Turbo fill" });
  if (r.shields > 0) items.push({ icon: "shield", text: `+${r.shields} ${r.shields === 1 ? "shield" : "shields"}` });
  return items;
}

/** Today's day gift with the daily shield (or "Shields full" from the era of defending on). */
export function dayGiftItems(gift: DailyView["dayGift"]): RewardItem[] {
  const items = rewardItems(gift.reward);
  if (gift.shields > 0) items.push({ icon: "shield", text: `+${gift.shields} ${gift.shields === 1 ? "shield" : "shields"}` });
  else if (gift.shieldsFull) items.push({ icon: "shield", text: "Shields full" });
  return items;
}

/** A short line for one line of reward items: "$1.2M · +2 energy". */
export function rewardLine(items: RewardItem[]): string {
  return items.map((i) => i.text).join(" · ");
}

const ordinal = (n: number): string => {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
};
const percentOf = (share: number): string => `${Math.round(share * 100)}%`;
const minutesOf = (seconds: number): string => (seconds % 3600 === 0 ? `${seconds / 3600} h` : `${Math.round(seconds / 60)} min`);
const BADGES: Record<string, string> = { goldenWrench: "the golden-wrench badge" };

/** A milestone's perk in a few words: "+3% income", "Deposit holds 30 min more", "A 4th shield slot". */
export function perkText(perk: PerkDef | null): string {
  if (perk === null) return "a big gift";
  const parts: string[] = [];
  if (perk.incomeShare) parts.push(`+${percentOf(perk.incomeShare)} income`);
  if (perk.depositSeconds) parts.push(`Deposit holds ${minutesOf(perk.depositSeconds)} more`);
  if (perk.energyCap) parts.push(`Energy holds ${perk.energyCap} more`);
  if (perk.refillShare) parts.push(`Energy refills ${percentOf(perk.refillShare)} faster`);
  if (perk.shieldSlots) parts.push(`A ${ordinal(CONTENT.shields.max + perk.shieldSlots)} shield slot`);
  if (perk.badge) parts.push(BADGES[perk.badge] ?? "a badge");
  return parts.join(" and ") || "a big gift";
}

/** A perk tile of the Streak tab: the kind's sum, and the milestones it came from. */
export function perkTileTexts(tile: { kind: keyof PerkTotals; amount: number; days: number[] }): { title: string; since: string } {
  const title: Record<keyof PerkTotals, string> = {
    incomeShare: `+${percentOf(tile.amount)} income`,
    depositSeconds: `Deposit +${minutesOf(tile.amount)}`,
    energyCap: `Energy holds +${tile.amount}`,
    refillShare: `Energy refills ${percentOf(tile.amount)} faster`,
    shieldSlots: `+${tile.amount} shield slot${tile.amount === 1 ? "" : "s"}`,
  };
  return { title: title[tile.kind], since: `since Day ${tile.days.join(" and Day ")}` };
}

/** Under the milestone bar: "2 days to Day 14: Deposit holds 30 min more", or "Tomorrow: Day 14! ...". */
export function milestoneLine(next: DailyView["nextMilestone"]): string {
  const perk = perkText(next.perk);
  return next.daysLeft <= 1 ? `Tomorrow: Day ${next.day}! ${perk}` : `${next.daysLeft} days to Day ${next.day}: ${perk}`;
}

/** How far the streak is from the last milestone to the next, 0..1 (the bar). */
export function milestoneProgress(view: Pick<DailyView, "streak" | "lastMilestoneDay" | "nextMilestone">): number {
  const span = view.nextMilestone.day - view.lastMilestoneDay;
  return span <= 0 ? 0 : Math.min(1, Math.max(0, (view.streak.count - view.lastMilestoneDay) / span));
}

export type GiftPopupKind = "normal" | "milestone" | "winBack" | "freshStart";

export interface GiftPopupTexts {
  kind: GiftPopupKind;
  title: string;
  /** The streak chip, or the line under the title. */
  chip: string;
  line: string | null;
  /** The new perk's card (milestone day), or null. */
  perk: string | null;
  /** The line under the tiles: the next milestone, or a kind word. */
  footer: string;
  /** The win-back card's three lines, or null. */
  winBack: [string, string, string] | null;
}

/**
 * The gift popup (daily.md §4.2-4.4). `newPerk`: the perk reached today, if the game saw it come (a milestone day); the popup then shows it
 * as a card.
 */
export function giftPopupTexts(view: DailyView, newPerk: PerkDef | null): GiftPopupTexts {
  const { count, best, winBack, freshStart } = view.streak;
  const base = { line: null, perk: null, winBack: null } as const;
  if (winBack !== null) {
    return {
      ...base,
      kind: "winBack",
      title: "TODAY'S GIFT!",
      chip: `Your ${winBack.count}-day streak is taking a break.`,
      footer: "Your perks stay forever.",
      winBack: ["Win it back today:", `Finish all ${winBack.needed} missions`, "Your perks stay forever."],
    };
  }
  if (freshStart) {
    return { ...base, kind: "freshStart", title: "A FRESH START!", chip: `Best: ${best} days`, line: "Day 1 of a new streak.", footer: "Your perks stay forever." };
  }
  if (newPerk !== null) {
    return {
      ...base,
      kind: "milestone",
      title: `${count}-DAY STREAK!`,
      chip: `${count} days in a row`,
      perk: perkText(newPerk),
      footer: `Next: Day ${view.nextMilestone.day}, ${perkText(view.nextMilestone.perk)}`,
    };
  }
  return { ...base, kind: "normal", title: `DAY ${count} GIFT!`, chip: count <= 1 && best <= 1 ? "Your first day!" : `${count}-day streak`, footer: milestoneLine(view.nextMilestone) };
}

/** The streak line of the Today tab. */
export function streakLine(streak: DailyView["streak"]): string {
  if (streak.winBack !== null) return `Your ${streak.winBack.count}-day streak is taking a break`;
  return streak.count <= 1 && streak.best <= 1 ? "Your first day!" : `${streak.count}-day streak`;
}

export function newDayIn(secondsToMidnight: number): string {
  return `New day in ${formatTime(secondsToMidnight)}`;
}

/** The right part of the visit gifts row (daily.md §6.2). */
export function visitGiftLine(gifts: DailyView["visitGifts"]): { text: string; done: boolean } {
  if (gifts.next === null) return { text: "All visit gifts today!", done: true };
  if (gifts.next.needsReturn) return { text: "Next visit gift: come back later", done: false };
  if (gifts.next.inSeconds > 0) return { text: `Next visit gift in ${formatTime(gifts.next.inSeconds)}`, done: false };
  return { text: "Next visit gift: in a moment", done: false };
}

export function visitGiftStamp(number: number, perDay: number): string {
  return `Visit gift ${number} of ${perDay}`;
}

export function missionProgress(m: Pick<MissionView, "progress" | "target">): string {
  return `${Math.min(m.progress, m.target)}/${m.target}`;
}

/** The stamp card for missions done at once. */
export function missionDoneText(texts: string[]): string {
  return texts.length === 1 ? `Mission done: ${texts[0]}!` : `${texts.length} missions done!`;
}

const PRIZE_WORDS: Record<PrizeKind, string> = { coins: "coins", energy: "energy", turbo: "a Turbo fill", shields: "a shield" };

/** The surprise chip's info (decision O: the possible prizes, no odds). */
export function surpriseInfo(prizes: PrizeKind[], missions: number): string {
  const words = prizes.map((p) => PRIZE_WORDS[p]);
  const list = words.length <= 1 ? (words[0] ?? "coins") : `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`;
  return `Finish all ${missions} missions today for a surprise: ${list}.`;
}

/** What the surprise was: "Surprise: +1 shield!". */
export function surpriseWon(gift: PaidReward): string {
  return `Surprise: ${rewardLine(rewardItems(gift)) || "a gift"}!`;
}

/** The Missions header chip. `prize`: what was won today, if the game saw it. */
export function surpriseChip(paid: boolean, missions: number, prize: PaidReward | null): string {
  if (!paid) return `(?) All ${missions}: a surprise`;
  const won = prize === null ? "" : rewardLine(rewardItems(prize));
  return won === "" ? `All ${missions} done ✓` : `All ${missions} done ✓ · ${won}`;
}

/** The win-back card of the Today tab. */
export function winBackCard(winBack: NonNullable<DailyView["streak"]["winBack"]>): { title: string; task: string; progress: string } {
  return { title: `Win back your ${winBack.count}-day streak`, task: `Finish all ${winBack.needed} missions`, progress: `${winBack.done}/${winBack.needed}` };
}

export function wonBackText(count: number): string {
  return `Streak won back! ${count} days`;
}

export const NEW_DAY_TOAST = "A new day! Your gift is ready.";

/** A milestone reached during play (a win-back that reaches it): the stamp card. */
export function milestoneStamp(day: number, perk: PerkDef | null): string {
  return perk === null ? `${day}-day streak! A big gift` : `${day}-day streak! New perk: ${perkText(perk)}`;
}

/** Where a mission's GO button leads (daily.md §7.4). */
export type MissionGo = "raid" | "cards" | "shop" | "taps" | "deposit" | "turbo" | "capsule";

export function missionGo(count: MissionCount): MissionGo {
  switch (count) {
    case "raids":
    case "bigBag":
    case "safes":
      return "raid";
    case "shopItems":
      return "shop";
    case "taps":
      return "taps";
    case "collects":
      return "deposit";
    case "turboCards":
      return "turbo";
    case "capsules":
      return "capsule";
    case "levels":
    case "bonusLevels":
    case "mechanics":
    case "unlocks":
      return "cards";
  }
}

/** The road's node label. */
export function roadLabel(day: number): string {
  return `Day ${day}`;
}

export function tomorrowToast(items: RewardItem[]): string {
  return `Tomorrow: ${rewardLine(items) || "a gift"}. See you then!`;
}

export const NO_PERKS_YET = (firstDay: number): string => `Your first perk comes on Day ${firstDay}.`;
