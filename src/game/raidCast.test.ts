import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { startState, typicalStart } from "../core/eraStart";
import { getRaids, openSafe, startRaid } from "../core/raid";
import type { GameState } from "../core/state";
import { ok } from "../core/testing";
import { runningMoment, speech, type RaidMoment } from "./raidCast";
import { isJackpot, jackpotUnits, pileSize } from "./raidTexts";

const MOMENTS: RaidMoment[] = ["hello", "again", "empty", "found", "jackpot", "alarm", "robbed", "nothing"];
const workshop: GameState = { ...startState(4, typicalStart("workshop", CONTENT), CONTENT), energy: { amount: 10, refillSeconds: 0 } };
const raidOf = (s: GameState) => getRaids(s).raid!;
const level = (id: string) => getRaids(workshop).levels.find((l) => l.id === id)!;

describe("the cast (M5b AC 6)", () => {
  it("every target has its own short lines; an unknown one still says something", () => {
    const { targets } = CONTENT.raids;
    for (const moment of ["hello", "found", "jackpot", "alarm", "robbed"] as const) {
      const lines = [...targets.map((t) => speech(t.id, moment)), speech("constructor", moment)];
      expect(new Set(lines).size).toBe(targets.length + 1);
      for (const line of lines) expect(line.length).toBeLessThanOrEqual(36);
    }
    for (const moment of MOMENTS) expect(speech("nobody", moment)).not.toBe("");
  });
});

describe("the mood and the pile", () => {
  it("follow only from what is open (AC 2)", () => {
    const started = ok(startRaid(workshop, "reckless"));
    const { safes } = started.raid!;
    const best = jackpotUnits(level("reckless"));
    expect(best).toBe(25);
    expect(runningMoment(raidOf(started), best)).toBe("hello");
    expect(pileSize(raidOf(started), level("reckless"))).toBe(0);
    const at = (units: number, after = 0) => safes.findIndex((s, i) => i >= after && s.kind === "coins" && s.units === units);
    const small = ok(openSafe(started, at(8)));
    expect(runningMoment(raidOf(small), best)).toBe("found");
    const big = ok(openSafe(small, at(25)));
    expect(runningMoment(raidOf(big), best)).toBe("jackpot");
    expect(pileSize(raidOf(small), level("reckless"))).toBeLessThan(pileSize(raidOf(big), level("reckless")));
    // Two closed safes change places: nothing on screen changes.
    const [a, b] = [at(25), safes.findIndex((x) => x.kind === "alarm")] as [number, number];
    const swapped = [...safes];
    [swapped[a], swapped[b]] = [safes[b]!, safes[a]!];
    const other = { ...small, raid: { ...small.raid!, safes: swapped } };
    expect(raidOf(other)).toEqual(raidOf(small));
  });

  it("knows no jackpot where all finds are equal", () => {
    expect(jackpotUnits(level("safe"))).toBe(Number.POSITIVE_INFINITY);
    expect(isJackpot({ kind: "coins", units: 2.5 }, jackpotUnits(level("safe")))).toBe(false);
  });
});

describe("revenge and shields (UI check, finding 6; QA M6 §2.2)", () => {
  it("the raider of a revenge says \"You again?!\" first; a found shield isn't laughed at as empty", () => {
    const raid = raidOf(ok(startRaid(workshop, "safe")));
    expect(runningMoment({ ...raid, kind: "revenge" }, 99)).toBe("again");
    expect(speech("rita", "again")).toBe("You again?!");
    expect(runningMoment({ ...raid, canStop: true }, 99)).toBe("empty");
    expect(runningMoment({ ...raid, canStop: true, shields: 1 }, 99)).toBe("found");
  });
});
