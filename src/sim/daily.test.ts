import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import type { GameEvent } from "../core/events";
import { createInitialState } from "../core/state";
import { SIM_UTC_OFFSET_MINUTES, WALL_START_MS, missionShares, newDailyStats, noteDaily, simToday, summarizeDaily } from "./daily";

const gift = (coins: number, shields = 0) => ({ coins, energy: 0, turbo: false, shields });

describe("the simulator's local day (M7 §3.11)", () => {
  it("starts a new game at 9:00 local time, with a fixed time zone", () => {
    const local = WALL_START_MS + SIM_UTC_OFFSET_MINUTES * 60_000;
    expect(new Date(local).getUTCHours()).toBe(9);
    expect(new Date(local).getUTCMinutes()).toBe(0);
    expect(simToday(14.9 * 3600)).toBe(simToday(0));
    expect(simToday(15 * 3600)).toBe(simToday(0) + 1);
  });
});

describe("noteDaily and the summaries", () => {
  it("counts the daily rewards' coins, missions, streak events and daily shields", () => {
    const stats = newDailyStats();
    const s0 = createInitialState(1);
    const state = { ...s0, elapsedSeconds: 86_400 * 6, daily: { ...s0.daily, daysPlayed: 7, missions: [{ id: "taps", progress: 0 }], streak: { ...s0.daily.streak, best: 7 } } };
    const events: GameEvent[] = [
      { type: "dayStarted", day: 1, daysPlayed: 7, streak: 7 },
      { type: "dayGiftClaimed", daysPlayed: 7, gift: gift(10) },
      { type: "giftClaimed", number: 1, gift: gift(5) },
      { type: "missionDone", id: "taps", slot: 0, gift: gift(20) },
      { type: "allMissionsDone", prize: 0, reward: { coins: { incomeSeconds: 1, maxGoalShare: 1 } }, gift: gift(30) },
      { type: "streakMilestone", day: 7, perk: null, gift: gift(40) },
      { type: "streakBroken", was: 5, winBackPossible: true },
      { type: "streakWonBack", count: 6, via: "missions" },
      { type: "shieldsGained", amount: 1, source: "daily" },
      { type: "shieldsGained", amount: 1, source: "safe" },
    ];
    expect(noteDaily(stats, events, state, CONTENT)).toBe(105);
    expect(stats).toMatchObject({
      days: 7,
      gameDays: 6,
      earned: 105,
      missions: { taps: { drawn: 1, done: 1 } },
      allDone: 1,
      bestStreak: 7,
      milestones: { "7": 6 },
      breaks: 1,
      winBacks: { offered: 1, won: 1 },
      // The Garage: no daily shield is counted as wasted before the era of defending.
      shields: { gained: 1, wasted: 0 },
    });
    const summary = summarizeDaily("x", "X", [{ daily: stats, total: { earned: 1050 } }]);
    expect(summary).toMatchObject({ players: 1, missionsPerDay: 1 / 7, allDoneDays: 1 / 7, winBacksWon: 1, milestones: [{ day: 7, share: 1 }] });
    expect(summary.incomeShare.median).toBeCloseTo(0.1);
    expect(missionShares([{ daily: stats }])).toEqual([{ id: "taps", drawn: 1, finished: 1 }]);
  });
});
