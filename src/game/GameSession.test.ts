import { describe, expect, it, vi } from "vitest";
import { buyLevels, tapLine, unlockLine } from "../core/actions";
import { RecordingAnalytics } from "../core/analytics";
import { collectDeposit } from "../core/deposit";
import { noteWallClock, returnFromAway } from "../core/offline";
import { tick } from "../core/production";
import { parseSave, serializeSave } from "../core/save";
import { SAVE_VERSION, createInitialState, type GameState } from "../core/state";
import { withLineFields } from "../core/testing";
import { GameSession } from "./GameSession";
import { MemorySaveStorage, SaveSlot } from "./storage";

vi.mock("../content", () => import("../content/fixture"));

const T0 = 1_700_000_000_000;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

function setup(saved: GameState | string | null = null) {
  const storage = new MemorySaveStorage(saved === null || typeof saved === "string" ? saved : serializeSave(saved));
  const clock = { ms: T0, now: () => clock.ms };
  const analytics = new RecordingAnalytics();
  const session = new GameSession(new SaveSlot(storage), clock, analytics);
  return { storage, clock, analytics, session };
}

function stored(storage: MemorySaveStorage): GameState {
  const r = parseSave(storage.data!);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

/** A Garage with a mechanic on the Bicycle, last saved at T0. */
const automated = (): GameState =>
  noteWallClock(withLineFields(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true }), T0);

describe("GameSession", () => {
  it("starts a new game and saves it right away", () => {
    const { session, storage, analytics } = setup();
    const started = session.start();
    expect(started.outcome).toBe("new");
    expect(started.report?.clock).toBe("first");
    expect(stored(storage)).toEqual(session.state);
    expect(analytics.events.map((e) => e.name)).toEqual(["session_start"]);
  });

  it("credits the time since the save when it starts", () => {
    const { session, clock, storage } = setup(automated());
    clock.ms = T0 + HOUR;
    const { outcome, report } = session.start();
    expect(outcome).toBe("loaded");
    expect(report).toMatchObject({ mode: "deposit", awaySeconds: 3600 });
    expect(session.state).toEqual(returnFromAway(automated(), T0 + HOUR).state);
    expect(stored(storage)).toEqual(session.state);
  });

  it("starts a new game over a corrupt save and says so", () => {
    const { session, storage } = setup("garbage{");
    expect(session.start()).toMatchObject({ outcome: "corrupt", error: expect.any(String) as string });
    expect(storage.backupData).toBe("garbage{");
  });

  it("does nothing at all with a save from a newer version", () => {
    const newer = JSON.stringify({ saveVersion: SAVE_VERSION + 1 });
    const { session, storage, analytics } = setup(newer);
    expect(session.start()).toMatchObject({ outcome: "newerVersion", report: null });
    expect(session.blocked).toBe(true);
    expect(session.tick(10)).toEqual([]);
    expect(session.comeBack()).toBeNull();
    session.save();
    expect(storage.data).toBe(newer);
    expect(analytics.events).toEqual([]);
  });

  it("ticks with the core rules, returns the events and saves every 5 seconds", () => {
    const { session, storage } = setup(automated());
    session.start();
    const before = session.state;
    const saved = storage.data;
    const events = session.tick(4.5);
    expect(session.state).toEqual(tick(before, 4.5));
    expect(events).toContainEqual(expect.objectContaining({ type: "repairsCompleted", lineId: "bicycle", via: "tick" }));
    expect(storage.data).toBe(saved);
    session.tick(0.5);
    expect(stored(storage).coins).toBe(session.state.coins);
  });

  it("saves purchases right away, but not taps", () => {
    const { session, storage, analytics } = setup({ ...createInitialState(1), coins: 1000 });
    session.start();
    expect(session.run((s) => tapLine(s, "bicycle"), { save: false }).ok).toBe(true);
    expect(stored(storage).stats.totalTaps).toBe(0);
    expect(session.run((s) => buyLevels(s, "bicycle", 1)).ok).toBe(true);
    expect(stored(storage)).toEqual(session.state);
    expect(stored(storage).stats.totalTaps).toBe(1);
    expect(analytics.events.map((e) => e.name)).toContain("first_tap");
  });

  it("changes nothing when an action fails", () => {
    const { session, storage } = setup();
    session.start();
    const before = { state: session.state, data: storage.data };
    expect(session.run((s) => unlockLine(s, "scooter"))).toEqual({ ok: false, reason: "notEnoughCoins" });
    expect({ state: session.state, data: storage.data }).toEqual(before);
  });

  it("credits hidden time once", () => {
    const { session, clock, storage } = setup(automated());
    session.start();
    session.save();
    clock.ms = T0 + HOUR;
    expect(session.comeBack()).toMatchObject({ mode: "deposit", awaySeconds: 3600 });
    const { amount } = session.state.deposit;
    expect(amount).toBeGreaterThan(0);
    session.comeBack();
    expect(session.state.deposit.amount).toBe(amount);
    expect(session.run(collectDeposit).ok).toBe(true);
    expect(stored(storage).coins).toBe(session.state.coins);
  });

  it("credits and saves nothing after another tab took over the save", () => {
    const { session, clock, storage } = setup(automated());
    session.start();
    const other = serializeSave({ ...automated(), coins: 77 });
    storage.data = other;
    clock.ms = T0 + HOUR;
    const before = session.state;
    expect(session.comeBack()).toBeNull();
    expect(session.state).toBe(before);
    expect(session.stoppedByOtherTab).toBe(true);
    session.tick(60);
    session.save();
    expect(storage.data).toBe(other);
  });

  it("resets to a new game, also over another tab's save", () => {
    const { session, storage } = setup({ ...automated(), coins: 500 });
    session.start();
    storage.data = serializeSave({ ...automated(), coins: 77 });
    session.reset();
    expect(session.start().outcome).toBe("loaded");
    expect(session.state.coins).toBe(0);
    expect(session.state.lines.bicycle!.level).toBe(1);
    expect(session.stoppedByOtherTab).toBe(false);
  });

  describe("changeEra", () => {
    const rich = (): GameState => ({ ...automated(), coins: 300_000 });

    it("changes the era and saves at once, so a reload in the middle of the animation loses nothing", () => {
      const { session, storage, clock, analytics } = setup(rich());
      session.start();
      const result = session.changeEra();
      expect(result).toMatchObject({ ok: true, change: { type: "eraChanged", to: { id: "yard" } } });
      expect(stored(storage)).toEqual(session.state);
      expect(analytics.events.filter((e) => e.name === "era_changed")).toHaveLength(1);

      const reloaded = new GameSession(new SaveSlot(storage), clock, analytics);
      reloaded.start();
      expect(reloaded.state).toEqual(session.state);
      expect(reloaded.state).toMatchObject({ eraIndex: 1, blueprints: result.ok ? result.change.blueprints : NaN });
    });

    it("changes nothing without the money, and only once with it", () => {
      const { session, storage } = setup(automated());
      session.start();
      const before = storage.data;
      expect(session.changeEra()).toEqual({ ok: false, reason: "notEnoughCoins" });
      expect(storage.data).toBe(before);

      const second = setup(rich()).session;
      second.start();
      expect(second.changeEra().ok).toBe(true);
      expect(second.changeEra().ok).toBe(false);
      expect(second.state.eraIndex).toBe(1);
    });

    it("is refused when another tab has taken over the save", () => {
      const { session, storage } = setup(rich());
      session.start();
      const other = serializeSave({ ...automated(), coins: 77 });
      storage.data = other;
      const before = session.state;
      expect(session.changeEra()).toEqual({ ok: false, reason: "otherTab" });
      expect(session.state).toBe(before);
      expect(storage.data).toBe(other);
    });
  });

  it("saves that the raid news was seen, so Welcome back doesn't open again for it (M6b AC 11)", () => {
    const base = automated();
    const news: GameState = {
      ...base,
      eraIndex: 2,
      defense: { ...base.defense, log: [{ id: 1, raiderId: "rex", atSeconds: 0, outcome: "blocked", stolen: 0, damagedLineId: null, revenged: false, seen: false }], nextLogId: 2 },
    };
    const { session, storage } = setup(news);
    session.start();
    expect(session.state.defense.log.every((e) => e.seen)).toBe(false);
    session.seeRaidNews();
    expect(session.state.defense.log.every((e) => e.seen)).toBe(true);
    expect(stored(storage).defense.log.every((e) => e.seen)).toBe(true);
  });
});
