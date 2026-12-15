import { describe, expect, it, vi } from "vitest";
import { CONTENT as FIXTURE } from "../content/fixture";
import { tapLine } from "../core/actions";
import { acceptRushOrder } from "../core/help";
import { tickWithEvents } from "../core/production";
import { claimDayGift } from "../core/daily";
import { applyDaily } from "./daily";
import { applyPurchase } from "../core/purchases";
import { collectCapsule, sendCapsule } from "../core/capsule";
import { typicalStart } from "../core/eraStart";
import { repairLine } from "../core/defense";
import { openSafe, startRaid, startRevenge, stopRaid, type RunningRaidView } from "../core/raid";
import { createInitialState, type GameState } from "../core/state";
import { pickTurboCard } from "../core/turbo";
import { patchContent } from "./patch";
import { EXTRA_PRESETS, PRESETS, findPreset, playerSeed, type PlayerTraits } from "./players";
import { simulatePlayer, withAllPerks, type RecordedAction, type SimOptions } from "./simulate";
import { stopsRaid } from "./strategy";
import { slowed, slowedEras, withFirstEra } from "./testing";

/** The live content must never be used by the simulator: any access throws (M3 AC 11). */
vi.mock("../content", () => ({
  CONTENT: new Proxy({}, {
    get: (_target, key) => {
      throw new Error(`the simulator read the default content (${String(key)})`);
    },
  }),
}));

const SLOW = slowed(FIXTURE);
const MODES = ["fast", "exact"] as const;

function play(preset: string | PlayerTraits, player: number, changes: Partial<SimOptions> = {}, record?: RecordedAction[]) {
  const traits = typeof preset === "string" ? findPreset(preset) : preset;
  const seed = playerSeed(1, traits.id, player);
  return withFirstEra(simulatePlayer(traits, { content: SLOW, seed, mode: "fast", until: { kind: "era", era: "garage" }, ...changes }, record));
}

function replay(s: GameState, action: RecordedAction) {
  switch (action.kind) {
    case "tap":
      return tapLine(s, action.lineId, SLOW);
    case "buy":
      return applyPurchase(s, action.option, SLOW);
    case "order":
      return acceptRushOrder(s, SLOW);
    case "card":
      return pickTurboCard(s, action.card, SLOW);
    case "capsule":
      return action.step === "collect" ? collectCapsule(s, SLOW) : sendCapsule(s, action.step.send, SLOW);
    case "raid":
      if (action.step === "stop") return stopRaid(s, SLOW);
      if ("revenge" in action.step) return startRevenge(s, { entryId: action.step.revenge, levelId: action.step.start, stake: action.step.stake }, SLOW);
      return "start" in action.step ? startRaid(s, action.step.start, action.step.stake, SLOW) : openSafe(s, action.step.open, SLOW);
    case "repair":
      return repairLine(s, SLOW);
    case "daily":
      return claimDayGift(s, SLOW);
  }
}

describe("simulatePlayer", () => {
  it("plays every preset to the goal with the injected content only, in both modes (M3 AC 11, 14)", () => {
    for (const { id } of PRESETS) {
      for (const mode of MODES) {
        const r = play(id, 0, { mode });
        expect(r).toMatchObject({ preset: id, finished: true });
        expect(r.goalActive).toBeLessThanOrEqual(r.goalElapsed!);
        expect(r.coins).toBeGreaterThanOrEqual(1_500_000);
      }
    }
  });

  // Since M7 the daily rewards (capped by a share of the goal) are large in this 20-minute era: a cheaper goal also shrinks them, so the
  // test raises the goal instead.
  it("uses the numbers of the content: a dearer goal comes later (M3 AC 11)", () => {
    const dear = patchContent(SLOW, "eras.garage.goal.cost", 7_500_000);
    expect(play("active", 0, { content: dear }).goalActive!).toBeGreaterThan(play("active", 0).goalActive!);
  });

  it("gives the same result for the same seed, and different players for different seeds", () => {
    expect(play("casual", 3)).toEqual(play("casual", 3));
    expect(play("casual", 4).goalElapsed).not.toBe(play("casual", 3).goalElapsed);
  });

  it("money adds up: final coins + spent = earned, at the goal and at the end (M3 AC 12)", () => {
    for (const { id } of PRESETS) {
      for (const mode of MODES) {
        for (const until of [{ kind: "era", era: "garage" } as const, { kind: "days", days: 2 } as const]) {
          if (mode === "exact" && until.kind === "days" && id === "optimizer") continue; // slow, adds nothing
          const r = play(id, 1, { mode, until });
          const left = r.total.leftBehind;
          expect(Math.abs(r.coins + r.spent - r.earned)).toBeLessThanOrEqual(1e-6 * r.earned);
          expect(Math.abs(r.total.coins + r.total.spent + left - r.total.earned)).toBeLessThanOrEqual(1e-6 * r.total.earned);
        }
      }
    }
  });

  it("a player who never taps for speed still gets the first mechanic (M3 AC 13)", () => {
    for (const mode of MODES) {
      for (let player = 0; player < 10; player++) {
        const r = play("idle", player, { mode });
        expect(r.timeline.some((e) => e.what.startsWith("mechanic "))).toBe(true);
        expect(r.tapEarned).toBe(0);
      }
    }
  });

  it("never has more than 10 accepted taps in any second (M3 AC 13)", () => {
    for (let player = 0; player < 5; player++) {
      const record: RecordedAction[] = [];
      play("optimizer", player, { mode: "exact" }, record);
      const taps = record.filter((a) => a.kind === "tap").map((a) => a.atSeconds);
      expect(taps.length).toBeGreaterThan(1000);
      for (let i = 10; i < taps.length; i++) expect(taps[i]! - taps[i - 10]!).toBeGreaterThanOrEqual(1 - 1e-9);
    }
  });

  it("never averages more than 10 taps per second in fast mode (M3 AC 13)", () => {
    const frantic: PlayerTraits = { ...findPreset("optimizer"), id: "frantic", tapsPerSecond: 50 };
    for (const mode of MODES) {
      const r = play(frantic, 0, { mode });
      expect(r.total.taps).toBeLessThanOrEqual(10 * (r.total.activeSeconds + 1));
      expect(r.total.taps).toBeGreaterThan(8 * r.total.activeSeconds);
    }
  });

  it("exact mode is the game: replaying its recorded actions in small steps gives the same state (§8.3)", () => {
    const record: RecordedAction[] = [];
    const r = play("active", 0, { mode: "exact" }, record);
    let s = createInitialState(r.seed, SLOW);
    // The daily rules run after every step, as in the game (GameSession) and the simulator.
    const daily = (step: { state: GameState; events: Parameters<typeof applyDaily>[1] }) => applyDaily(step.state, step.events, SLOW).state;
    const advanceTo = (time: number) => {
      const gap = time - s.elapsedSeconds;
      const steps = Math.ceil(gap / 0.05);
      for (let i = 0; i < steps; i++) s = daily(tickWithEvents(s, gap / steps, SLOW));
    };
    for (const action of record) {
      advanceTo(action.atSeconds);
      const result = replay(s, action);
      if (!result.ok) throw new Error(result.reason);
      s = daily(result);
    }
    advanceTo(r.goalElapsed!);
    expect(Object.fromEntries(Object.entries(s.lines).map(([id, l]) => [id, l.level]))).toEqual(r.levels);
    expect(Math.abs(s.coins - r.coins)).toBeLessThanOrEqual(1e-6 * r.coins);
    expect(record.length).toBeGreaterThan(500);
  });

  it("stops at the limits and reports the goal as not reached (M3 AC 14)", () => {
    const impossible = patchContent(SLOW, "eras.garage.goal.cost", 1e30);
    const sitting = play("active", 0, { content: impossible });
    expect(sitting).toMatchObject({ finished: false, goalActive: null, goalElapsed: null });
    expect(sitting.total.activeSeconds).toBeCloseTo(3 * 3600, 3);
    const visits = play("idle", 0, { content: impossible });
    expect(visits.finished).toBe(false);
    expect(visits.total.elapsedSeconds).toBeLessThanOrEqual(7 * 86_400 + 1);
    expect(visits.total.elapsedSeconds).toBeGreaterThan(5 * 86_400);
  });

  it("plays on after the goal with --days; everything up to the goal stays the same", () => {
    for (const id of ["active", "casual"]) {
      const untilGoal = play(id, 2);
      const days = play(id, 2, { until: { kind: "days", days: 5 } });
      expect(days.eras[0]).toEqual(untilGoal.eras[0]);
      expect(days.total.elapsedSeconds).toBeCloseTo(5 * 86_400, 0);
      expect(days.total.visits).toBeGreaterThan(untilGoal.visits);
      expect(days.total.purchases).toBeGreaterThan(untilGoal.total.purchases);
    }
  });

  it("emits the game's analytics events (M3 AC 21)", () => {
    for (const mode of MODES) {
      const { analytics, returns, timeline } = play("casual", 0, { mode });
      expect(analytics).toMatchObject({ first_tap: 1, first_mechanic: 1 });
      const bought = (kind: string) => timeline.filter((e) => e.what.startsWith(kind)).length;
      expect(analytics.line_unlocked).toBe(bought("unlock "));
      expect(analytics.shop_item_bought).toBe(bought("shop "));
      expect(returns.count).toBeGreaterThan(0);
      expect(analytics.offline_return).toBe(returns.count);
      expect(analytics.deposit_collected).toBeGreaterThan(0);
      expect(analytics.session_start).toBe(returns.count + 1);
    }
  });

  it("counts time, visits and stalls consistently", () => {
    for (let player = 0; player < 10; player++) {
      const r = play("impulsive", player);
      // The waits before each meaningful purchase and before the goal add up to the active time.
      const waited = r.timeline.reduce((sum, e) => sum + e.waited, 0);
      const last = r.timeline[r.timeline.length - 1]!;
      expect(waited).toBeCloseTo(last.active, 6);
      expect(r.longestStall.seconds).toBeCloseTo(Math.max(...r.timeline.map((e) => e.waited), r.goalActive! - last.active), 6);
      expect(r.visitsWithPurchase).toBeLessThanOrEqual(r.visits);
      expect(r.income).toHaveLength(Math.floor(r.goalActive! / 120));
      expect(r.depositEarned).toBeLessThanOrEqual(r.earned);
    }
  });

  it("one-sitting presets reach the goal in the first visit", () => {
    for (const id of ["active", "optimizer"]) {
      const r = play(id, 0);
      expect(r.visits).toBe(1);
      expect(r.goalElapsed).toBeCloseTo(r.goalActive!, 6);
      expect(r.returns.count).toBe(0);
    }
  });
});

const ERAS = slowedEras(FIXTURE);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe("help and Turbo (M4b)", () => {
  it("players accept rush orders and pick cards in both modes, and the money still adds up", () => {
    for (const mode of MODES) {
      const record: RecordedAction[] = [];
      const { eras, total } = simulatePlayer(findPreset("active"), { content: ERAS, seed: 1, mode, until: { kind: "days", days: 2 } }, record);
      if (mode === "exact") expect(record.filter((a) => a.kind === "card")).toHaveLength(total.cards);
      expect(total.cards).toBeGreaterThan(0);
      expect(eras[0]!.cardsWorth).toBe(0);
      expect(Math.abs(total.coins + total.spent + total.leftBehind - total.earned)).toBeLessThanOrEqual(1e-6 * total.earned);
    }
  });

  it("a player who holds back purchases gets rush orders, but isn't faster", () => {
    const runs = (id: string) => [0, 1, 2, 3, 4].map((player) => play(id, player));
    const [plays, holds] = [runs("active"), runs("activeHoldsBack")];
    expect(sum(holds.map((r) => r.total.orders))).toBeGreaterThan(0);
    expect(sum(holds.map((r) => r.ordersEarned))).toBeGreaterThan(0);
    expect(sum(holds.map((r) => r.goalActive!))).toBeGreaterThan(sum(plays.map((r) => r.goalActive!)));
  });
});

describe("capsule (M5c)", () => {
  it("every type uses it from its era on, in both modes, and the money adds up", () => {
    for (const { id } of PRESETS) {
      for (const mode of MODES) {
        if (mode === "exact" && id === "optimizer") continue; // slow, adds nothing
        const { eras, total, brokenRules } = simulatePlayer(findPreset(id), { content: ERAS, seed: 5, mode, start: typicalStart("moon", ERAS), until: { kind: "days", days: 3 } });
        expect(eras.reduce((n, e) => n + (e.analytics.capsule_sent ?? 0), 0), id).toBeGreaterThan(0);
        expect(brokenRules, id).toEqual([]);
        expect(total.earned, id).toBeGreaterThan(0);
      }
    }
  });
});

describe("raids (M5a)", () => {
  it("every type raids from the second era on, in both modes, and the money adds up", () => {
    for (const { id } of PRESETS) {
      for (const mode of MODES) {
        if (mode === "exact" && id === "optimizer") continue; // slow, adds nothing
        const { eras, total } = simulatePlayer(findPreset(id), { content: slowedEras(FIXTURE), seed: 5, mode, until: { kind: "days", days: 4 } });
        expect(eras[0]!.raidsEarned, id).toBe(0);
        if (eras.length > 1) expect(total.raids, id).toBeGreaterThan(0);
        expect(Math.abs(total.coins + total.spent + total.leftBehind - total.earned)).toBeLessThanOrEqual(1e-6 * total.earned);
      }
    }
  });

  it("one raid, then the rest; the biggest bag the energy pays for; never a refused start (M6a §3.8, AC 12)", () => {
    const content = slowedEras(FIXTURE);
    for (const { id } of PRESETS) {
      for (const mode of MODES) {
        if (mode === "exact" && id === "optimizer") continue;
        const record: RecordedAction[] = [];
        const { total, brokenRules } = simulatePlayer(findPreset(id), { content, seed: 5, mode, until: { kind: "days", days: 4 } }, record);
        expect(brokenRules, id).toEqual([]);
        if (mode === "fast") continue;
        const all = record.flatMap((a) => (a.kind === "raid" && typeof a.step === "object" && "start" in a.step ? [{ at: a.atSeconds, stake: a.step.stake, revenge: "revenge" in a.step }] : []));
        expect(all.length, id).toBe(total.raids);
        // Revenge (M6b) doesn't wait for the rest and doesn't change it: normal raids keep their distance.
        const starts = all.filter((x) => !x.revenge);
        starts.slice(1).forEach((x, i) => expect(x.at - starts[i]!.at, id).toBeGreaterThanOrEqual(content.raids.restSeconds));
        expect(all.every((x) => content.raids.stakes.includes(x.stake))).toBe(true);
        if (starts.length > 2) expect(starts.some((x) => x.stake > 1), id).toBe(true);
      }
    }
  });

  it("a player with good nerves stops where going on is worth less", () => {
    const view = (safes: RunningRaidView["safes"]): RunningRaidView => ({ levelId: "reckless", stake: 1, kind: "normal", targetId: "", targetName: "", safes, picksLeft: 3 - safes.filter((x) => x !== null).length, coins: 0, energy: 0, shields: 0, alarmsLeft: 2, closedLeft: 8, canStop: true, maxCoins: Infinity, bagFull: false });
    const coins = (units: number) => ({ safe: { kind: "coins" as const, units }, coins: 0, energy: 0, shields: 0 });
    // After one 25, going on is worth (50 + 3 × 33 + 2 × 28) / 8 = 25.6; after two, 40.0 against 50.
    expect(stopsRaid(view([coins(25)]), FIXTURE)).toBe(false);
    expect(stopsRaid(view([coins(25), coins(25)]), FIXTURE)).toBe(true);
    expect(stopsRaid(view([coins(3)]), FIXTURE)).toBe(false);
    expect(stopsRaid({ ...view([null]), canStop: false }, FIXTURE)).toBe(false);
  });
});

describe("several eras (M4a §5.2)", () => {
  const all: Partial<SimOptions> = { content: ERAS, until: { kind: "era", era: "moon" } };
  const days = (n: number): Partial<SimOptions> => ({ content: ERAS, until: { kind: "days", days: n } });

  it("plays every type through all eras, in both modes, with the money adding up (AC 17)", () => {
    for (const { id } of [...PRESETS, ...EXTRA_PRESETS]) {
      for (const mode of MODES) {
        const { eras, repeats, total, gaveUp, brokenRules } = play(id, 0, { ...all, mode });
        expect(eras.map((e) => [e.era, e.finished])).toEqual([["garage", true], ["yard", true], ["moon", true]]);
        expect({ repeats, gaveUp, brokenRules }).toEqual({ repeats: [], gaveUp: false, brokenRules: [] });
        for (const e of eras) expect(Math.abs((e.coins + e.spent) / (e.start.coins + e.earned) - 1)).toBeLessThan(1e-6);
        expect(Math.abs((total.coins + total.spent + total.leftBehind) / total.earned - 1)).toBeLessThan(1e-6);
        // The last goal is reached, but not paid.
        expect(total.blueprints).toBe(eras[0]!.blueprints + eras[1]!.blueprints);
      }
    }
  });

  it("measures each era from its start", () => {
    const { eras, total } = play("casual", 1, all);
    for (const [i, e] of eras.entries()) {
      const before = eras[i - 1];
      expect(e.start).toEqual(
        before ? { active: before.start.active + before.goalActive!, elapsed: before.start.elapsed + before.goalElapsed!, coins: before.carried } : { active: 0, elapsed: 0, coins: 0 },
      );
      expect(e.timeline[0]!.visit).toBeGreaterThanOrEqual(1);
      expect(e.timeline[e.timeline.length - 1]!.elapsed).toBeLessThanOrEqual(e.goalElapsed!);
      expect(e.longestEmptyRun).toBeLessThanOrEqual(e.visits - e.visitsWithPurchase);
      expect(e.earnedPerGoal).toBeCloseTo(e.earned / ERAS.eras[i]!.goal.cost, 9);
      // The change itself belongs to the era it starts.
      expect(e.analytics.era_changed ?? 0).toBe(i === 0 ? 0 : 1);
      expect(e.analytics.first_mechanic ?? 0).toBe(i === 0 ? 1 : 0);
    }
    expect(sum(eras.map((e) => e.goalElapsed!))).toBeCloseTo(total.elapsedSeconds, 3);
    // The visit that changes era counts for both eras.
    expect(sum(eras.map((e) => e.visits))).toBe(total.visits + 2);
  });

  it("the era change ends a visit until the goal, after 3 more minutes", () => {
    const { eras, total } = play("active", 0, days(1));
    const firstReturn = eras[1]!.timeline.find((e) => e.visit === 2)!;
    expect(eras[0]!.visits).toBe(1);
    expect(firstReturn.active).toBeGreaterThanOrEqual(180 - 1e-6);
    expect(firstReturn.elapsed - firstReturn.active).toBeGreaterThan(2 * 3600);
    expect(eras[1]!.timeline.filter((e) => e.visit === 1).every((e) => e.active <= 180 + 1e-6)).toBe(true);
    expect(total.visits).toBeGreaterThan(1);
  });

  it("repeats the last era with a short record per run, and reports the unfinished one", () => {
    const { eras, repeats, total, gaveUp } = play("active", 0, days(20));
    expect(eras).toHaveLength(3);
    expect(repeats.length).toBeGreaterThan(5);
    expect(repeats.slice(0, -1).every((r) => r.finished && r.blueprints >= 5)).toBe(true);
    expect(repeats[repeats.length - 1]).toMatchObject({ finished: false, blueprints: 0 });
    expect(gaveUp).toBe(false);
    expect(sum([...eras.map((e) => e.elapsed), ...repeats.map((r) => r.elapsed)])).toBeCloseTo(total.elapsedSeconds, 2);
    expect(sum([...eras, ...repeats].map((e) => e.visits))).toBe(total.visits + eras.length + repeats.length - 1);
    expect(sum([...eras, ...repeats].map((e) => e.blueprints))).toBe(total.blueprints);
    expect(total.highestCoins).toBeGreaterThanOrEqual(total.coins);
  });

  it("starts in a later era with what it is given", () => {
    const start = { era: "yard", blueprints: 7, coins: 2000 };
    const { eras, total, brokenRules } = play("casual", 0, { content: ERAS, start, until: { kind: "era", era: "yard" } });
    expect(eras).toHaveLength(1);
    expect(eras[0]).toMatchObject({ era: "yard", finished: true, start: { active: 0, elapsed: 0, coins: 2000 } });
    expect(total.blueprints).toBe(7);
    expect(brokenRules).toEqual([]);
    // More Blueprints are faster. Over six players (one alone can have bad luck in raids), and with a goal of several visits
    // (the small one is bought at the start of the second visit, with any number of Blueprints).
    const longer = patchContent(ERAS, "eras.yard.goal.cost", 1e12);
    const times = (blueprints: number) =>
      [0, 1, 2, 3, 4, 5].map((player) => play("casual", player, { content: longer, start: { ...start, blueprints }, until: { kind: "era", era: "yard" } }).goalActive!);
    const [few, many] = [times(50), times(200)];
    expect(sum(many)).toBeLessThan(0.9 * sum(few));
    expect(() => play("casual", 0, { content: ERAS, start, until: { kind: "era", era: "garage" } })).toThrow(/starts after/);
    expect(() => play("casual", 0, { until: { kind: "era", era: "mars" } })).toThrow(/unknown era/);
  });

  it("gives up in a later era after 30 days there", () => {
    const impossible = patchContent(ERAS, "eras.yard.goal.cost", 1e60);
    const { eras, gaveUp } = play("idle", 0, { ...all, content: impossible });
    expect(eras.map((e) => e.finished)).toEqual([true, false]);
    expect(gaveUp).toBe(true);
    expect(eras[1]!.elapsed).toBeGreaterThan(29 * 86_400);
    expect(eras[1]!.elapsed).toBeLessThanOrEqual(30 * 86_400 + 1);
  });

  it("the waiting player changes era one absence later, without spending the goal money", () => {
    const now = play("active", 0);
    const waits = play({ ...findPreset("activeWaits"), id: "active" }, 0);
    // The same player up to the goal.
    expect(waits.timeline).toEqual(now.timeline);
    expect(waits.visits).toBe(2);
    expect(waits.goalActive!).toBeCloseTo(now.goalActive!, 6);
    expect(waits.goalElapsed! - now.goalElapsed!).toBeGreaterThan(2 * 3600);
    expect(waits.coins).toBeGreaterThan(now.coins);
    expect(waits.blueprints).toBeGreaterThan(now.blueprints);
  });

  it("the player who waits once does so only in the first era", () => {
    const as = (id: string) => play({ ...findPreset(id), id: "active" }, 0, all).eras;
    const [every, once] = [as("activeWaits"), as("activeWaitsOnce")];
    expect(once[0]).toEqual(every[0]);
    // The next era starts the same; only the player who waits everywhere stays an absence longer.
    expect(once[1]!.start).toEqual(every[1]!.start);
    expect(once[1]!.goalElapsed ?? once[1]!.elapsed).toBeLessThan(every[1]!.goalElapsed ?? every[1]!.elapsed);
    expect(once[1]!.visits).toBeLessThan(every[1]!.visits);
  });

  it("saving between visits changes nothing in the Garage", () => {
    const changed = { ...findPreset("casual"), savesBetweenVisits: 0 };
    expect(play(changed, 5)).toEqual(play("casual", 5));
    const laterEras = (traits: PlayerTraits) => Array.from({ length: 10 }, (_, player) => play(traits, player, all).total.purchases);
    expect(laterEras(changed)).not.toEqual(laterEras(findPreset("casual")));
  });
});

describe("all streak perks (M7 §3.3)", () => {
  it("withAllPerks owns every perk of the content, and its players earn more in the same time with no broken rule", () => {
    const owned = withAllPerks(createInitialState(1, ERAS), ERAS).daily.streak;
    expect(owned.perks).toEqual(ERAS.daily.streak.milestones.filter((m) => m.perk !== null).map((m) => m.day));
    expect(owned.best).toBe(Math.max(...owned.perks));
    const options: SimOptions = { content: ERAS, seed: 3, mode: "fast", until: { kind: "days", days: 2 } };
    const plain = simulatePlayer(findPreset("active"), options);
    const perked = simulatePlayer(findPreset("active"), { ...options, allPerks: true });
    expect(perked.brokenRules).toEqual([]);
    expect(perked.total.earned).toBeGreaterThan(plain.total.earned);
  });
});

describe("the daily systems (M7 §3.11)", () => {
  const days = (preset: string, mode: SimOptions["mode"] = "fast", seed = 3, length = 6) =>
    simulatePlayer(findPreset(preset), { content: ERAS, seed, mode, until: { kind: "days", days: length } }, []);

  it("runs the game's daily rules: days and streaks start, the day gift is claimed every day, missions pay; the money adds up", () => {
    for (const mode of MODES) {
      const record: RecordedAction[] = [];
      const r = simulatePlayer(findPreset("casual"), { content: ERAS, seed: 3, mode, until: { kind: "days", days: 6 } }, record);
      expect(r.brokenRules).toEqual([]);
      expect(r.daily.days).toBeGreaterThanOrEqual(6);
      expect(r.daily.bestStreak).toBe(r.daily.days);
      expect(record.filter((a) => a.kind === "daily")).toHaveLength(r.daily.days);
      expect(r.daily.earned).toBeGreaterThan(0);
      expect(Object.values(r.daily.missions).reduce((s, m) => s + m.done, 0)).toBeGreaterThan(0);
      expect(Math.abs(r.total.coins + r.total.spent + r.total.leftBehind - r.total.earned)).toBeLessThanOrEqual(1e-6 * r.total.earned);
    }
  });

  it("counts fast mode's averaged taps for a taps mission", () => {
    const runs = [0, 1, 2, 3, 4, 5, 6, 7].map((seed) => days("active", "fast", seed, 3));
    const taps = runs.flatMap((r) => (r.daily.missions.taps ? [r.daily.missions.taps] : []));
    expect(taps.length).toBeGreaterThan(0);
    expect(taps.some((m) => m.done > 0)).toBe(true);
  });

  it("a once-a-day player sometimes misses a day: the streak breaks and can be won back", () => {
    const runs = Array.from({ length: 12 }, (_, seed) => days("idle", "fast", seed, 20));
    expect(runs.reduce((n, r) => n + r.daily.breaks, 0)).toBeGreaterThan(0);
    expect(runs.reduce((n, r) => n + r.daily.winBacks.offered, 0)).toBeGreaterThan(0);
    for (const r of runs) expect(r.brokenRules).toEqual([]);
  });
});
