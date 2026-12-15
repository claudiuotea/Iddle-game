/**
 * The day, the streak and its win-back, milestones, day gifts and visit gifts (GDD §11, docs/milestones/M7.md §3). Core never reads a
 * clock: the game passes the local day in (localDay, with the time-zone offset from src/game/clock.ts).
 */
import { CONTENT, type CoinReward, type Content, type Reward, type StreakMilestoneDef } from "../content";
import { eraGoalCost, fail, type ActionResult } from "./actions";
import { addEnergy } from "./energy";
import type { GameEvent } from "./events";
import { normalState } from "./modifiers";
import { fillTurbo } from "./playTime";
import { addEarnings, playIncomePerSecond } from "./production";
import { drawMissions, findMission, missionCount } from "./missions";
import { markReviewAsked, reviewAskDue, type ReviewMoment } from "./review";
import { createRng } from "./rng";
import { addShields, type ShieldSource } from "./shields";
import { eraReached, type DailyMission, type DailyState, type GameState, type StreakState } from "./state";

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

/** The local calendar day of a wall-clock time: whole days since 1970-01-01 in the player's time zone. */
export function localDay(wallMs: number, utcOffsetMinutes: number): number {
  return Math.floor((wallMs + utcOffsetMinutes * MS_PER_MINUTE) / MS_PER_DAY);
}

/** What a reward gave: coins (fallbacks included), energy, whether the Turbo meter was filled, shields. */
export interface PaidReward {
  coins: number;
  energy: number;
  turbo: boolean;
  shields: number;
}

/** Coins as seconds of normal income (no boost, no damage), at most a share of the era goal; `times` of them. */
function coinsOf(state: GameState, reward: CoinReward | undefined, times: number, content: Content): number {
  if (reward === undefined || !(times > 0)) return 0;
  const income = playIncomePerSecond(normalState(state), content);
  return times * Math.min(income * reward.incomeSeconds, eraGoalCost(state, content) * reward.maxGoalShare);
}

/**
 * Pays a reward (M7 §3.6). Coins count for Blueprints (addEarnings). Energy from the era of raids on, above the refill's maximum if needed (up
 * to the most rewards may reach); the Turbo meter filled from its era on, unless it rests or is full; shields through addShields. A part that
 * can't be given is paid as its coin fallback (content.daily.fallbacks).
 */
export function payReward(
  state: GameState,
  reward: Reward,
  source: ShieldSource,
  content: Content = CONTENT,
): { state: GameState; paid: PaidReward; events: GameEvent[] } {
  const { fallbacks } = content.daily;
  let s = state;
  let coins = coinsOf(state, reward.coins, 1, content);
  const events: GameEvent[] = [];

  const energyWanted = Math.max(0, Math.floor(reward.energy ?? 0));
  let energy = 0;
  if (energyWanted > 0 && eraReached(s, content.raids.era, content)) {
    const after = addEnergy(s, energyWanted, content);
    energy = Math.max(0, after.amount - s.energy.amount);
    s = { ...s, energy: after };
  }
  coins += coinsOf(state, fallbacks.energy, energyWanted - energy, content);

  let turbo = false;
  if (reward.turbo === true) {
    const filled = fillTurbo(s, content);
    if (filled.filled) {
      s = filled.state;
      turbo = true;
      events.push(...filled.events);
    } else {
      coins += coinsOf(state, fallbacks.turbo, 1, content);
    }
  }

  const shieldsWanted = Math.max(0, Math.floor(reward.shields ?? 0));
  const shielded = addShields(s, shieldsWanted, source, content);
  s = shielded.state;
  events.push(...shielded.events);
  coins += coinsOf(state, fallbacks.shields, shieldsWanted - shielded.gained, content);

  return { state: addEarnings(s, coins, content), paid: { coins, energy, turbo, shields: shielded.gained }, events };
}

/** What a reward would pay now, without paying it. */
export function rewardValue(state: GameState, reward: Reward, content: Content = CONTENT): PaidReward {
  return payReward(state, reward, "daily", content).paid;
}

/** The milestone a streak day reaches, or null. After the last one in content: one every repeatEveryDays, with its gift and no perk. */
export function milestoneAt(day: number, content: Content = CONTENT): StreakMilestoneDef | null {
  const { milestones, repeatEveryDays } = content.daily.streak;
  const found = milestones.find((m) => m.day === day);
  if (found) return found;
  const last = milestones[milestones.length - 1];
  if (last === undefined || day <= last.day || (day - last.day) % repeatEveryDays !== 0) return null;
  return { day, perk: null, gift: last.gift };
}

/** The streak has reached `count`: the milestone's gift every time, its perk only the first time ever (decision N). */
function reachMilestone(state: GameState, content: Content): { state: GameState; events: GameEvent[] } {
  const { streak } = state.daily;
  const milestone = milestoneAt(streak.count, content);
  if (milestone === null) return { state, events: [] };
  const newPerk = milestone.perk !== null && !streak.perks.includes(milestone.day);
  const perks = newPerk ? [...streak.perks, milestone.day].sort((a, b) => a - b) : streak.perks;
  const withPerk = { ...state, daily: { ...state.daily, streak: { ...streak, perks } } };
  const gift = payReward(withPerk, milestone.gift, "daily", content);
  return {
    state: gift.state,
    events: [{ type: "streakMilestone", day: milestone.day, perk: newPerk ? milestone.perk : null, gift: gift.paid }, ...gift.events],
  };
}

/**
 * The streak on a new local day `today` after `day` (M7 §3.2). The next day adds 1. After a gap the streak breaks only if at least
 * breakMinGameSeconds of game time passed since the last streak day as well (a time-zone jump over the date line doesn't break it); a broken
 * streak of 2 or more days can be won back today if at most winBackMaxMissedDays were missed.
 */
function nextStreak(state: GameState, today: number, content: Content): { streak: StreakState; events: GameEvent[] } {
  const { day, streak, lastStreakSeconds } = state.daily;
  const rules = content.daily.streak;
  const longEnough = lastStreakSeconds === null || state.elapsedSeconds - lastStreakSeconds >= rules.breakMinGameSeconds;
  if (day === null || streak.count === 0) return { streak: { ...streak, count: 1, best: Math.max(1, streak.best), winBack: null }, events: [] };
  if (today === day + 1 || !longEnough) {
    const count = streak.count + 1;
    return { streak: { ...streak, count, best: Math.max(count, streak.best), winBack: null }, events: [] };
  }
  const missed = today - day - 1;
  const winBackPossible = streak.count >= 2 && missed <= rules.winBackMaxMissedDays;
  return {
    streak: { ...streak, count: 1, winBack: winBackPossible ? { count: streak.count, day: today } : null },
    events: [{ type: "streakBroken", was: streak.count, winBackPossible }],
  };
}

/**
 * Starts a new local day (M7 §3.1), but only on a real visit (a collect, or defense.visitSeconds of play since the return; user decision L):
 * the streak moves on, today's day gift can be claimed once, visit gifts start over, and missions are drawn. On a real visit it then gives a
 * ready visit gift (claimGift), also on a day already started: visit gifts come by themselves. Nothing else happens on the same day,
 * or on an earlier one: the stored day is a high-water mark against a clock set back. A stored day more than one ahead of today is pulled
 * back to tomorrow (like the clock debt), so a wrong clock never locks a player out for long. The game calls it at the start, at every return
 * and once per tick.
 */
export function startDay(state: GameState, today: number, content: Content = CONTENT): { state: GameState; events: GameEvent[] } {
  if (!Number.isInteger(today)) throw new RangeError(`today must be a whole day, got ${today}`);
  const { daily } = state;
  if (daily.day !== null && daily.day > today + 1) {
    // The win-back belonged to the day that was pulled back.
    return { state: { ...state, daily: { ...daily, day: today + 1, streak: { ...daily.streak, winBack: null } } }, events: [] };
  }
  if (daily.visitSeconds !== null) return { state, events: [] };
  if (daily.day !== null && today <= daily.day) return visitGift(state, content);

  const next = nextStreak(state, today, content);
  const daysPlayed = daily.daysPlayed + 1;
  // On a win-back day only one-visit missions (§11).
  const drawn = drawMissions(state, next.streak.winBack !== null, content);
  const started: GameState = {
    ...state,
    rngState: drawn.rngState,
    daily: {
      ...daily,
      day: today,
      daysPlayed,
      lastStreakSeconds: state.elapsedSeconds,
      giftClaimed: false,
      missions: drawn.missions,
      allDonePaid: false,
      visitGifts: 0,
      streak: next.streak,
    },
  };
  const milestone = reachMilestone(started, content);
  const gift = visitGift(milestone.state, content);
  return {
    state: gift.state,
    events: [{ type: "dayStarted", day: today, daysPlayed, streak: next.streak.count }, ...next.events, ...milestone.events, ...gift.events],
  };
}

/** Gives a ready visit gift (claimGift), if there is one. */
function visitGift(state: GameState, content: Content): { state: GameState; events: GameEvent[] } {
  const r = claimGift(state, content);
  return r.ok ? r : { state, events: [] };
}

/** The day gift of today: by days played, repeating (never by the streak: a break never makes it smaller). */
export function dayGiftOf(daysPlayed: number, content: Content = CONTENT): Reward {
  const gifts = content.daily.dayGifts;
  return gifts[(((Math.max(1, daysPlayed) - 1) % gifts.length) + gifts.length) % gifts.length]!;
}

/**
 * Takes today's day gift (M7 §3.6): the gift of dayGiftOf, and the daily shields through addShields (from the era of defending on, up to the
 * max; none is paid as coins instead). Once per local day.
 */
export function claimDayGift(state: GameState, content: Content = CONTENT): ActionResult {
  const { daily } = state;
  if (daily.day === null) return fail("noDay");
  if (daily.giftClaimed) return fail("alreadyClaimed");
  const claimed = { ...state, daily: { ...daily, giftClaimed: true } };
  const gift = payReward(claimed, dayGiftOf(daily.daysPlayed, content), "daily", content);
  const shields = addShields(gift.state, content.daily.dailyShields, "daily", content);
  return {
    ok: true,
    state: shields.state,
    events: [{ type: "dayGiftClaimed", daysPlayed: daily.daysPlayed, gift: { ...gift.paid, shields: gift.paid.shields + shields.gained } }, ...gift.events, ...shields.events],
  };
}

/**
 * Whether a visit gift can be given now: on a real visit, fewer than perDay today, and gapSeconds of game time after the last one. The
 * first of a day needs nothing more; the later ones need a return since the last visit gift (they reward coming back, not a long session;
 * M7 §11).
 */
export function giftReady(state: GameState, content: Content = CONTENT): boolean {
  const { daily } = state;
  const { perDay, gapSeconds } = content.daily.gifts;
  if (daily.day === null || daily.visitSeconds !== null || daily.visitGifts >= perDay) return false;
  if (daily.visitGifts > 0 && !daily.returnedSinceGift) return false;
  return daily.lastGiftSeconds === null || state.elapsedSeconds - daily.lastGiftSeconds >= gapSeconds;
}

/**
 * A visit gift (M7 §3.6, user decision: given by itself on a real visit; startDay calls it). The first of a day is ready at once; the next
 * ones need a new real visit after a return (§11). A ready one isn't lost at midnight (the gap is game time).
 */
export function claimGift(state: GameState, content: Content = CONTENT): ActionResult {
  if (state.daily.day === null) return fail("noDay");
  if (!giftReady(state, content)) return fail("giftNotReady");
  const number = state.daily.visitGifts + 1;
  const counted = { ...state, daily: { ...state.daily, visitGifts: number, lastGiftSeconds: state.elapsedSeconds, returnedSinceGift: false } };
  const gift = payReward(counted, content.daily.gifts.reward, "daily", content);
  return { ok: true, state: gift.state, events: [{ type: "giftClaimed", number, gift: gift.paid }, ...gift.events] };
}

/** Today's missions are all done (there are some, and each has reached its target). */
export function missionsAllDone(state: GameState, content: Content = CONTENT): boolean {
  const { missions } = state.daily;
  return missions.length > 0 && missions.every((m) => m.progress >= (findMission(m.id, content)?.target ?? Number.POSITIVE_INFINITY));
}

/** Draws the all-three bonus from daily.allDoneTable by weight, with the state's seeded rng: the table index. */
function drawPrize(state: GameState, content: Content): { prize: number; rngState: number } {
  const table = content.daily.allDoneTable;
  const rng = createRng(state.rngState);
  let roll = rng.next() * table.reduce((sum, t) => sum + t.weight, 0);
  let prize = 0;
  while (prize < table.length - 1 && roll >= table[prize]!.weight) roll -= table[prize++]!.weight;
  return { prize, rngState: rng.getState() };
}

/**
 * Counts game events into today's missions and the review rule (M7 §3.6, §3.8). Called in exactly one place in the game (GameSession) and
 * one in the simulator, with every batch of events (startDay's too). A mission pays at once when it reaches its target (missionDone). The
 * last one draws the all-three bonus (allMissionsDone, seeded), and on a win-back day wins the streak back (winBackStreak "missions"). A
 * theft or an alarm stamps the review's last loss; a good moment may emit reviewAskDue (and counts as an ask). Returns the state and the
 * events given, followed by the ones it made itself (which it doesn't count again).
 */
export function trackDaily(state: GameState, events: readonly GameEvent[], content: Content = CONTENT): { state: GameState; events: GameEvent[] } {
  if (events.length === 0) return { state, events: [] };
  const missions = countMissions(state, events, content);
  const review = trackReview(missions.state, [...events, ...missions.events], content);
  return { state: review.state, events: [...events, ...missions.events, ...review.events] };
}

function countMissions(state: GameState, events: readonly GameEvent[], content: Content): { state: GameState; events: GameEvent[] } {
  const { daily } = state;
  if (daily.day === null || daily.missions.length === 0) return { state, events: [] };
  let s = state;
  const added: GameEvent[] = [];
  const finished: number[] = [];
  const missions = daily.missions.map((m, slot) => {
    const def = findMission(m.id, content);
    if (def === undefined || m.progress >= def.target) return m;
    const counted = events.reduce((sum, e) => sum + missionCount(def, e, content), 0);
    if (counted <= 0) return m;
    const progress = Math.min(def.target, m.progress + counted);
    if (progress >= def.target) finished.push(slot);
    return { ...m, progress };
  });
  if (missions.some((m, i) => m !== daily.missions[i])) s = { ...s, daily: { ...s.daily, missions } };
  for (const slot of finished) {
    const id = missions[slot]!.id;
    const paid = payReward(s, findMission(id, content)!.reward, "daily", content);
    s = paid.state;
    added.push({ type: "missionDone", id, slot, gift: paid.paid }, ...paid.events);
  }
  if (finished.length > 0 && !s.daily.allDonePaid && missionsAllDone(s, content)) {
    const drawn = drawPrize(s, content);
    const reward = content.daily.allDoneTable[drawn.prize]!.reward;
    const paid = payReward({ ...s, rngState: drawn.rngState, daily: { ...s.daily, allDonePaid: true } }, reward, "bonus", content);
    s = paid.state;
    added.push({ type: "allMissionsDone", prize: drawn.prize, reward, gift: paid.paid }, ...paid.events);
    const won = winBackStreak(s, "missions", content);
    if (won.ok) {
      s = won.state;
      added.push(...won.events);
    }
  }
  return { state: s, events: added };
}

/** The review moment an event is, if any. */
function reviewMoment(e: GameEvent): ReviewMoment | null {
  if (e.type === "eraChanged") return "eraChange";
  if (e.type === "raidEnded" && e.coins > 0) return "raidLoot";
  if (e.type === "allMissionsDone") return "allMissions";
  if (e.type === "streakMilestone") return "milestone";
  return null;
}

function trackReview(state: GameState, events: readonly GameEvent[], content: Content): { state: GameState; events: GameEvent[] } {
  let s = state;
  const loss = events.some((e) => (e.type === "raided" && e.outcome === "stolen") || (e.type === "raidEnded" && e.outcome === "alarm"));
  if (loss) s = { ...s, review: { ...s.review, lastLossSeconds: s.elapsedSeconds } };
  const moment = events.map(reviewMoment).find((m) => m !== null);
  if (moment === undefined || !reviewAskDue(s, content)) return { state: s, events: [] };
  return { state: markReviewAsked(s), events: [{ type: "reviewAskDue", moment }] };
}

/**
 * Wins back today's broken streak (M7 §3.2): the old count + 1 (today counts), and any milestone that reaches. Two ways to the same result:
 * "missions" (the free way: today's missions all done) and "ad" (M8's rewarded ad; never for money). Once per break.
 */
export function winBackStreak(state: GameState, via: "missions" | "ad", content: Content = CONTENT): ActionResult {
  const { daily } = state;
  const { winBack } = daily.streak;
  if (winBack === null || winBack.day !== daily.day) return fail("noWinBack");
  if (via === "missions" && !missionsAllDone(state, content)) return fail("winBackNotEarned");
  const count = winBack.count + 1;
  const streak = { ...daily.streak, count, best: Math.max(count, daily.streak.best), winBack: null };
  const milestone = reachMilestone({ ...state, daily: { ...daily, streak } }, content);
  return { ok: true, state: milestone.state, events: [{ type: "streakWonBack", count, via }, ...milestone.events] };
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
const count = (v: number, max = Number.MAX_SAFE_INTEGER): number => clamp(Math.floor(v), 0, max);

/**
 * The daily state of a loaded save, fitted to the rules and the content (M7 §3.5). Counters are whole and within their limits, game-time
 * stamps never ahead of game time. Perks are only milestone days with a perk, at most the best streak, without repeats; the count is at most
 * the best. A win-back only for the stored day. Missions with unknown or repeated ids are dropped, at most missionsPerDay, their progress
 * within [0, target] (an edited progress = target counts as done and pays nothing: the bonus for all of them counts as paid). A state the
 * game can reach comes out unchanged.
 */
export function normalizeDaily(state: GameState, content: Content = CONTENT): DailyState {
  const daily = state.daily;
  const { streak: rules, missionsPerDay, missions: pool, gifts } = content.daily;
  const stamp = (t: number | null) => (t === null ? null : Math.min(state.elapsedSeconds, t));
  const day = daily.day === null ? null : count(daily.day);

  const best = count(daily.streak.best);
  const perkDays = new Set(rules.milestones.filter((m) => m.perk !== null && m.day <= best).map((m) => m.day));
  const perks = [...new Set(daily.streak.perks)].filter((d) => perkDays.has(d)).sort((a, b) => a - b);
  const { winBack } = daily.streak;
  const winBackCount = winBack === null ? 0 : Math.min(count(winBack.count), best);

  const ids = new Set<string>();
  const missions: DailyMission[] = [];
  for (const m of daily.missions) {
    const def = pool.find((d) => d.id === m.id);
    if (day === null || def === undefined || ids.has(m.id) || missions.length >= missionsPerDay) continue;
    ids.add(m.id);
    missions.push({ id: m.id, progress: count(m.progress, def.target) });
  }
  const allDone = missions.length > 0 && missions.every((m) => m.progress >= pool.find((d) => d.id === m.id)!.target);

  return {
    day,
    daysPlayed: count(daily.daysPlayed),
    lastStreakSeconds: stamp(daily.lastStreakSeconds),
    giftClaimed: day !== null && daily.giftClaimed,
    missions,
    allDonePaid: allDone || (missions.length > 0 && daily.allDonePaid),
    visitGifts: count(daily.visitGifts, gifts.perDay),
    lastGiftSeconds: stamp(daily.lastGiftSeconds),
    visitSeconds: daily.visitSeconds === null || !(daily.visitSeconds < content.defense.visitSeconds) ? null : Math.max(0, daily.visitSeconds),
    returnedSinceGift: daily.returnedSinceGift,
    streak: {
      count: Math.min(count(daily.streak.count), best),
      best,
      perks,
      winBack: winBack === null || day === null || winBack.day !== day || winBackCount < 1 ? null : { count: winBackCount, day },
    },
  };
}
