import { describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import { buyLevels, hireMechanic, tapLine, unlockLine } from "./actions";
import { changeEra } from "./eraChange";
import { acceptRushOrder, getHelp } from "./help";
import { returnFromAway } from "./offline";
import { tick, tickWithEvents } from "./production";
import { parseSave, serializeSave } from "./save";
import { createInitialState, type GameState } from "./state";
import { deepFreeze, ok, withLineFields } from "./testing";

vi.mock("../content", () => import("../content/fixture"));

/** Bicycle with a mechanic at level 5: pays 10 per 1.5 s. Next goal: Scooter, $100. */
const base = (fields: Partial<GameState> = {}): GameState => ({
  ...withLineFields(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true }),
  ...fields,
});
const INCOME = 10 / 1.5;
const stuck = (seconds: number, fields: Partial<GameState> = {}): GameState => base({ help: { stuckSeconds: seconds, pauseSeconds: 0, order: null }, ...fields });

describe("hint and rush order (M4b §3.2)", () => {
  it("hints after 2 minutes in the first era and 3 minutes later, then offers an order (AC 1)", () => {
    expect(getHelp(stuck(119.9)).kind).toBe("none");
    expect(getHelp(stuck(120))).toEqual({ kind: "hint", waitSeconds: 100 / INCOME });
    expect(getHelp(stuck(179.9)).kind).toBe("hint");
    expect(getHelp(stuck(180))).toEqual({ kind: "offer", lineId: "bicycle", lineName: "Bicycle", pays: 60 * INCOME });
  });

  it("gives no hint for a goal more than 10 minutes away, and nothing over a goal that can be bought", () => {
    const scooter = withLineFields(stuck(130), "scooter", { level: 1 });
    expect(getHelp(withLineFields(scooter, "motorbike", { level: 0 })).kind).toBe("hint");
    expect(getHelp({ ...base(), ...stuck(130), lines: withLineFields(base(), "bicycle", { level: 1 }).lines, coins: -5000 }).kind).toBe("none");
    expect(getHelp(stuck(500, { coins: 100 }))).toEqual({ kind: "none" });
  });

  it("counts play only: time away never makes a player stuck", () => {
    const s = base({ wallClock: { lastSeenMs: 0, firstSeenMs: 0 } });
    for (const away of [50, 7200]) expect(returnFromAway(s, away * 1000).state.help).toEqual(s.help);
    expect(tick(s, 200).help.stuckSeconds).toBe(200);
  });

  it("ends with a meaningful purchase, not with ordinary levels", () => {
    const s = stuck(170, { coins: 1e6 });
    expect(ok(buyLevels(s, "bicycle", 1)).help.stuckSeconds).toBe(170);
    expect(ok(buyLevels(s, "bicycle", 5)).help.stuckSeconds).toBe(0); // reaches level 10
    expect(ok(unlockLine(s, "scooter")).help.stuckSeconds).toBe(0);
    expect(ok(hireMechanic(withLineFields(s, "bicycle", { hasMechanic: false }), "bicycle")).help.stuckSeconds).toBe(0);
  });

  it("pays an accepted order exactly once, what the offer showed, also after saving in the middle (AC 2)", () => {
    const offered = deepFreeze(stuck(180, { lines: withLineFields(base(), "bicycle", { hasMechanic: false, repairing: false }).lines }));
    const help = getHelp(offered);
    if (help.kind !== "offer") throw new Error(help.kind);
    const half = tick(ok(acceptRushOrder(offered)), 12);
    const loaded = parseSave(serializeSave(half));
    if (!loaded.ok) throw new Error(loaded.error);
    expect(getHelp(loaded.state)).toMatchObject({ kind: "running", secondsLeft: 8, runSeconds: 20 });
    const { state, events } = tickWithEvents(loaded.state, 8);
    expect(state.coins).toBe(help.pays);
    expect(state.stats.coinsEarnedThisRun).toBe(help.pays);
    expect(events).toEqual([{ type: "rushOrderDone", lineId: "bicycle", pays: help.pays }]);
    expect(tick(state, 100).coins).toBe(help.pays);
  });

  it("offers the next order only after the pause, and only when there is an offer", () => {
    const accepted = ok(acceptRushOrder(stuck(180)));
    expect(acceptRushOrder(accepted)).toEqual({ ok: false, reason: "noOffer" });
    expect(acceptRushOrder(stuck(100))).toEqual({ ok: false, reason: "noOffer" });
    const broke = (s: GameState) => ({ ...s, coins: 0 });
    expect(getHelp(broke(tick(accepted, 599))).kind).not.toBe("offer");
    expect(getHelp(broke(tick(accepted, 600))).kind).toBe("offer");
  });

  it("taps on its vehicle shorten the order, and an absence pauses it", () => {
    const accepted = { ...ok(acceptRushOrder(stuck(180))), wallClock: { lastSeenMs: 0, firstSeenMs: 0 } };
    expect(ok(tapLine(accepted, "bicycle")).help.order!.secondsLeft).toBe(19.5);
    expect(returnFromAway(accepted, 3_600_000).state.help).toEqual(accepted.help);
  });

  it("pays at most 2% of the era goal", () => {
    const rich = withLineFields(stuck(180), "bicycle", { level: 1000, hasMechanic: true });
    const locked = { ...rich, coins: 0 };
    expect(getHelp(locked)).toMatchObject({ kind: "offer", pays: CONTENT.eras[0]!.goal.cost * 0.02 });
  });

  it("starts over with a new era", () => {
    const s = ok(acceptRushOrder(stuck(180)));
    expect(ok(changeEra({ ...s, coins: 250_000 })).help).toEqual({ stuckSeconds: 0, pauseSeconds: 0, order: null });
  });
});
