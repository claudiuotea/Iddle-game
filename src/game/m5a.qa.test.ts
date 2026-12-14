/** Independent QA of docs/milestones/M5a.md §7 (AC 3, 4, 12): the stored save after every step, and the texts on screen. */
import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { RecordingAnalytics } from "../core/analytics";
import { startState, typicalStart } from "../core/eraStart";
import { getRaids, openSafe, raidContents, startRaid, stopRaid } from "../core/raid";
import { serializeSave } from "../core/save";
import { GameSession } from "./GameSession";
import { runningRaidTexts } from "./raidTexts";
import { MemorySaveStorage, SaveSlot } from "./storage";

const clock = { now: () => 1_700_000_000_000 };
const open = (data: string) => {
  const storage = new MemorySaveStorage(data);
  const session = new GameSession(new SaveSlot(storage), clock, new RecordingAnalytics());
  session.start();
  return { storage, session };
};

describe("M5a QA: the game killed after every step of a raid", () => {
  it("goes on from the same point without a save in between, and pays once", () => {
    const s = { ...startState(5, typicalStart("workshop", CONTENT), CONTENT), energy: { amount: 4, refillSeconds: 0 } };
    let game = open(serializeSave(s));
    const coins = game.session.state.coins;
    const restart = () => (game = open(game.storage.data!));
    expect(game.session.run((x) => startRaid(x, "safe")).ok).toBe(true);
    restart();
    const { unit } = game.session.state.raid!;
    const filled = raidContents(game.session.state.raid!, Infinity).flatMap((c, i) => (c.safe.kind === "coins" ? [i] : []));
    for (const [i, position] of [filled[0]!, filled[1]!].entries()) {
      expect(game.session.run((x) => openSafe(x, position)).ok).toBe(true);
      restart();
      expect(game.session.state.raid!.opened).toEqual(filled.slice(0, i + 1));
      expect(game.session.state.coins).toBe(coins);
    }
    expect(game.session.run(stopRaid).ok).toBe(true);
    restart();
    expect(game.session.state.raid).toBeNull();
    expect(game.session.state.energy.amount).toBe(1);
    expect((game.session.state.coins - coins) / (15 * unit)).toBeCloseTo(1, 9);
    expect(game.session.run(stopRaid).ok).toBe(false);
  });
});

describe("M5a QA: the alarm text", () => {
  it("is right as often as it says, per shown chance", () => {
    const seen = new Map<string, { opened: number; alarms: number }>();
    let s = startState(77, typicalStart("workshop", CONTENT), CONTENT);
    for (let i = 0; i < 30_000; i++) {
      const started = startRaid({ ...s, energy: { amount: 10, refillSeconds: 0 }, raidRestSeconds: 0 }, i % 2 ? "bold" : "reckless");
      if (!started.ok) throw new Error(started.reason);
      s = started.state;
      for (let position = i % 5; s.raid !== null; position++) {
        const shown = /^Alarm: (\d+) of (\d+)/.exec(runningRaidTexts(getRaids(s).raid!).risk)!.slice(1, 3).join("/");
        const result = openSafe(s, position);
        if (!result.ok) throw new Error(result.reason);
        const tally = seen.get(shown) ?? { opened: 0, alarms: 0 };
        tally.opened++;
        if (result.events.some((e) => e.type === "safeOpened" && e.safe.kind === "alarm")) tally.alarms++;
        seen.set(shown, tally);
        s = result.state;
      }
    }
    expect([...seen.keys()].sort()).toEqual(["1/7", "1/8", "1/9", "2/7", "2/8", "2/9"]);
    for (const [shown, { opened, alarms }] of seen) {
      const [a, b] = shown.split("/").map(Number);
      expect(Math.abs(alarms / opened - a! / b!), shown).toBeLessThan(0.016);
    }
  });
});
