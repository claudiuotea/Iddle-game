import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { localDay, milestoneAt, startDay, winBackStreak } from "./daily";
import { collectDeposit } from "./deposit";
import { changeEra } from "./eraChange";
import { eraGoalCost } from "./actions";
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
  it("starts the first day of a new game only after a minute of play: streak 1, gift ready, visit gifts reset (AC 1)", () => {
    const fresh = createInitialState(1);
    expect(startDay(fresh, DAY)).toEqual({ state: fresh, events: [] });
    const played = tick(fresh, CONTENT.defense.visitSeconds);
    expect(played.daily.visitSeconds).toBeNull();
    const { state, events } = startDay(deepFreeze(played), DAY);
    expect(state.daily).toMatchObject({ day: DAY, daysPlayed: 1, giftClaimed: false, visitGifts: 0, lastStreakSeconds: played.elapsedSeconds });
    expect(state.daily.streak).toEqual({ count: 1, best: 1, perks: [], winBack: null });
    expect(events).toEqual([{ type: "dayStarted", day: DAY, daysPlayed: 1, streak: 1 }]);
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
    expect(on(s, DAY - 1).events).toEqual([]);
    expect(on(s, DAY - 1).state.daily).toEqual(s.daily);
    // Further back, the stored day is pulled back to the clock's tomorrow; still no day starts.
    expect(on(s, DAY - 5).events).toEqual([]);
    expect(on(s, DAY - 5).state.daily).toMatchObject({ day: DAY - 4, daysPlayed: 1 });
  });

  it("pulls a stored day far ahead back to tomorrow, so a wrong clock never locks the player out for long (AC 7)", () => {
    const ahead = on(inEra("garage"), DAY + 400).state;
    const pulled = on(ahead, DAY);
    expect(pulled.events).toEqual([]);
    expect(pulled.state.daily.day).toBe(DAY + 1);
    expect(on(pulled.state, DAY + 1).events).toEqual([]);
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
    expect(r.state.energy.amount).toBe(six.energy.amount + m.gift.energy!);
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
