import { describe, expect, it, vi } from "vitest";
import { NoopAnalytics, RecordingAnalytics, toAnalytics } from "./analytics";
import { buyLevels, hireMechanic, tapLine, unlockLine, type ActionResult } from "./actions";
import { buyDepositCap, collectDeposit } from "./deposit";
import { changeEra } from "./eraChange";
import type { GameEvent } from "./events";
import { noteWallClock, returnFromAway } from "./offline";
import { tickWithEvents } from "./production";
import { createInitialState, type GameState } from "./state";

vi.mock("../content", () => import("../content/fixture"));

const T = 1_700_000_000_000;
const HOUR = 3_600_000;

describe("toAnalytics", () => {
  it("maps the first session's milestones in order, with their params (AC 18)", () => {
    const sink = new RecordingAnalytics();
    let s: GameState = { ...createInitialState(1), coins: 100 };
    const all: GameEvent[] = [];
    const run = (r: ActionResult) => {
      if (!r.ok) throw new Error(r.reason);
      all.push(...r.events);
      for (const a of toAnalytics(r.events, r.state)) sink.track(a);
      s = r.state;
    };
    const first = returnFromAway(s, T);
    for (const a of toAnalytics(first.events, first.state)) sink.track(a);
    s = first.state;
    expect(sink.events.splice(0)).toEqual([{ name: "session_start", params: { away_s: 0, days_since_install: 0, clock: "first" } }]);

    run(tapLine(s, "bicycle"));
    run(tapLine({ ...s, elapsedSeconds: s.elapsedSeconds + 1 }, "bicycle"));
    run(unlockLine(s, "scooter"));
    s = { ...s, coins: 1000 };
    run(buyLevels(s, "bicycle", 4));
    run(hireMechanic(s, "bicycle"));
    const ticked = tickWithEvents(s, 10);
    expect(toAnalytics(ticked.events, ticked.state)).toEqual([]);
    const away = returnFromAway(ticked.state, T + 3 * HOUR);
    for (const a of toAnalytics(away.events, away.state)) sink.track(a);
    s = away.state;
    run(collectDeposit(s));
    run(buyDepositCap(s));

    expect(sink.events).toEqual([
      { name: "first_tap", params: {} },
      { name: "line_unlocked", params: { line: "scooter" } },
      { name: "mechanic_hired", params: { line: "bicycle" } },
      { name: "first_mechanic", params: { line: "bicycle" } },
      { name: "session_start", params: { away_s: 10_800, days_since_install: 0, clock: "ok" } },
      { name: "offline_return", params: { away_s: 10_800, credited_s: 7200, earned: 48_000, capped: true } },
      { name: "deposit_collected", params: { amount: 48_000, multiplier: 1 } },
      { name: "deposit_cap_upgraded", params: { hours: 3 } },
    ]);
  });

  it("reports clock anomalies, and a short return sends nothing (AC 18)", () => {
    const s = noteWallClock(createInitialState(1), T);
    const forward = returnFromAway(s, T + 365 * 24 * HOUR);
    expect(toAnalytics(forward.events, forward.state).map((e) => e.name)).toEqual(["session_start", "offline_return", "clock_anomaly"]);
    expect(toAnalytics(forward.events, forward.state)[2]).toEqual({ name: "clock_anomaly", params: { kind: "forwardCapped", seconds: 365 * 24 * 3600 } });
    const back = returnFromAway(s, T - HOUR);
    expect(toAnalytics(back.events, back.state)).toEqual([{ name: "clock_anomaly", params: { kind: "backward", seconds: -3600 } }]);
    const short = returnFromAway(s, T + 30_000);
    expect(toAnalytics(short.events, short.state)).toEqual([]);
  });

  it("a second mechanic and a shop item map without first_mechanic", () => {
    const events: GameEvent[] = [
      { type: "mechanicHired", lineId: "scooter", cost: 800, mechanicsOwned: 2 },
      { type: "shopItemBought", itemId: "proWrench", cost: 250 },
      { type: "levelsBought", lineId: "bicycle", count: 1, cost: 5, level: 2 },
      { type: "tapped", lineId: "bicycle", totalTaps: 2 },
    ];
    expect(toAnalytics(events, createInitialState(1))).toEqual([
      { name: "mechanic_hired", params: { line: "scooter" } },
      { name: "shop_item_bought", params: { item: "proWrench" } },
    ]);
  });

  it("sends first_mechanic only in the first era (M4a AC 12)", () => {
    const event: GameEvent = { type: "mechanicHired", lineId: "cart", cost: 10_000, mechanicsOwned: 1 };
    const names = (eraIndex: number) => toAnalytics([event], { ...createInitialState(1), eraIndex }).map((e) => e.name);
    expect(names(0)).toEqual(["mechanic_hired", "first_mechanic"]);
    expect(names(1)).toEqual(["mechanic_hired"]);
    expect(names(2)).toEqual(["mechanic_hired"]);
  });

  it("sends era_changed once per era change (M4a AC 12)", () => {
    const changed = changeEra({ ...createInitialState(1), coins: 250_000, elapsedSeconds: 1110 });
    if (!changed.ok) throw new Error(changed.reason);
    expect(toAnalytics(changed.events, changed.state)).toEqual([
      { name: "era_changed", params: { era: "yard", run: 1, blueprints: 5, game_minutes: 19 } },
    ]);
  });

  it("maps the daily events with the streak and the era (M7 §3.9)", () => {
    const s0 = createInitialState(1);
    const s: GameState = { ...s0, daily: { ...s0.daily, streak: { ...s0.daily.streak, count: 4 } } };
    const gift = { coins: 5, energy: 0, turbo: false, shields: 1 };
    const events: GameEvent[] = [
      { type: "dayStarted", day: 20_000, daysPlayed: 9, streak: 4 },
      { type: "streakBroken", was: 12, winBackPossible: true },
      { type: "streakWonBack", count: 13, via: "missions" },
      { type: "streakMilestone", day: 7, perk: { energyCap: 1 }, gift },
      { type: "dayGiftClaimed", daysPlayed: 9, gift },
      { type: "giftClaimed", number: 2, gift },
      { type: "missionDone", id: "taps", slot: 1, gift },
      { type: "allMissionsDone", prize: 4, reward: { shields: 1 }, gift },
      { type: "reviewAskDue", moment: "allMissions" },
    ];
    const era = s.eraIndex === 0 ? "garage" : "";
    expect(toAnalytics(events, s)).toEqual([
      { name: "day_started", params: { days_played: 9, streak: 4, era } },
      { name: "streak_broken", params: { was: 12, win_back_possible: true, era } },
      { name: "streak_won_back", params: { streak: 13, via: "missions", era } },
      { name: "streak_milestone", params: { day: 7, new_perk: true, era } },
      { name: "day_gift_claimed", params: { days_played: 9, streak: 4, shields: 1, era } },
      { name: "visit_gift", params: { number: 2, streak: 4, era } },
      { name: "mission_done", params: { mission: "taps", slot: 1, streak: 4, era } },
      { name: "all_missions_done", params: { prize: 4, prize_kind: "shields", streak: 4, era } },
      { name: "review_ask_due", params: { moment: "allMissions", era } },
    ]);
  });

  it("sinks: no-op drops, recording keeps", () => {
    const noop = new NoopAnalytics();
    expect(() => noop.track({ name: "x", params: {} })).not.toThrow();
    const rec = new RecordingAnalytics();
    rec.track({ name: "x", params: { a: 1 } });
    expect(rec.events).toEqual([{ name: "x", params: { a: 1 } }]);
  });
});
