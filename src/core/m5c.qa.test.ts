/** Independent checks of docs/milestones/M5c.md §3 (criteria 1-7), rules only. */
import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { buyLevels, buyShopItem, hireMechanic } from "./actions";
import { capsuleWorth, collectCapsule, getCapsule, sendCapsule } from "./capsule";
import { collectDeposit } from "./deposit";
import { changeEra, previewEraChange } from "./eraChange";
import { startState, typicalStart } from "./eraStart";
import { creditAway, noteWallClock, returnFromAway } from "./offline";
import { tick } from "./production";
import { parseSave, serializeSave } from "./save";
import { currentEra, type GameState } from "./state";
import { deepFreeze, ok } from "./testing";

const HOUR = 3600;
const T0 = 1_700_000_000_000;

function inEra(era: string, fields: Partial<GameState> = {}): GameState {
  const s = startState(5, typicalStart(era, CONTENT), CONTENT);
  const lines = Object.fromEntries(currentEra(s).lines.map((l, i) => [l.id, i < 3 ? { ...s.lines[l.id]!, level: 30, hasMechanic: true, repairing: true } : s.lines[l.id]!]));
  return { ...s, lines, ...fields };
}
const load = (raw: unknown): GameState => {
  const r = parseSave(JSON.stringify(raw));
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
const reload = (s: GameState): GameState => load(JSON.parse(serializeSave(s)));
const raw = (s: GameState) => JSON.parse(serializeSave(s)) as Record<string, unknown>;
const left = (s: GameState) => s.capsule!.secondsLeft;
const near = (a: number, b: number, rel = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(Math.max(Math.abs(a), Math.abs(b)) * rel);
/** Small deterministic random numbers. */
const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe("AC 1: where the capsule is open", () => {
  it("also in every later Galaxy, reached by real era changes", () => {
    let s = inEra("launchPad");
    expect(sendCapsule(s, 2)).toEqual({ ok: false, reason: "capsuleLocked" });
    for (let i = 0; i < 6; i++) {
      s = ok(changeEra({ ...s, coins: 1e250 }));
      expect(s.capsule).toBeNull();
      expect(getCapsule(s).open).toBe(true);
      // Even a run with one line at level 1 gets a reward.
      const { flights } = getCapsule(s);
      expect(flights.every((f) => f.pays > 0)).toBe(true);
      s = ok(sendCapsule(s, 8));
    }
    expect(s.lastEraRuns).toBe(4);
  });

  it("knows no other flights", () => {
    for (const h of [0, -2, 2.5, 6, Number.NaN, Number.POSITIVE_INFINITY]) expect(sendCapsule(inEra("orbit"), h)).toEqual({ ok: false, reason: "unknownId" });
  });
});

describe("AC 2 and 4: the fixed reward, once", () => {
  it.each([0, 1, 2])("flight %i pays what was shown, through purchases, Turbo, reloads and a second mechanic", (i) => {
    let s = inEra("galaxy", { coins: 1e200 });
    const shown = getCapsule(s).flights[i]!;
    s = ok(sendCapsule(deepFreeze(s), shown.hours));
    const [a, b] = currentEra(s).lines;
    s = ok(buyLevels(s, a!.id, 10));
    s = { ...s, lines: { ...s.lines, [b!.id]: { ...s.lines[b!.id]!, hasMechanic: false } } };
    s = ok(hireMechanic(s, b!.id));
    const item = currentEra(s).shop.find((x) => buyShopItem(s, x.id).ok)!;
    s = ok(buyShopItem(s, item.id));
    s = { ...s, turbo: { ...s.turbo, boostSeconds: 500 } };
    s = reload(tick(s, 1000));
    s = reload(creditAway(s, 100 * HOUR).state);
    expect(getCapsule(s).flight).toMatchObject({ pays: shown.pays, landed: true });
    const waiting = { ...s, coins: 0, stats: { ...s.stats, coinsEarnedThisRun: 0 } };
    const result = collectCapsule(deepFreeze(waiting));
    const got = ok(result);
    expect(got.coins).toBe(shown.pays);
    expect(got.stats.coinsEarnedThisRun).toBe(shown.pays);
    expect(got.deposit).toEqual(waiting.deposit);
    expect(result.ok && result.events).toEqual([{ type: "capsuleCollected", hours: shown.hours, pays: shown.pays }]);
    expect(collectCapsule(got).ok).toBe(false);
  });

  it("a Turbo boost while sending adds nothing", () => {
    const s = inEra("orbit");
    const boosted = { ...s, turbo: { ...s.turbo, boostSeconds: 30 } };
    expect(ok(sendCapsule(boosted, 2)).capsule).toEqual(ok(sendCapsule(s, 2)).capsule);
  });

  it("waits a year in pieces of 30 days and blocks every new flight", () => {
    let s = noteWallClock(ok(sendCapsule(inEra("orbit"), 2)), T0);
    const { pays } = s.capsule!;
    for (let d = 1; d <= 12; d++) s = reload(returnFromAway(s, T0 + d * 30 * 24 * HOUR * 1000).state);
    expect(s.capsule).toEqual({ flightSeconds: 2 * HOUR, secondsLeft: 0, pays });
    for (const h of [2, 4, 8]) expect(sendCapsule(s, h)).toEqual({ ok: false, reason: "capsuleAway" });
  });

  it("two taps in one frame send once and collect once", () => {
    const sent = ok(sendCapsule(inEra("orbit"), 2));
    expect(sendCapsule(sent, 2).ok).toBe(false);
    expect(collectCapsule(sent).ok).toBe(false);
    const again = ok(sendCapsule(ok(collectCapsule(creditAway(sent, 2 * HOUR).state)), 8));
    expect(collectCapsule(again).ok).toBe(false);
    expect(left(again)).toBe(8 * HOUR);
  });

  it("stays finite at the limit of the coins", () => {
    const s = inEra("galaxy", { coins: CONTENT.saveLimits.maxCoins, capsule: { flightSeconds: 7200, secondsLeft: 0, pays: CONTENT.saveLimits.maxCoins } });
    expect(ok(collectCapsule(s)).coins).toBe(CONTENT.saveLimits.maxCoins);
    expect(Number.isFinite(previewEraChange(s).carried)).toBe(true);
  });
});

describe("AC 3: one clock however time is split", () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])("odd pieces of play, short and long absences, boosts and reloads (%i)", (seed) => {
    const next = random(seed * 7919);
    let s = noteWallClock(ok(sendCapsule(inEra("orbit"), 8)), T0);
    const start = s.elapsedSeconds;
    let wall = T0;
    while (left(s) > 0) {
      const kind = Math.floor(next() * 4);
      const piece = [next() * 0.1, next() * 59, 60 + next() * 900, 1 / 3][kind]!;
      const before = left(s);
      if (kind === 0 || kind === 3) {
        if (next() < 0.2) s = { ...s, turbo: { ...s.turbo, boostSeconds: piece / 2 } };
        s = tick(s, piece);
        wall += piece * 1000;
        s = noteWallClock(s, wall);
      } else {
        wall += piece * 1000;
        s = returnFromAway(s, wall).state;
      }
      if (next() < 0.3) s = reload(s);
      const flown = s.elapsedSeconds - start;
      if (left(s) > 0) {
        expect(left(s)).toBeLessThan(before);
        expect(Math.abs(left(s) - (8 * HOUR - flown))).toBeLessThan(0.001);
      } else expect(flown).toBeGreaterThan(8 * HOUR - 0.001);
    }
  });

  it("lands at 7200 s, not 1 ms before", () => {
    const s = noteWallClock(ok(sendCapsule(inEra("orbit"), 2)), T0);
    expect(left(returnFromAway(s, T0 + 2 * HOUR * 1000 - 1).state)).toBeGreaterThan(0);
    expect(left(returnFromAway(s, T0 + 2 * HOUR * 1000).state)).toBe(0);
  });

  it("no moving of the clock to and fro beats the highest time it ever showed", () => {
    const next = random(4242);
    for (let round = 0; round < 50; round++) {
      let s = noteWallClock(ok(sendCapsule(inEra("orbit"), 8)), T0);
      let highest = T0;
      for (let i = 0; i < 30; i++) {
        // At most 23 h back, inside the 24 h that the game remembers.
        const wall = T0 + next() * 23 * HOUR * 1000 * (round % 2 ? 1 : 0.2);
        highest = Math.max(highest, wall);
        s = next() < 0.5 ? returnFromAway(s, wall).state : reload(returnFromAway(s, wall).state);
        expect(8 * HOUR - left(s)).toBeLessThanOrEqual((highest - T0) / 1000 + 0.001);
      }
    }
  });
});

describe("AC 6: the era change", () => {
  const rich = (era: string, runs = 0) => {
    const s = inEra(era, { lastEraRuns: runs });
    const { cost } = previewEraChange(s);
    return { ...s, coins: cost * 1.0000001, stats: { ...s.stats, coinsEarnedThisRun: cost * 1.1 } };
  };

  it.each([["orbit", 0], ["galaxy", 0], ["galaxy", 1], ["galaxy", 7]] as const)("%s, %i finished runs: sent just before, half way, landed, collected", (era, runs) => {
    const s = rich(era, runs);
    for (const hours of [2, 4, 8]) {
      const sent = ok(sendCapsule(s, hours));
      const { pays } = sent.capsule!;
      expect(ok(changeEra(sent))).toEqual(ok(changeEra(s)));
      for (const part of [0, 0.001, 0.25, 0.5, 0.999, 1]) {
        const flying = { ...sent, capsule: { ...sent.capsule!, secondsLeft: hours * HOUR * (1 - part) }, deposit: { ...sent.deposit, amount: pays / 3 } };
        near(capsuleWorth(flying), pays * part, 1e-9);
        // The same as money put into the coins by hand.
        const byHand = { ...s, coins: s.coins + pays / 3 + pays * part, stats: { ...s.stats, coinsEarnedThisRun: s.stats.coinsEarnedThisRun + pays / 3 + pays * part } };
        const shown = previewEraChange(flying);
        expect(shown.blueprints).toBe(previewEraChange(byHand).blueprints);
        near(shown.leftover, previewEraChange(byHand).leftover, 1e-6);
        const result = changeEra(flying);
        expect(ok(result)).toMatchObject({ capsule: null, coins: shown.carried, blueprints: shown.blueprintsAfter });
        expect(ok(result).stats.coinsEarnedThisRun).toBe(0);
        expect(collectCapsule(ok(result)).ok).toBe(false);
        if (part === 1) {
          const first = ok(collectDeposit(ok(collectCapsule(flying))));
          expect(previewEraChange(first).blueprints).toBe(shown.blueprints);
          near(previewEraChange(first).carried, shown.carried, 1e-6);
        }
      }
    }
  });

  it("a capsule doesn't pay the goal, and a refused change keeps it", () => {
    const s = inEra("orbit", { coins: 0 });
    const { cost } = previewEraChange(s);
    const landed = { ...s, capsule: { flightSeconds: 7200, secondsLeft: 0, pays: cost * 2 } };
    expect(previewEraChange(landed).canChange).toBe(false);
    expect(changeEra(landed)).toEqual({ ok: false, reason: "notEnoughCoins" });
    expect(ok(collectCapsule(landed)).coins).toBe(cost * 2);
  });
});

describe("AC 5 and 7: saves", () => {
  it("every moment of a flight comes back the same", () => {
    let s = ok(sendCapsule(inEra("galaxy", { lastEraRuns: 3 }), 4));
    for (let i = 0; i < 40; i++) {
      expect(reload(s)).toEqual(s);
      s = tick(s, 401.7);
    }
    expect(left(s)).toBe(0);
  });

  it("every version 7 save keeps everything, even with a stray capsule field", () => {
    for (const era of CONTENT.eras) {
      const s = { ...inEra(era.id), coins: 123.5, deposit: { amount: 7, filledSeconds: 70, capLevel: 1 } };
      const { capsule: _c, ...v7 } = raw(s);
      for (const extra of [{}, { capsule: "junk" }]) expect(load({ ...v7, ...extra, saveVersion: 7 })).toEqual({ ...s, capsule: null });
    }
  });

  it("edited numbers never give an impossible capsule or stop the game", () => {
    const base = raw(inEra("orbit"));
    const odd = [-1e308, -1, -0, 0, 5e-324, 1e-7, 1, 7200, 28800, 28801, 1e308];
    for (const flightSeconds of odd)
      for (const secondsLeft of odd)
        for (const pays of odd) {
          const s = load({ ...base, capsule: { flightSeconds, secondsLeft, pays } });
          expect(reload(s)).toEqual(s);
          if (s.capsule) {
            expect(s.capsule.flightSeconds).toBeLessThanOrEqual(8 * HOUR);
            expect(left(s)).toBeGreaterThanOrEqual(0);
            expect(left(s)).toBeLessThanOrEqual(s.capsule.flightSeconds);
            expect(capsuleWorth(s)).toBeGreaterThanOrEqual(0);
            expect(capsuleWorth(s)).toBeLessThanOrEqual(s.capsule.pays);
          }
          const later = tick(s, 9 * HOUR);
          expect(later.capsule === null || left(later) === 0).toBe(true);
          expect(Number.isFinite(previewEraChange(later).carried)).toBe(true);
        }
  });
});
