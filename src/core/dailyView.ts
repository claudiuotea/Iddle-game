/**
 * Everything the daily screens show (docs/milestones/M7.md §3.6, docs/ui/daily.md §9), already resolved for the era: the streak and its
 * milestones, today's gift, visit gifts, missions, the all-three bonus's possible prizes and the perks owned. Rewards are what they would
 * pay now (rewardValue), fallbacks included. The time to local midnight is the game's (it needs the wall clock).
 */
import { CONTENT, type Content, type MissionCount, type PerkDef, type PerkTotals } from "../content";
import { dayGiftOf, milestoneAt, rewardValue, type PaidReward } from "./daily";
import { findMission } from "./missions";
import { perks } from "./perks";
import { shieldsRoom } from "./shields";
import { eraReached, type GameState } from "./state";

export interface MilestoneView {
  day: number;
  /** The perk it gives the first time ever; null: a gift only (repeating milestones, or a perk already owned). */
  perk: PerkDef | null;
  passed: boolean;
}

export interface MissionView {
  id: string;
  text: string;
  count: MissionCount;
  progress: number;
  target: number;
  done: boolean;
  /** What it pays when done (paid at once). */
  reward: PaidReward;
}

export type PrizeKind = "coins" | "energy" | "turbo" | "shields";

export interface DailyView {
  /** A day has started (on the first real visit of the game). */
  started: boolean;
  daysPlayed: number;
  streak: {
    count: number;
    best: number;
    /** A broken streak that can be won back today: the old count, and the missions done of those needed. */
    winBack: { count: number; done: number; needed: number } | null;
    /** Today is day 1 of a new streak after an earlier one (no win-back open). */
    freshStart: boolean;
  };
  /** The milestone before the streak's count (0 before the first), and the next one with the days to it. */
  lastMilestoneDay: number;
  nextMilestone: MilestoneView & { daysLeft: number };
  /** The road: up to `ROAD` milestones around the count (the last passed ones, then the next). */
  road: MilestoneView[];
  /** Today's day gift: claimed or not, what it pays, and the daily shield (0 before the era of defending). */
  dayGift: { ready: boolean; claimed: boolean; reward: PaidReward; shields: number; shieldsFull: boolean };
  /** Tomorrow's day gift, at today's values. */
  tomorrow: PaidReward;
  /**
   * Visit gifts today: given of perDay; the seconds of game time until the next could come (0: on the next real visit), and whether it
   * needs a return first (M7 §11). `next` null when all of today's are given.
   */
  visitGifts: { given: number; perDay: number; next: { inSeconds: number; needsReturn: boolean } | null; reward: PaidReward };
  missions: MissionView[];
  /** The all-three bonus: paid today or not, and what it can be (listed before, decision O; odds aren't shown). */
  allDone: { paid: boolean; prizes: PrizeKind[] };
  /** Perks owned, summed by kind (never more than 5 tiles), with the milestone days that gave them; the badges owned. */
  perks: { kind: keyof PerkTotals; amount: number; days: number[] }[];
  badges: string[];
  /** The DAILY button's "!": today's gift isn't claimed yet. */
  badge: boolean;
}

/** Milestones shown on the road. */
const ROAD = 5;
const PERK_KINDS = ["incomeShare", "depositSeconds", "energyCap", "refillShare", "shieldSlots"] as const satisfies readonly (keyof PerkTotals)[];

/** The milestones in order from the first: content's, then the repeating ones (enough to pass `upTo`). */
function milestoneDays(upTo: number, content: Content): number[] {
  const { milestones, repeatEveryDays } = content.daily.streak;
  const days = milestones.map((m) => m.day);
  let last = days[days.length - 1] ?? 0;
  while (last <= upTo + ROAD * repeatEveryDays) days.push((last += repeatEveryDays));
  return days;
}

function milestoneView(day: number, state: GameState, count: number, content: Content): MilestoneView {
  const perk = milestoneAt(day, content)?.perk ?? null;
  return { day, perk: perk !== null && !state.daily.streak.perks.includes(day) ? perk : null, passed: day <= count };
}

export function getDaily(state: GameState, content: Content = CONTENT): DailyView {
  const { daily } = state;
  const { streak } = daily;
  const rules = content.daily;
  const missions: MissionView[] = daily.missions.flatMap((m) => {
    const def = findMission(m.id, content);
    if (def === undefined) return [];
    return [{ id: m.id, text: def.text, count: def.count, progress: m.progress, target: def.target, done: m.progress >= def.target, reward: rewardValue(state, def.reward, content) }];
  });

  const days = milestoneDays(streak.count, content);
  const nextIndex = days.findIndex((d) => d > streak.count);
  const next = days[nextIndex]!;
  const from = Math.max(0, Math.min(nextIndex - 2, days.length - ROAD));
  const winBack = streak.winBack !== null && streak.winBack.day === daily.day ? streak.winBack : null;

  const room = shieldsRoom(state, content);
  const defending = eraReached(state, content.defense.era, content);
  const { perDay, gapSeconds } = rules.gifts;
  const sinceGift = daily.lastGiftSeconds === null ? Number.POSITIVE_INFINITY : state.elapsedSeconds - daily.lastGiftSeconds;

  const owned = perks(state, content);
  const ownedDefs = streak.perks.map((day) => ({ day, perk: milestoneAt(day, content)?.perk ?? null }));

  const prizes = new Set<PrizeKind>();
  for (const { reward } of rules.allDoneTable) {
    const value = rewardValue(state, reward, content);
    if (value.energy > 0) prizes.add("energy");
    if (value.turbo) prizes.add("turbo");
    if (value.shields > 0 || (reward.shields !== undefined && defending)) prizes.add("shields");
    if (value.coins > 0) prizes.add("coins");
  }

  return {
    started: daily.day !== null,
    daysPlayed: daily.daysPlayed,
    streak: {
      count: streak.count,
      best: streak.best,
      winBack: winBack && { count: winBack.count, done: missions.filter((m) => m.done).length, needed: missions.length },
      freshStart: daily.day !== null && streak.count === 1 && streak.best > 1 && winBack === null,
    },
    lastMilestoneDay: [...days].reverse().find((d) => d <= streak.count) ?? 0,
    nextMilestone: { ...milestoneView(next, state, streak.count, content), daysLeft: next - streak.count },
    road: days.slice(from, from + ROAD).map((d) => milestoneView(d, state, streak.count, content)),
    dayGift: {
      ready: daily.day !== null && !daily.giftClaimed,
      claimed: daily.giftClaimed,
      reward: rewardValue(state, dayGiftOf(daily.daysPlayed, content), content),
      shields: Math.min(rules.dailyShields, room),
      shieldsFull: defending && room === 0,
    },
    tomorrow: rewardValue(state, dayGiftOf(daily.daysPlayed + 1, content), content),
    visitGifts: {
      given: daily.visitGifts,
      perDay,
      next: daily.visitGifts >= perDay ? null : { inSeconds: Math.max(0, gapSeconds - sinceGift), needsReturn: daily.visitGifts > 0 && !daily.returnedSinceGift },
      reward: rewardValue(state, rules.gifts.reward, content),
    },
    missions,
    allDone: { paid: daily.allDonePaid, prizes: (["coins", "energy", "turbo", "shields"] as const).filter((k) => prizes.has(k)) },
    perks: PERK_KINDS.filter((kind) => owned[kind] > 0).map((kind) => ({
      kind,
      amount: owned[kind],
      days: ownedDefs.filter((d) => (d.perk?.[kind] ?? 0) > 0).map((d) => d.day),
    })),
    badges: ownedDefs.flatMap((d) => (d.perk?.badge ? [d.perk.badge] : [])),
    badge: daily.day !== null && !daily.giftClaimed,
  };
}
