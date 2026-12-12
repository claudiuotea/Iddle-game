import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { createInitialState, type GameState } from "../core/state";
import { withLineFields } from "../core/testing";
import { depositLocks } from "./eraTexts";
import { oneTimeMessages } from "./messages";

// With the live content: the messages name real eras.
const start = createInitialState(1);
const unlocked = (ids: string[]) => ids.reduce((s, id) => withLineFields(s, id, { level: 1 }), start);

describe("oneTimeMessages", () => {
  it("points to the next era when the last Garage line is unlocked, not before or after", () => {
    const [first, second, last] = CONTENT.eras[0]!.lines.map((l) => l.id) as [string, string, string];
    const two = unlocked([first, second]);
    const three = unlocked([first, second, last]);
    expect(oneTimeMessages(start, two)).toEqual([]);
    expect(oneTimeMessages(two, three)).toEqual(["Next: the Workshop! Tap GARAGE to see it."]);
    expect(oneTimeMessages(three, three)).toEqual([]);
  });

  it("explains the letters after T in the first era that reaches them", () => {
    const era = CONTENT.eras.findIndex((e) => e.goal.cost >= 1e15);
    const earned = (eraIndex: number, coinsEarnedThisRun: number): GameState => ({ ...start, eraIndex, stats: { ...start.stats, coinsEarnedThisRun } });
    expect(oneTimeMessages(earned(era, 9e14), earned(era, 1e15))).toEqual(["New letters! After T comes aa: 1,000T = 1aa"]);
    expect(oneTimeMessages(earned(era, 1e15), earned(era, 2e15))).toEqual([]);
    expect(oneTimeMessages(earned(era + 1, 0), earned(era + 1, 1e20))).toEqual([]);
  });

  it("points to the raids when the second line of their era is unlocked", () => {
    const eraIndex = CONTENT.eras.findIndex((e) => e.id === CONTENT.raids.era);
    const inEra = (count: number): GameState =>
      CONTENT.eras[eraIndex]!.lines.slice(0, count).reduce((s, l) => withLineFields(s, l.id, { level: 1 }), { ...start, eraIndex, lines: createInitialState(1).lines });
    expect(oneTimeMessages(inEra(1), inEra(1))).toEqual([]);
    expect(oneTimeMessages(inEra(1), inEra(2))).toEqual(["New: raids! Tap RAID and open someone's safes."]);
    expect(oneTimeMessages(inEra(2), inEra(3))).toEqual([]);
  });

  it("says nothing about the era change itself", () => {
    expect(oneTimeMessages(unlocked(CONTENT.eras[0]!.lines.map((l) => l.id)), { ...start, eraIndex: 1, lines: {} })).toEqual([]);
  });
});

describe("depositLocks with the live levels", () => {
  it("names the era that opens each level, until that era is reached", () => {
    CONTENT.eras.forEach((_, eraIndex) => {
      const locks = depositLocks(eraIndex, 0);
      CONTENT.deposit.capLevels.forEach((level, i) => {
        const opensAt = CONTENT.eras.findIndex((e) => e.id === level.era);
        expect(locks[i]?.name ?? null).toBe(i > 0 && opensAt > eraIndex ? CONTENT.eras[opensAt]!.name : null);
      });
    });
  });
});
