import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { tapLine } from "./actions";
import { changeEra } from "./eraChange";
import { startState, typicalStart } from "./eraStart";
import { creditAway } from "./offline";
import { tick } from "./production";
import { startRaid } from "./raid";
import { parseSave, serializeSave } from "./save";
import type { GameState } from "./state";
import { ok } from "./testing";
import { TURBO_CARDS, getTurbo, pickTurboCard } from "./turbo";

const FULL = CONTENT.turbo.tapsToFill;
const inEra = (era: string, seed = 1): GameState => startState(seed, typicalStart(era, CONTENT), CONTENT);
const charged = (s: GameState, charge = FULL - 0.5): GameState => ({ ...s, turbo: { ...s.turbo, charge } });
/** A Factory whose meter has just become full. */
const full = (seed = 1) => tick(charged(inEra("factory", seed)), 10);
const reload = (s: GameState): GameState => {
  const loaded = parseSave(serializeSave(s));
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.state;
};

describe("the draw of Turbo cards (M5b §3)", () => {
  it("offers 3 different cards, each card equally often (AC 7)", () => {
    const times = Object.fromEntries(TURBO_CARDS.map((c) => [c, 0]));
    const runs = 4000;
    for (let seed = 0; seed < runs; seed++) {
      const { cards } = full(seed * 7919).turbo;
      expect(new Set(cards).size).toBe(3);
      for (const card of cards) times[card]!++;
    }
    for (const card of TURBO_CARDS) expect(Math.abs(times[card]! / runs - 0.75), card).toBeLessThan(0.03);
  });

  it("draws when the meter gets full, by time or by a tap, and nothing before (AC 7)", () => {
    const before = charged(inEra("factory"));
    expect(getTurbo(before).cards).toEqual([]);
    const line = CONTENT.eras[before.eraIndex]!.lines[0]!.id;
    const tapped = ok(tapLine(before, line));
    expect(tapped.turbo.cards).toHaveLength(3);
    expect(tapped.turbo.cards).toEqual(tick(before, 10).turbo.cards);
  });

  it("never draws again: not by waiting, being away, reloading, raiding or moving on (AC 7)", () => {
    const s = full(5);
    const { cards } = s.turbo;
    let later = reload(tick(reload(s), 5000));
    later = reload(creditAway(later, 100_000).state);
    later = ok(startRaid(later, "safe"));
    expect(reload(later).turbo.cards).toEqual(cards);
    const moved = ok(changeEra({ ...s, coins: CONTENT.eras[s.eraIndex]!.goal.cost }));
    expect(reload(moved).turbo.cards).toEqual(cards);
    // Losing the last seconds before the draw brings the same draw.
    expect(tick(reload(charged(inEra("factory", 5))), 10).turbo.cards).toEqual(cards);
  });

  it("gives only cards on offer, then starts empty again", () => {
    const s = full(3);
    const missing = TURBO_CARDS.find((c) => !s.turbo.cards.includes(c))!;
    expect(pickTurboCard(s, missing)).toEqual({ ok: false, reason: "cardUnavailable" });
    const after = ok(pickTurboCard(s, s.turbo.cards[0]!));
    expect(after.turbo.cards).toEqual([]);
    expect(pickTurboCard(after, s.turbo.cards[1]!)).toEqual({ ok: false, reason: "turboNotFull" });
  });

  it("doesn't draw what can't be used", () => {
    for (let seed = 0; seed < 50; seed++) {
      const s = charged(inEra("factory", seed));
      const onSale = { ...s, turbo: { ...s.turbo, sale: { savingLeft: 5, secondsLeft: 9, started: false } } };
      expect(tick(onSale, 10).turbo.cards).toEqual(["boost", "bag", "energy"]);
      const { maxWithRewards } = CONTENT.raids.energy;
      expect(tick({ ...s, energy: { amount: maxWithRewards, refillSeconds: 0 } }, 10).turbo.cards).toEqual(["boost", "bag", "sale"]);
    }
  });

  it("the energy card gives exactly 1, also above 10, never above 50 (AC 8)", () => {
    const withEnergy = (amount: number) => {
      const s = full();
      return { ...s, energy: { amount, refillSeconds: amount < 10 ? 300 : 0 }, turbo: { ...s.turbo, cards: ["energy" as const] } };
    };
    const after = (amount: number) => ok(pickTurboCard(withEnergy(amount), "energy")).energy;
    expect(after(3)).toEqual({ amount: 4, refillSeconds: 300 });
    expect(after(9)).toEqual({ amount: 10, refillSeconds: 0 });
    expect(after(10)).toEqual({ amount: 11, refillSeconds: 0 });
    expect(after(49).amount).toBe(50);
    expect(pickTurboCard(withEnergy(50), "energy")).toEqual({ ok: false, reason: "cardUnavailable" });
  });

  it("loads version 6 saves: everything kept, and a full meter gets its draw (AC 9)", () => {
    for (const charge of [12, FULL]) {
      const s = ok(startRaid(charged(inEra("factory", 9), charge), "bold"));
      const { cards: _cards, ...turbo } = s.turbo;
      const loaded = parseSave(JSON.stringify({ ...s, saveVersion: 6, turbo }));
      if (!loaded.ok) throw new Error(loaded.error);
      const { state } = loaded;
      expect(state).toEqual({ ...s, rngState: state.rngState, turbo: { ...s.turbo, cards: state.turbo.cards } });
      expect(state.turbo.cards).toHaveLength(charge === FULL ? 3 : 0);
      expect(reload(state)).toEqual(state);
    }
  });

  it("replaces an edited offer by a real draw, and refuses a broken one", () => {
    const s = full();
    const load = (cards: unknown) => parseSave(JSON.stringify({ ...s, turbo: { ...s.turbo, cards } }));
    for (const cards of [[], ["bag", "bag"], [...TURBO_CARDS]]) {
      const loaded = load(cards);
      expect(loaded.ok && new Set(loaded.state.turbo.cards).size).toBe(3);
    }
    for (const cards of [null, "bag", ["jackpot"], [1], undefined]) expect(load(cards).ok).toBe(false);
    const notFull = parseSave(JSON.stringify({ ...s, turbo: { ...s.turbo, charge: 5 } }));
    expect(notFull.ok && notFull.state.turbo.cards).toEqual([]);
  });
});

describe("the growing cast (M5b §2.1)", () => {
  it("4 in the Workshop, 2 more in each later era, each raided equally often (AC 6)", () => {
    const counts = ["workshop", "factory", "launchPad", "orbit", "galaxy"].map((era) => {
      const times = new Map<string, number>();
      const runs = 3000;
      for (let seed = 0; seed < runs; seed++) {
        const { targetId } = ok(startRaid(inEra(era, seed * 104_729), "safe")).raid!;
        times.set(targetId, (times.get(targetId) ?? 0) + 1);
      }
      for (const n of times.values()) expect(Math.abs((n * times.size) / runs - 1)).toBeLessThan(0.25);
      return times.size;
    });
    expect(counts).toEqual([4, 6, 8, 10, 12]);
  });
});
