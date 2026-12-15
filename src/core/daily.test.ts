import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { claimDayGift, claimGift, dayGiftOf, giftReady, localDay, milestoneAt, payReward, rewardValue, startDay, trackDaily, winBackStreak } from "./daily";
import type { GameEvent } from "./events";
import { findMission } from "./missions";
import { tapLine } from "./actions";
import { collectDeposit } from "./deposit";
import { changeEra } from "./eraChange";
import { eraGoalCost } from "./actions";
import { normalState } from "./modifiers";
import { playIncomePerSecond } from "./production";
import { shieldsMax } from "./shields";
import { startState, typicalStart } from "./eraStart";
import { returnFromAway } from "./offline";
import { tick } from "./production";
import { createInitialState, type GameState } from "./state";
import { deepFreeze, ok } from "./testing";

const DAY = 20_000;
const DAY_SECONDS = 86_400;
const { streak: RULES } = CONTENT.daily;

/** A state on a real visit (the minute of play or a collect is done). */
const real = (s: GameState): GameState => ({ ...s, daily: { ...s.daily, visitSeconds: null } });
const inEra = (era: string): GameState => real(startState(1, typicalStart(era, CONTENT), CONTENT));

/** Starts `today` after `gameSeconds` of game time (a day by default) on a real visit. */
function on(s: GameState, today: number, gameSeconds = DAY_SECONDS): { state: GameState; events: ReturnType<typeof startDay>["events"] } {
  return startDay(real({ ...s, elapsedSeconds: s.elapsedSeconds + gameSeconds }), today);
}
/** Plays `days` consecutive days from `first`. */
function streakOf(days: number, s: GameState = inEra("workshop"), first = DAY): GameState {
  for (let d = 0; d < days; d++) s = on(s, first + d).state;
  return s;
}

describe("localDay (M7 §3.1)", () => {
  it("counts whole local days since 1970 in the player's time zone", () => {
    expect(localDay(0, 0)).toBe(0);
    expect(localDay(DAY_SECONDS * 1000 - 1, 0)).toBe(0);
    expect(localDay(DAY_SECONDS * 1000, 0)).toBe(1);
    // 23:30 UTC is already the next day at UTC+1, and still the same day at UTC-5.
    const lateUtc = DAY * DAY_SECONDS * 1000 + 23.5 * 3_600_000;
    expect(localDay(lateUtc, 60)).toBe(DAY + 1);
    expect(localDay(lateUtc, -300)).toBe(DAY);
    expect(localDay(DAY * DAY_SECONDS * 1000 + 3_600_000, -120)).toBe(DAY - 1);
  });
});

describe("startDay: the day starts on a real visit (M7 §3.1, decision L)", () => {
  it("starts the first day of a new game only after a minute of play: streak 1, gift ready, the first visit gift given (AC 1)", () => {
    const fresh = createInitialState(1);
    expect(startDay(fresh, DAY)).toEqual({ state: fresh, events: [] });
    const played = tick(fresh, CONTENT.defense.visitSeconds);
    expect(played.daily.visitSeconds).toBeNull();
    const { state, events } = startDay(deepFreeze(played), DAY);
    expect(state.daily).toMatchObject({ day: DAY, daysPlayed: 1, giftClaimed: false, visitGifts: 1, lastGiftSeconds: played.elapsedSeconds, lastStreakSeconds: played.elapsedSeconds });
    expect(state.daily.streak).toEqual({ count: 1, best: 1, perks: [], winBack: null });
    expect(events).toEqual([
      { type: "dayStarted", day: DAY, daysPlayed: 1, streak: 1 },
      { type: "giftClaimed", number: 1, gift: { coins: expect.any(Number), energy: 0, turbo: false, shields: 0 } },
    ]);
  });

  it("counts play towards the real visit, and a collect makes it real at once", () => {
    const s = createInitialState(1);
    const half = tick(s, CONTENT.defense.visitSeconds / 2);
    expect(half.daily.visitSeconds).toBe(CONTENT.defense.visitSeconds / 2);
    expect(startDay(half, DAY).events).toEqual([]);
    const collected = ok(collectDeposit({ ...s, deposit: { ...s.deposit, amount: 10 } }));
    expect(collected.daily.visitSeconds).toBeNull();
    expect(startDay(collected, DAY).state.daily.day).toBe(DAY);
  });

  it("begins a new visit on every return to the deposit; a short look continues the visit", () => {
    const t = 1.7e12;
    const s = { ...inEra("garage"), wallClock: { lastSeenMs: t, firstSeenMs: t } };
    expect(returnFromAway(s, t + 3_600_000).state.daily.visitSeconds).toBe(0);
    expect(returnFromAway(s, t + 30_000).state.daily.visitSeconds).toBeNull();
    // A clock set back is no return.
    expect(returnFromAway(s, t - 3_600_000).state.daily.visitSeconds).toBeNull();
  });

  it("does nothing more on the same day, and nothing on an earlier day (a clock set back)", () => {
    const s = on(inEra("garage"), DAY).state;
    expect(on(s, DAY, 3600).state.daily).toEqual(on(s, DAY, 3600).state.daily);
    expect(on(s, DAY, 3600).events).toEqual([]);
    expect(on(s, DAY, 3600).state.daily.daysPlayed).toBe(1);
    expect(on(s, DAY - 1, 3600).events).toEqual([]);
    expect(on(s, DAY - 1, 3600).state.daily).toEqual(s.daily);
    // Further back, the stored day is pulled back to the clock's tomorrow; still no day starts.
    expect(on(s, DAY - 5, 3600).events).toEqual([]);
    expect(on(s, DAY - 5, 3600).state.daily).toMatchObject({ day: DAY - 4, daysPlayed: 1 });
  });

  it("pulls a stored day far ahead back to tomorrow, so a wrong clock never locks the player out for long (AC 7)", () => {
    const ahead = on(inEra("garage"), DAY + 400).state;
    const pulled = on(ahead, DAY, 3600);
    expect(pulled.events).toEqual([]);
    expect(pulled.state.daily.day).toBe(DAY + 1);
    expect(on(pulled.state, DAY + 1).events.some((e) => e.type === "dayStarted")).toBe(false);
    expect(on(pulled.state, DAY + 2).state.daily).toMatchObject({ day: DAY + 2, daysPlayed: 2 });
  });

  it("refuses a day that isn't a whole number", () => {
    expect(() => startDay(inEra("garage"), 1.5)).toThrow(RangeError);
  });
});

describe("the streak (M7 §3.2, AC 3)", () => {
  it("adds 1 for each consecutive local day; several visits in one day add nothing", () => {
    let s = streakOf(3);
    expect(s.daily.streak).toMatchObject({ count: 3, best: 3 });
    s = on(s, DAY + 2, 600).state;
    s = on(s, DAY + 2, 600).state;
    expect(s.daily.streak.count).toBe(3);
    expect(s.daily.daysPlayed).toBe(3);
  });

  it("breaks after a missed day with a day of game time, and keeps the old count to win back for 1-3 missed days", () => {
    const s = streakOf(5);
    for (let missed = 1; missed <= RULES.winBackMaxMissedDays; missed++) {
      const back = on(s, DAY + 4 + missed + 1, (missed + 1) * DAY_SECONDS);
      expect(back.state.daily.streak, `${missed}`).toEqual({ count: 1, best: 5, perks: [], winBack: { count: 5, day: DAY + 5 + missed } });
      expect(back.events).toContainEqual({ type: "streakBroken", was: 5, winBackPossible: true });
    }
    const late = on(s, DAY + 4 + RULES.winBackMaxMissedDays + 2, 9 * DAY_SECONDS);
    expect(late.state.daily.streak).toMatchObject({ count: 1, best: 5, winBack: null });
    expect(late.events).toContainEqual({ type: "streakBroken", was: 5, winBackPossible: false });
  });

  it("doesn't break on a gap of local days with less than a day of game time (a time-zone jump over the date line)", () => {
    const s = streakOf(4);
    const jumped = on(s, DAY + 5, 3 * 3600);
    expect(jumped.state.daily.streak).toMatchObject({ count: 5, winBack: null });
    expect(jumped.events.some((e) => e.type === "streakBroken")).toBe(false);
  });

  it("gives at most one extra day for time-zone changes back and forth (AC 7)", () => {
    let s = streakOf(1);
    const started: number[] = [];
    // An hour of game time each, with the local day jumping a day ahead and back again.
    for (let i = 0; i < 10; i++) {
      const r = on(s, i % 2 === 0 ? DAY + 1 : DAY, 3600);
      s = r.state;
      if (r.events.some((e) => e.type === "dayStarted")) started.push(i);
    }
    expect(started).toEqual([0]);
    expect(s.daily.daysPlayed).toBe(2);
  });

  it("offers no win-back for a 1-day streak", () => {
    const back = on(streakOf(1), DAY + 2, 2 * DAY_SECONDS);
    expect(back.state.daily.streak).toMatchObject({ count: 1, winBack: null });
    expect(back.events).toContainEqual({ type: "streakBroken", was: 1, winBackPossible: false });
  });

  it("lets an unused win-back go at midnight: the new streak goes on", () => {
    const broken = on(streakOf(5), DAY + 6, 2 * DAY_SECONDS).state;
    const next = on(broken, DAY + 7).state;
    expect(next.daily.streak).toMatchObject({ count: 2, best: 5, winBack: null });
    expect(winBackStreak(next, "ad")).toEqual({ ok: false, reason: "noWinBack" });
  });
});

describe("winBackStreak (M7 §3.2, AC 4)", () => {
  const broken = () => on(streakOf(12), DAY + 13, 2 * DAY_SECONDS).state;
  const withMissions = (s: GameState, progress: number[]): GameState => ({
    ...s,
    daily: { ...s.daily, missions: ["taps", "levels", "bonusLevels"].map((id, i) => ({ id, progress: progress[i]! })) },
  });

  it("the ad way gives the old count + 1 at once, once", () => {
    const r = winBackStreak(deepFreeze(broken()), "ad");
    expect(r.ok && r.state.daily.streak).toEqual({ count: 13, best: 13, perks: [7], winBack: null });
    expect(r.ok && r.events).toEqual([{ type: "streakWonBack", count: 13, via: "ad" }]);
    expect(winBackStreak(ok(r), "ad")).toEqual({ ok: false, reason: "noWinBack" });
    expect(winBackStreak(ok(r), "missions")).toEqual({ ok: false, reason: "noWinBack" });
  });

  it("the missions way needs all of today's missions done", () => {
    const s = broken();
    expect(winBackStreak(s, "missions")).toEqual({ ok: false, reason: "winBackNotEarned" });
    expect(winBackStreak(withMissions(s, [200, 25, 1]), "missions")).toEqual({ ok: false, reason: "winBackNotEarned" });
    const r = winBackStreak(withMissions(s, [200, 25, 2]), "missions");
    expect(r.ok && r.state.daily.streak.count).toBe(13);
    expect(r.ok && r.events[0]).toEqual({ type: "streakWonBack", count: 13, via: "missions" });
  });

  it("fails without a win-back for today, also before the first day", () => {
    expect(winBackStreak(createInitialState(1), "ad")).toEqual({ ok: false, reason: "noWinBack" });
    expect(winBackStreak(streakOf(3), "ad")).toEqual({ ok: false, reason: "noWinBack" });
    const stale = broken();
    const other = { ...stale, daily: { ...stale.daily, streak: { ...stale.daily.streak, winBack: { count: 12, day: DAY - 1 } } } };
    expect(winBackStreak(other, "ad")).toEqual({ ok: false, reason: "noWinBack" });
  });

  it("reaches the milestone of the won-back count", () => {
    const s = on(streakOf(6), DAY + 7, 2 * DAY_SECONDS).state;
    const r = ok(winBackStreak(s, "ad"));
    expect(r.daily.streak).toMatchObject({ count: 7, perks: [7] });
    expect(r.coins).toBeGreaterThan(s.coins);
  });

  it("can't be called by any purchase (never for money)", () => {
    const purchases = readFileSync(new URL("./purchases.ts", import.meta.url), "utf8");
    expect(purchases).not.toMatch(/winBackStreak|daily\.streak/);
  });
});

describe("milestones and perks (M7 §3.3, AC 5)", () => {
  it("knows the milestones of content and the repeating ones after the last", () => {
    const last = RULES.milestones[RULES.milestones.length - 1]!;
    for (const m of RULES.milestones) expect(milestoneAt(m.day)).toBe(m);
    expect(milestoneAt(1)).toBeNull();
    expect(milestoneAt(last.day + 1)).toBeNull();
    expect(milestoneAt(last.day + RULES.repeatEveryDays)).toEqual({ day: last.day + RULES.repeatEveryDays, perk: null, gift: last.gift });
    expect(milestoneAt(last.day + 3 * RULES.repeatEveryDays)?.perk).toBeNull();
  });

  it("gives the gift and the perk on reaching day 7", () => {
    const six = streakOf(6);
    const r = on(six, DAY + 6);
    const m = RULES.milestones[0]!;
    expect(r.state.daily.streak.perks).toEqual([m.day]);
    const event = r.events.find((e) => e.type === "streakMilestone");
    expect(event).toMatchObject({ day: 7, perk: m.perk, gift: { energy: m.gift.energy, turbo: false, shields: 0 } });
    expect(event?.type === "streakMilestone" && event.gift.coins).toBeGreaterThan(0);
    // The milestone's energy, and the visit gift's.
    expect(r.state.energy.amount).toBe(six.energy.amount + m.gift.energy! + CONTENT.daily.gifts.reward.energy!);
    expect(r.state.coins).toBeGreaterThan(six.coins);
  });

  it("gives the gift again after a break, never the perk again; perks stay through the break", () => {
    const first = streakOf(7);
    const broken = on(first, DAY + 9, 3 * DAY_SECONDS).state;
    expect(broken.daily.streak.perks).toEqual([7]);
    const again = streakOf(6, broken, DAY + 10);
    expect(again.daily.streak).toMatchObject({ count: 7, best: 7, perks: [7] });
    const r = on(streakOf(5, broken, DAY + 10), DAY + 15);
    expect(r.events.find((e) => e.type === "streakMilestone")).toMatchObject({ day: 7, perk: null });
  });

  it("keeps the perks through an era change", () => {
    const s = streakOf(14);
    expect(s.daily.streak.perks).toEqual([7, 14]);
    const changed = ok(changeEra({ ...s, coins: eraGoalCost(s) }));
    expect(changed.daily.streak).toEqual(s.daily.streak);
  });

  it("pays a milestone's energy as coins before the era of raids", () => {
    const six = streakOf(6, inEra("garage"));
    const r = on(six, DAY + 6);
    expect(r.state.energy).toEqual(six.energy);
    expect(r.events.find((e) => e.type === "streakMilestone")).toMatchObject({ gift: { energy: 0 } });
  });
});

describe("rewards (M7 §3.6, AC 9)", () => {
  const coinsFor = (s: GameState, incomeSeconds: number, maxGoalShare: number) =>
    Math.min(playIncomePerSecond(normalState(s)) * incomeSeconds, eraGoalCost(s) * maxGoalShare);

  it("pays coins as normal income × seconds, at most a share of the goal, the same with damage or a boost; they count for Blueprints", () => {
    const s = inEra("launchPad");
    const reward = { coins: { incomeSeconds: 300, maxGoalShare: 0.005 } };
    const expected = coinsFor(s, 300, 0.005);
    expect(rewardValue(s, reward).coins).toBe(expected);
    const hurt = { ...s, turbo: { ...s.turbo, boostSeconds: 100 }, defense: { ...s.defense, damagedLineId: Object.keys(s.lines)[0]! } };
    expect(rewardValue(hurt, reward).coins).toBe(expected);
    const paid = payReward(s, reward, "daily");
    expect(paid.state.coins).toBe(s.coins + expected);
    expect(paid.state.stats.coinsEarnedThisRun).toBe(s.stats.coinsEarnedThisRun + expected);
    // A tiny goal share caps it.
    expect(rewardValue(s, { coins: { incomeSeconds: 1e9, maxGoalShare: 0.001 } }).coins).toBe(eraGoalCost(s) * 0.001);
  });

  it("gives energy above the refill's maximum up to the rewards' limit, and the rest as coins", () => {
    const s = { ...inEra("workshop"), energy: { amount: CONTENT.raids.energy.max, refillSeconds: 0 } };
    expect(payReward(s, { energy: 3 }, "daily").state.energy.amount).toBe(CONTENT.raids.energy.max + 3);
    const top = { ...s, energy: { amount: CONTENT.raids.energy.maxWithRewards - 1, refillSeconds: 0 } };
    const r = payReward(top, { energy: 3 }, "daily");
    expect(r.state.energy.amount).toBe(CONTENT.raids.energy.maxWithRewards);
    expect(r.paid).toEqual({ coins: 2 * coinsFor(top, 120, 0.002), energy: 1, turbo: false, shields: 0 });
  });

  it("pays energy, Turbo and shields as their coin fallbacks before their eras", () => {
    const s = inEra("garage");
    const { fallbacks } = CONTENT.daily;
    const r = payReward(s, { energy: 2, turbo: true, shields: 1 }, "bonus");
    const expected = 2 * coinsFor(s, fallbacks.energy.incomeSeconds, fallbacks.energy.maxGoalShare) + coinsFor(s, fallbacks.turbo.incomeSeconds, fallbacks.turbo.maxGoalShare) + coinsFor(s, fallbacks.shields.incomeSeconds, fallbacks.shields.maxGoalShare);
    expect(r.paid).toEqual({ coins: expected, energy: 0, turbo: false, shields: 0 });
    expect(r.state.energy).toEqual(s.energy);
    expect(r.state.turbo).toEqual(s.turbo);
    expect(r.events).toEqual([]);
  });

  it("fills the Turbo meter and draws its cards; while it rests or is full it pays coins", () => {
    const s = inEra("factory");
    const r = payReward(s, { turbo: true }, "daily");
    expect(r.paid.turbo).toBe(true);
    expect(r.state.turbo.charge).toBe(CONTENT.turbo.tapsToFill);
    expect(r.state.turbo.cards.length).toBe(CONTENT.turbo.cardsOffered);
    expect(r.events).toEqual([{ type: "turboFull" }]);
    expect(payReward(r.state, { turbo: true }, "daily").paid).toMatchObject({ turbo: false, coins: expect.any(Number) });
    const resting = { ...s, turbo: { ...s.turbo, restSeconds: 100 } };
    expect(payReward(resting, { turbo: true }, "daily").paid.turbo).toBe(false);
    expect(payReward(resting, { turbo: true }, "daily").paid.coins).toBeGreaterThan(0);
  });

  it("gives shields through addShields with its source, and coins for those that don't fit", () => {
    const s = { ...inEra("launchPad"), defense: { ...inEra("launchPad").defense, shields: CONTENT.shields.max - 1 } };
    const r = payReward(s, { shields: 2 }, "bonus");
    expect(r.state.defense.shields).toBe(CONTENT.shields.max);
    expect(r.events).toEqual([{ type: "shieldsGained", amount: 1, source: "bonus" }]);
    expect(r.paid.shields).toBe(1);
    expect(r.paid.coins).toBe(coinsFor(s, CONTENT.daily.fallbacks.shields.incomeSeconds, CONTENT.daily.fallbacks.shields.maxGoalShare));
  });
});

describe("the day gift (M7 §3.6, AC 2 and 8)", () => {
  it("fails before the first day, pays once a day, and again after midnight in play", () => {
    expect(claimDayGift(inEra("garage"))).toEqual({ ok: false, reason: "noDay" });
    const s = on(inEra("garage"), DAY).state;
    const r = claimDayGift(deepFreeze(s));
    expect(r.ok && r.state.daily.giftClaimed).toBe(true);
    expect(r.ok && r.state.coins).toBeGreaterThan(s.coins);
    expect(r.ok && r.events[0]).toMatchObject({ type: "dayGiftClaimed", daysPlayed: 1 });
    expect(claimDayGift(ok(r))).toEqual({ ok: false, reason: "alreadyClaimed" });
    // Midnight while playing: the visit is still real, the next day starts at once.
    const next = startDay({ ...ok(r), elapsedSeconds: ok(r).elapsedSeconds + 600 }, DAY + 1).state;
    expect(next.daily.giftClaimed).toBe(false);
    expect(claimDayGift(next).ok).toBe(true);
  });

  it("follows days played, whatever the streak", () => {
    const gifts = CONTENT.daily.dayGifts;
    expect(dayGiftOf(1)).toBe(gifts[0]);
    expect(dayGiftOf(gifts.length)).toBe(gifts[gifts.length - 1]);
    expect(dayGiftOf(gifts.length + 2)).toBe(gifts[1]);
    // A break doesn't send the gifts back to the first.
    const broken = on(streakOf(3), DAY + 5, 3 * DAY_SECONDS).state;
    expect(broken.daily).toMatchObject({ daysPlayed: 4, streak: { count: 1 } });
    const r = ok(claimDayGift(broken));
    expect(r.daily.daysPlayed).toBe(4);
  });

  it("adds the daily shield from the Launch Pad on, up to the max (4 with the perk); none before and no coins for it", () => {
    const pad = on(inEra("launchPad"), DAY).state;
    const r = claimDayGift(pad);
    expect(r.ok && r.state.defense.shields).toBe(pad.defense.shields + CONTENT.daily.dailyShields);
    expect(r.ok && r.events).toContainEqual({ type: "shieldsGained", amount: 1, source: "daily" });
    const full = { ...pad, defense: { ...pad.defense, shields: shieldsMax(pad) } };
    const atMax = claimDayGift(full);
    expect(atMax.ok && atMax.state.defense.shields).toBe(CONTENT.shields.max);
    expect(atMax.ok && atMax.events.some((e) => e.type === "shieldsGained")).toBe(false);
    expect(atMax.ok && atMax.state.coins).toBe(ok(claimDayGift(pad)).coins);
    const perked = { ...full, daily: { ...full.daily, streak: { ...full.daily.streak, best: 100, perks: [100] } } };
    expect(ok(claimDayGift(perked)).defense.shields).toBe(CONTENT.shields.max + 1);
    const factory = on(inEra("factory"), DAY).state;
    expect(ok(claimDayGift(factory)).defense.shields).toBe(0);
  });
});

describe("visit gifts: given by themselves on a real visit (M7 §3.6, AC 10, §11)", () => {
  const { perDay, gapSeconds } = CONTENT.daily.gifts;
  /** `seconds` later, after a return (a new visit, already real). */
  const back = (s: GameState, seconds: number): GameState => ({ ...s, elapsedSeconds: s.elapsedSeconds + seconds, daily: { ...s.daily, returnedSinceGift: true } });

  it("gives the first of a day at once, then one per new real visit at least the gap apart, at most perDay a day", () => {
    let s = on(inEra("workshop"), DAY).state;
    expect(s.daily.visitGifts).toBe(1);
    expect(s.daily.returnedSinceGift).toBe(false);
    // Not ready before the gap.
    expect(claimGift(s)).toEqual({ ok: false, reason: "giftNotReady" });
    expect(startDay(back(s, gapSeconds - 1), DAY).events).toEqual([]);
    for (let n = 2; n <= perDay; n++) {
      const r = startDay(back(s, gapSeconds), DAY);
      expect(r.events).toEqual([{ type: "giftClaimed", number: n, gift: expect.objectContaining({ energy: 1 }) }]);
      expect(r.state.daily.returnedSinceGift).toBe(false);
      s = r.state;
    }
    expect(startDay(back(s, 10 * gapSeconds), DAY).events).toEqual([]);
  });

  it("needs a return for the 2nd and 3rd: a long session alone gives no more (§11)", () => {
    const s = on(inEra("workshop"), DAY).state;
    const long = tick(s, gapSeconds * 2);
    expect(giftReady(long)).toBe(false);
    expect(startDay(long, DAY).events).toEqual([]);
    // A return to the deposit opens the next one; it comes once the visit is real.
    const returned = returnFromAway({ ...long, wallClock: { ...long.wallClock, lastSeenMs: 0 } }, 3_600_000).state;
    expect(returned.daily).toMatchObject({ returnedSinceGift: true, visitSeconds: 0 });
    expect(startDay(returned, DAY).events).toEqual([]);
    expect(startDay(tick(returned, CONTENT.defense.visitSeconds), DAY).events.map((e) => e.type)).toEqual(["giftClaimed"]);
  });

  it("comes only on a real visit", () => {
    const s = on(inEra("workshop"), DAY).state;
    const later = { ...back(s, gapSeconds), daily: { ...back(s, gapSeconds).daily, visitSeconds: 0 } };
    expect(giftReady(later)).toBe(false);
    expect(startDay(later, DAY).events).toEqual([]);
    expect(claimGift(later)).toEqual({ ok: false, reason: "giftNotReady" });
    expect(startDay(tick(later, CONTENT.defense.visitSeconds), DAY).events.map((e) => e.type)).toEqual(["giftClaimed"]);
    expect(claimGift(createInitialState(1))).toEqual({ ok: false, reason: "noDay" });
  });

  it("keeps a ready gift over midnight, and counts it on the new day; the first of a day needs no return", () => {
    let s = on(inEra("workshop"), DAY).state;
    s = startDay(back(s, gapSeconds), DAY).state;
    s = startDay(back(s, gapSeconds), DAY).state;
    expect(s.daily.visitGifts).toBe(perDay);
    // Just after midnight, an hour after the last one: the new day's first comes once the gap has passed, in the same session.
    const midnight = startDay({ ...s, elapsedSeconds: s.elapsedSeconds + 3600 }, DAY + 1);
    expect(midnight.state.daily.visitGifts).toBe(0);
    expect(midnight.events.some((e) => e.type === "giftClaimed")).toBe(false);
    const later = startDay({ ...midnight.state, elapsedSeconds: s.elapsedSeconds + gapSeconds }, DAY + 1);
    expect(later.events).toEqual([{ type: "giftClaimed", number: 1, gift: expect.any(Object) }]);
  });
});

describe("trackDaily: missions pay at once (M7 §3.6, AC 11 and 12)", () => {
  const taps = (n: number): GameEvent[] => Array.from({ length: n }, (_, i) => ({ type: "tapped", lineId: "x", totalTaps: i + 1 }));
  const levels = (count: number): GameEvent => ({ type: "levelsBought", lineId: "x", count, cost: 1, level: 1 + count });
  /** A day with the basic missions taps, levels and bonusLevels. */
  const today = (s: GameState = on(inEra("workshop"), DAY).state): GameState => ({
    ...s,
    daily: { ...s.daily, missions: ["taps", "levels", "bonusLevels"].map((id) => ({ id, progress: 0 })), allDonePaid: false },
  });
  const allThree: GameEvent[] = [...taps(200), levels(25), { type: "levelsBought", lineId: "x", count: 50, cost: 1, level: 100 }];

  it("counts events and pays a mission exactly once, when it reaches its target", () => {
    const s = deepFreeze(today());
    const half = trackDaily(s, taps(150));
    expect(half.state.daily.missions[0]).toEqual({ id: "taps", progress: 150 });
    expect(half.events).toHaveLength(150);
    expect(half.state.coins).toBe(s.coins);
    const done = trackDaily(half.state, taps(80));
    expect(done.state.daily.missions[0]).toEqual({ id: "taps", progress: 200 });
    const paid = done.events.filter((e) => e.type === "missionDone");
    expect(paid).toEqual([{ type: "missionDone", id: "taps", slot: 0, gift: { ...rewardValue(half.state, findMission("taps")!.reward) } }]);
    expect(done.state.coins).toBeGreaterThan(s.coins);
    expect(done.state.stats.coinsEarnedThisRun).toBeGreaterThan(s.stats.coinsEarnedThisRun);
    const again = trackDaily(done.state, taps(500));
    expect(again.state).toEqual(done.state);
    expect(again.events.some((e) => e.type === "missionDone")).toBe(false);
  });

  it("counts taps made through tapLine, and does nothing before the first day", () => {
    let s = today();
    const lineId = Object.keys(s.lines)[0]!;
    const tapped = tapLine(s, lineId);
    s = trackDaily(ok(tapped), tapped.ok ? tapped.events : []).state;
    expect(s.daily.missions[0]!.progress).toBe(1);
    const fresh = createInitialState(1);
    expect(trackDaily(fresh, taps(300))).toEqual({ state: fresh, events: taps(300) });
  });

  it("gives the all-three bonus once from the table, seeded, paid at once", () => {
    const s = today();
    const r = trackDaily(deepFreeze(s), allThree);
    const types = r.events.slice(allThree.length).map((e) => e.type);
    expect(types.filter((t) => t === "missionDone")).toHaveLength(3);
    const bonus = r.events.find((e) => e.type === "allMissionsDone");
    expect(bonus).toMatchObject({ type: "allMissionsDone", reward: CONTENT.daily.allDoneTable[bonus?.type === "allMissionsDone" ? bonus.prize : 0]!.reward });
    expect(r.state.daily.allDonePaid).toBe(true);
    expect(r.state.rngState).not.toBe(s.rngState);
    // The same save draws the same prize.
    expect(trackDaily(s, allThree)).toEqual(r);
    // Over many saves, every prize of the table comes up.
    const prizes = new Set<number>();
    for (let seed = 1; seed <= 300; seed++) {
      const e = trackDaily({ ...s, rngState: seed }, allThree).events.find((x) => x.type === "allMissionsDone");
      if (e?.type === "allMissionsDone") prizes.add(e.prize);
    }
    expect(prizes.size).toBe(CONTENT.daily.allDoneTable.length);
    expect(trackDaily(r.state, allThree).events.some((e) => e.type === "allMissionsDone")).toBe(false);
  });

  it("pays a shield prize as coins at the max or before the Launch Pad", () => {
    const shieldsOnly = { ...CONTENT, daily: { ...CONTENT.daily, allDoneTable: [{ weight: 1, reward: { shields: 1 } }] } };
    const pad = on(inEra("launchPad"), DAY).state;
    const room = trackDaily(today({ ...pad, defense: { ...pad.defense, shields: 0 } }), allThree, shieldsOnly);
    expect(room.state.defense.shields).toBe(1);
    expect(room.events).toContainEqual({ type: "shieldsGained", amount: 1, source: "bonus" });
    const full = trackDaily(today({ ...pad, defense: { ...pad.defense, shields: shieldsMax(pad) } }), allThree, shieldsOnly);
    const bonus = full.events.find((e) => e.type === "allMissionsDone");
    expect(bonus).toMatchObject({ gift: { shields: 0, coins: expect.any(Number) } });
    expect(bonus?.type === "allMissionsDone" && bonus.gift.coins).toBeGreaterThan(0);
    const before = trackDaily(today(), allThree, shieldsOnly).events.find((e) => e.type === "allMissionsDone");
    expect(before?.type === "allMissionsDone" && before.gift).toMatchObject({ shields: 0 });
  });

  it("wins a broken streak back when the last mission is done on the win-back day (the free way)", () => {
    const broken = on(streakOf(12), DAY + 13, 2 * DAY_SECONDS).state;
    expect(broken.daily.streak.winBack).toEqual({ count: 12, day: DAY + 13 });
    const r = trackDaily(today(broken), allThree);
    expect(r.events).toContainEqual({ type: "streakWonBack", count: 13, via: "missions" });
    expect(r.state.daily.streak).toMatchObject({ count: 13, winBack: null });
    // Not all done: the new streak stays.
    expect(trackDaily(today(broken), taps(200)).state.daily.streak).toMatchObject({ count: 1, winBack: { count: 12 } });
  });

  it("draws the day's missions at startDay: new ones every day, one-visit only on a win-back day", () => {
    const s = on(inEra("launchPad"), DAY).state;
    expect(s.daily.missions).toHaveLength(CONTENT.daily.missionsPerDay);
    expect(findMission(s.daily.missions[0]!.id)!.era).toBe("launchPad");
    const next = on(trackDaily(s, taps(200)).state, DAY + 1).state;
    expect(next.daily.missions.every((m) => m.progress === 0)).toBe(true);
    expect(next.daily.allDonePaid).toBe(false);
    for (let seed = 1; seed <= 20; seed++) {
      const broken = on({ ...streakOf(5, inEra("launchPad")), rngState: seed }, DAY + 6, 2 * DAY_SECONDS).state;
      expect(broken.daily.streak.winBack).not.toBeNull();
      expect(broken.daily.missions.every((m) => findMission(m.id)!.oneVisit)).toBe(true);
    }
  });
});
