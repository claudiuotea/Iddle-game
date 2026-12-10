import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { noteWallClock, returnFromAway, returnScreenDue } from "../core/offline";
import { parseSave, serializeSave } from "../core/save";
import { createInitialState } from "../core/state";
import { startState, typicalStart } from "./start";

describe("starting in an era (M4a §5.2)", () => {
  it("brings the Blueprints of the eras before, all the money that can move along, and the deposit levels sold so far", () => {
    const starts = CONTENT.eras.map((e) => typicalStart(e.id, CONTENT));
    expect(starts.map((s) => s.blueprints)).toEqual([0, 10, 15, 20, 25, 30]);
    starts.forEach((s, i) => {
      expect(s.coins).toBe(i === 0 ? 0 : CONTENT.prestige.carryShare * CONTENT.eras[i - 1]!.goal.cost);
    });
    expect(typicalStart("orbit", CONTENT, 3).blueprints).toBe(3);
    expect(() => typicalStart("moon", CONTENT)).toThrow(/unknown era "moon"/);

    // One level per era: 2 h and 3 h in the Garage, then one more each.
    const hours = starts.map((s) => CONTENT.deposit.capLevels[startState(1, s, CONTENT).deposit.capLevel]!.hours);
    expect(hours).toEqual([2, 3, 4, 5, 6, 8]);
    expect(startState(7, starts[0]!, CONTENT)).toEqual(createInitialState(7, CONTENT));
  });

  it("gives save files that load unchanged, at the start of their era, without a welcome back screen (AC 20)", () => {
    const now = 1_800_000_000_000;
    CONTENT.eras.forEach(({ id, lines }, eraIndex) => {
      const state = startState(1, typicalStart(id, CONTENT), CONTENT);
      const loaded = parseSave(serializeSave(state));
      expect(loaded).toEqual({ ok: true, state });
      expect(state).toMatchObject({ eraIndex, lastEraRuns: 0, shopOwned: [], elapsedSeconds: 0 });
      expect(Object.keys(state.lines)).toEqual(lines.map((l) => l.id));
      const back = returnFromAway(state, now);
      expect(back.report).toMatchObject({ mode: "none", clock: "first" });
      expect(returnScreenDue(back.report)).toBe(false);
      expect({ ...back.state, wallClock: state.wallClock }).toEqual(state);
      expect(noteWallClock(back.state, now).coins).toBe(state.coins);
    });
  });
});
