import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { trackDaily } from "./daily";
import type { GameEvent } from "./events";
import { markReviewAsked, reviewAskDue } from "./review";
import { createInitialState, type GameState } from "./state";
import { deepFreeze } from "./testing";

const R = CONTENT.review;
const DAY = 20_000;

/** A player on day DAY who has played `daysPlayed` days, at game time 10 days. */
function player(daysPlayed = R.minDaysPlayed, review: Partial<GameState["review"]> = {}): GameState {
  const s = createInitialState(1);
  return { ...s, elapsedSeconds: 864_000, daily: { ...s.daily, day: DAY, daysPlayed }, review: { ...s.review, ...review } };
}
const lootRaid: GameEvent = { type: "raidEnded", levelId: "safe", outcome: "stopped", stake: 1, kind: "normal", coins: 100, units: 1, energy: 0, seed: 1, opened: [0] };
const alarm: GameEvent = { ...lootRaid, outcome: "alarm", coins: 0 };
const theft: GameEvent = { type: "raided", entryId: 1, raiderId: "rex", outcome: "stolen", stolen: 10, damagedLineId: null, shieldsLeft: 0 };

describe("reviewAskDue (M7 §3.8, AC 14)", () => {
  it("is due after enough days played, with no recent loss, few asks and none lately", () => {
    expect(reviewAskDue(player())).toBe(true);
  });

  it("needs minDaysPlayed days played and a day", () => {
    expect(reviewAskDue(player(R.minDaysPlayed - 1))).toBe(false);
    expect(reviewAskDue({ ...player(), daily: { ...player().daily, day: null } })).toBe(false);
  });

  it("waits lossQuietSeconds of game time after a theft or an alarm", () => {
    const s = player();
    expect(reviewAskDue(player(undefined, { lastLossSeconds: s.elapsedSeconds - R.lossQuietSeconds + 1 }))).toBe(false);
    expect(reviewAskDue(player(undefined, { lastLossSeconds: s.elapsedSeconds - R.lossQuietSeconds }))).toBe(true);
  });

  it("asks at most maxAsks times", () => {
    expect(reviewAskDue(player(undefined, { asks: R.maxAsks - 1 }))).toBe(true);
    expect(reviewAskDue(player(undefined, { asks: R.maxAsks }))).toBe(false);
  });

  it("waits minDaysBetween local days after the last ask", () => {
    expect(reviewAskDue(player(undefined, { asks: 1, lastAskDay: DAY - R.minDaysBetween + 1 }))).toBe(false);
    expect(reviewAskDue(player(undefined, { asks: 1, lastAskDay: DAY - R.minDaysBetween }))).toBe(true);
  });

  it("markReviewAsked counts the ask on today", () => {
    expect(markReviewAsked(deepFreeze(player())).review).toEqual({ asks: 1, lastAskDay: DAY, lastLossSeconds: null });
  });
});

describe("trackDaily and the review (M7 §3.6, §3.8)", () => {
  it("emits reviewAskDue at a good moment, once, and counts it as an ask", () => {
    const r = trackDaily(player(), [lootRaid]);
    expect(r.events).toEqual([lootRaid, { type: "reviewAskDue", moment: "raidLoot" }]);
    expect(r.state.review).toMatchObject({ asks: 1, lastAskDay: DAY });
    expect(trackDaily(r.state, [lootRaid]).events).toEqual([lootRaid]);
  });

  it("knows the moments: an era change, a raid with loot, all missions, a milestone; nothing else", () => {
    const era = { type: "eraChanged" } as GameEvent;
    const milestone: GameEvent = { type: "streakMilestone", day: 7, perk: null, gift: { coins: 1, energy: 0, turbo: false, shields: 0 } };
    expect(trackDaily(player(), [era]).events[1]).toEqual({ type: "reviewAskDue", moment: "eraChange" });
    expect(trackDaily(player(), [milestone]).events[1]).toEqual({ type: "reviewAskDue", moment: "milestone" });
    expect(trackDaily(player(), [{ type: "tapped", lineId: "x", totalTaps: 1 }]).events).toHaveLength(1);
    expect(trackDaily(player(), [{ ...lootRaid, coins: 0 }]).events).toHaveLength(1);
  });

  it("stamps a theft or an alarm as the last loss, and then asks nothing", () => {
    for (const loss of [theft, alarm]) {
      const r = trackDaily(player(), [loss, lootRaid]);
      expect(r.state.review.lastLossSeconds).toBe(player().elapsedSeconds);
      expect(r.events.some((e) => e.type === "reviewAskDue")).toBe(false);
    }
    const blocked: GameEvent = { ...theft, outcome: "blocked", stolen: 0 };
    expect(trackDaily(player(), [blocked]).state.review.lastLossSeconds).toBeNull();
  });
});
