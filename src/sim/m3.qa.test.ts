/**
 * QA tests for the M3 simulator, independent of the implementer's tests: the report's numbers are measured again by
 * replaying recorded exact runs through core with this file's own bookkeeping (docs/milestones/M3.md §3.7, AC 12, 13, 22).
 */
import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { tapLine } from "../core/actions";
import { acceptRushOrder } from "../core/help";
import { claimDayGift } from "../core/daily";
import { tickWithEvents } from "../core/production";
import { applyPurchase } from "../core/purchases";
import { createInitialState } from "../core/state";
import { findPreset, playerSeed } from "./players";
import { applyDaily } from "./daily";
import { simulatePlayer as simulate, type RecordedAction, type SimOptions } from "./simulate";
import { withFirstEra } from "./testing";

/** The run with its Garage values (since M4a the results are kept per era). */
const simulatePlayer = (...args: Parameters<typeof simulate>) => withFirstEra(simulate(...args));

const SEED = 3;
const options = (preset: string, player: number, mode: SimOptions["mode"]): SimOptions => ({
  content: CONTENT,
  seed: playerSeed(SEED, preset, player),
  mode,
  until: { kind: "era", era: "garage" },
});

describe("what the simulator reports, measured again (seed 3, live content)", () => {
  // One-sitting players only: without absences, game time is active time.
  it.each(["active", "optimizer"])("%s: first mechanic, longest stall, goal time and money", (preset) => {
    for (let player = 0; player < 5; player++) {
      const record: RecordedAction[] = [];
      const run = simulatePlayer(findPreset(preset), options(preset, player, "exact"), record);
      // M7: the daily rules run after every step, as in the game; the missions are drawn with the run's seed.
      let s = createInitialState(run.seed);
      const daily = (r: { state: typeof s; events: Parameters<typeof applyDaily>[1] }) => applyDaily(r.state, r.events, CONTENT).state;
      let lastMeaningful = 0;
      let longestStall = 0;
      let firstMechanic: number | null = null;
      let firstAffordableGoal: number | null = null;
      let spent = 0;
      const taps: number[] = [];
      const playTo = (time: number) => {
        while (time - s.elapsedSeconds > 1e-9) {
          s = daily(tickWithEvents(s, Math.min(0.5, time - s.elapsedSeconds)));
          if (s.coins >= CONTENT.eras[0]!.goal.cost) firstAffordableGoal ??= s.elapsedSeconds;
        }
      };
      for (const action of record) {
        playTo(action.atSeconds);
        if (action.kind === "tap") {
          const tapped = tapLine(s, action.lineId);
          if (!tapped.ok) throw new Error(tapped.reason);
          s = daily(tapped);
          taps.push(action.atSeconds);
          continue;
        }
        if (action.kind === "order") {
          const accepted = acceptRushOrder(s, CONTENT);
          if (!accepted.ok) throw new Error(accepted.reason);
          s = daily(accepted);
          continue;
        }
        if (action.kind === "daily") {
          const claimed = claimDayGift(s);
          if (!claimed.ok) throw new Error(claimed.reason);
          s = daily(claimed);
          continue;
        }
        if (action.kind === "card" || action.kind === "raid" || action.kind === "capsule" || action.kind === "repair") throw new Error("no Turbo, raids, capsule or repairs in the first era");
        const { option } = action;
        const levelBefore = option.kind === "levels" ? s.lines[option.lineId]!.level : 0;
        const bought = applyPurchase(s, option);
        if (!bought.ok) throw new Error(bought.reason);
        s = daily(bought);
        spent += (bought.events[0] as { cost: number }).cost;
        const levelAfter = option.kind === "levels" ? s.lines[option.lineId]!.level : 0;
        const meaningful = option.kind !== "levels" || CONTENT.lines.milestones.some((m) => levelBefore < m.level && m.level <= levelAfter);
        if (option.kind === "mechanic") firstMechanic ??= s.elapsedSeconds;
        if (meaningful) {
          longestStall = Math.max(longestStall, s.elapsedSeconds - lastMeaningful);
          lastMeaningful = s.elapsedSeconds;
        }
      }
      playTo(run.goalActive!);
      longestStall = Math.max(longestStall, run.goalActive! - lastMeaningful);

      expect(run.longestStall.seconds).toBeCloseTo(longestStall, 3);
      expect(run.timeline.find((e) => e.what.startsWith("mechanic"))!.active).toBeCloseTo(firstMechanic!, 3);
      // The player notices the goal at the next look (at most 2.4 s later).
      expect(run.goalActive! - firstAffordableGoal!).toBeGreaterThanOrEqual(-1e-6);
      expect(run.goalActive! - firstAffordableGoal!).toBeLessThan(2.5);
      expect(run.spent).toBeCloseTo(spent, 3);
      expect(Math.abs(run.coins / s.coins - 1)).toBeLessThan(1e-6);
      for (let i = 10; i < taps.length; i++) expect(taps[i]! - taps[i - 10]!).toBeGreaterThanOrEqual(1 - 1e-9);
    }
  });

  it("a visit's purchases never use money the player doesn't have, in any preset and both modes (AC 12)", () => {
    for (const preset of ["active", "optimizer", "casual", "impulsive", "slow", "idle"]) {
      for (const mode of ["fast", "exact"] as const) {
        const run = simulatePlayer(findPreset(preset), options(preset, 7, mode));
        expect(run.coins).toBeGreaterThanOrEqual(CONTENT.eras[0]!.goal.cost);
        expect(Math.abs((run.coins + run.spent) / run.earned - 1)).toBeLessThan(1e-6);
        expect(run.tapEarned + run.depositEarned).toBeLessThanOrEqual(run.earned * (1 + 1e-9));
      }
    }
  });
});
