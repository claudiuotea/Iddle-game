/** Independent checks of docs/milestones/M5b.md that need the session, the storage or the texts. */
import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { tapLine } from "../core/actions";
import { RecordingAnalytics } from "../core/analytics";
import { startState, typicalStart } from "../core/eraStart";
import { noteWallClock } from "../core/offline";
import { openSafe, startRaid } from "../core/raid";
import { parseSave, serializeSave } from "../core/save";
import type { GameState } from "../core/state";
import { GameSession } from "./GameSession";
import { speech, type RaidMoment } from "./raidCast";
import { MemorySaveStorage, SaveSlot } from "./storage";

const T0 = 1_700_000_000_000;

function open(state: GameState) {
  const storage = new MemorySaveStorage(serializeSave(noteWallClock(state, T0)));
  const session = new GameSession(new SaveSlot(storage), { now: () => T0 }, new RecordingAnalytics());
  session.start();
  const stored = () => {
    const r = parseSave(storage.data!);
    if (!r.ok) throw new Error(r.error);
    return r.state;
  };
  return { session, stored };
}

const factory = (): GameState => {
  const s = startState(11, typicalStart("factory", CONTENT), CONTENT);
  return { ...s, energy: { amount: 10, refillSeconds: 0 }, turbo: { ...s.turbo, charge: 49.5 } };
};

describe("M5b §3: the draw is saved at once", () => {
  it("after the tap that fills the Turbo", () => {
    const { session, stored } = open(factory());
    const line = CONTENT.eras[session.state.eraIndex]!.lines[0]!.id;
    // As the scene does it (GarageScene.onTapVehicle).
    expect(session.run((s) => tapLine(s, line), { save: false }).ok).toBe(true);
    expect(session.state.turbo.cards).toHaveLength(3);
    expect(stored().turbo.cards).toEqual(session.state.turbo.cards);
  });

  it("after the frame that fills the Turbo", () => {
    const { session, stored } = open({ ...factory(), turbo: { ...factory().turbo, charge: 49.9999 } });
    for (let i = 0; i < 30 && session.state.turbo.cards.length === 0; i++) session.tick(0.1);
    expect(session.state.turbo.cards).toHaveLength(3);
    expect(stored().turbo.cards).toEqual(session.state.turbo.cards);
  });
});

describe("AC 3: the raid is stored at every tap, before any animation", () => {
  it("a game closed right after any tap goes on from exactly there", () => {
    for (const level of ["safe", "bold", "reckless"]) {
      const { session, stored } = open(factory());
      expect(session.runIfSaving((s) => startRaid(s, level)).ok).toBe(true);
      expect(stored()).toEqual(session.state);
      for (const p of [0, 1, 2]) {
        if (!session.state.raid) break;
        expect(session.runIfSaving((s) => openSafe(s, p)).ok).toBe(true);
        expect(stored()).toEqual(session.state);
        // The same tap again, as after a reload, pays nothing.
        const { coins } = session.state;
        expect(session.runIfSaving((s) => openSafe(s, p)).ok).toBe(false);
        expect(session.state.coins).toBe(coins);
      }
    }
  });
});

describe("AC 6: every character has its own lines", () => {
  it("no line is shared, and none is the stand-in's", () => {
    const own: RaidMoment[] = ["hello", "found", "jackpot", "alarm", "robbed"];
    const all = CONTENT.raids.targets.flatMap((t) => own.map((m) => speech(t.id, m)));
    const standIn = own.map((m) => speech("nobody", m));
    expect(new Set([...all, ...standIn]).size).toBe(all.length + standIn.length);
  });
});
