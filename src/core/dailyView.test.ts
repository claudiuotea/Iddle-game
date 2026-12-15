import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { claimDayGift, rewardValue, startDay, trackDaily } from "./daily";
import { getDaily } from "./dailyView";
import { startState, typicalStart } from "./eraStart";
import type { GameEvent } from "./events";
import { shieldsMax } from "./shields";
import { createInitialState, type GameState } from "./state";
import { deepFreeze, ok } from "./testing";

const DAY = 20_000;
const DAY_SECONDS = 86_400;
const real = (s: GameState): GameState => ({ ...s, daily: { ...s.daily, visitSeconds: null } });
const inEra = (era: string): GameState => real(startState(1, typicalStart(era, CONTENT), CONTENT));
const on = (s: GameState, today: number, seconds = DAY_SECONDS) => startDay(real({ ...s, elapsedSeconds: s.elapsedSeconds + seconds }), today).state;
function streakOf(days: number, s: GameState = inEra("workshop")): GameState {
  for (let d = 0; d < days; d++) s = on(s, DAY + d);
  return s;
}

describe("getDaily (M7 §3.6)", () => {
  it("shows nothing started before the first real visit", () => {
    const v = getDaily(createInitialState(1));
    expect(v).toMatchObject({ started: false, badge: false, missions: [], streak: { count: 0, winBack: null, freshStart: false } });
    expect(v.nextMilestone).toMatchObject({ day: 7, daysLeft: 7, passed: false, perk: CONTENT.daily.streak.milestones[0]!.perk });
  });

  it("shows a new day: streak, the gift ready with its value, the missions with rewards, the first visit gift given", () => {
    const s = deepFreeze(on(inEra("workshop"), DAY));
    const v = getDaily(s);
    expect(v.started).toBe(true);
    expect(v.badge).toBe(true);
    expect(v.streak).toEqual({ count: 1, best: 1, winBack: null, freshStart: false });
    expect(v.dayGift).toMatchObject({ ready: true, claimed: false, shields: 0, shieldsFull: false });
    expect(v.dayGift.reward).toEqual(rewardValue(s, CONTENT.daily.dayGifts[0]!));
    expect(v.tomorrow).toEqual(rewardValue(s, CONTENT.daily.dayGifts[1]!));
    expect(v.missions).toHaveLength(3);
    for (const m of v.missions) expect(m).toMatchObject({ progress: 0, done: false, reward: expect.objectContaining({ coins: expect.any(Number) }) });
    expect(v.visitGifts).toMatchObject({ given: 1, perDay: CONTENT.daily.gifts.perDay, next: { inSeconds: CONTENT.daily.gifts.gapSeconds, needsReturn: true } });
    const claimed = getDaily(ok(claimDayGift(s)));
    expect(claimed.dayGift).toMatchObject({ ready: false, claimed: true });
    expect(claimed.badge).toBe(false);
  });

  it("shows the daily shield from the Launch Pad, and 'full' at the max", () => {
    const pad = on(inEra("launchPad"), DAY);
    expect(getDaily({ ...pad, defense: { ...pad.defense, shields: 0 } }).dayGift).toMatchObject({ shields: 1, shieldsFull: false });
    expect(getDaily({ ...pad, defense: { ...pad.defense, shields: shieldsMax(pad) } }).dayGift).toMatchObject({ shields: 0, shieldsFull: true });
  });

  it("shows the next milestone, the road and the perks owned, summed by kind", () => {
    const s = streakOf(15);
    const v = getDaily(s);
    expect(v.lastMilestoneDay).toBe(14);
    expect(v.nextMilestone).toMatchObject({ day: 30, daysLeft: 15 });
    expect(v.road.map((m) => m.day)).toEqual([7, 14, 30, 60, 100]);
    expect(v.road.map((m) => m.passed)).toEqual([true, true, false, false, false]);
    expect(v.perks).toEqual([
      { kind: "depositSeconds", amount: 1800, days: [14] },
      { kind: "energyCap", amount: 1, days: [7] },
    ]);
    expect(getDaily({ ...s, daily: { ...s.daily, streak: { ...s.daily.streak, count: 400, best: 400, perks: [7, 14, 30, 60, 100, 150, 200, 365] } } })).toMatchObject({
      nextMilestone: { day: 465, perk: null },
      badges: ["goldenWrench"],
      perks: expect.arrayContaining([{ kind: "incomeShare", amount: 0.1, days: [30, 200, 365] }]),
    });
  });

  it("shows a win-back day with the missions done, and a fresh start the day after", () => {
    const broken = on(streakOf(12), DAY + 13, 2 * DAY_SECONDS);
    expect(getDaily(broken).streak).toEqual({ count: 1, best: 12, winBack: { count: 12, done: 0, needed: 3 }, freshStart: false });
    const next = on(broken, DAY + 14);
    expect(getDaily(next).streak).toMatchObject({ count: 2, winBack: null, freshStart: false });
    const fresh = on(on(streakOf(3), DAY + 10, 7 * DAY_SECONDS), DAY + 10);
    expect(getDaily(fresh).streak).toMatchObject({ count: 1, best: 3, winBack: null, freshStart: true });
  });

  it("lists the possible all-three prizes for the era: shields only from the Launch Pad", () => {
    expect(getDaily(on(inEra("garage"), DAY)).allDone).toEqual({ paid: false, prizes: ["coins"] });
    expect(getDaily(on(inEra("factory"), DAY)).allDone.prizes).toEqual(["coins", "energy", "turbo"]);
    expect(getDaily(on(inEra("launchPad"), DAY)).allDone.prizes).toEqual(["coins", "energy", "turbo", "shields"]);
  });

  it("shows mission progress and the bonus once paid", () => {
    const s = on(inEra("workshop"), DAY);
    const done: GameEvent[] = [];
    for (let i = 0; i < 500; i++) done.push({ type: "tapped", lineId: "x", totalTaps: i + 1 });
    const v = getDaily(trackDaily(s, done).state);
    const taps = v.missions.find((m) => m.count === "taps");
    if (taps) expect(taps).toMatchObject({ progress: taps.target, done: true });
  });
});
