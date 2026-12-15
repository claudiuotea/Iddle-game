/** Independent checks of docs/milestones/M5b.md §6. Expected values come from the plan or from the M5a code (ce81911). */
import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { buyShopItem, hireMechanic, tapLine, unlockLine, type ActionResult } from "./actions";
import { changeEra } from "./eraChange";
import { startState, typicalStart } from "./eraStart";
import { returnFromAway } from "./offline";
import { tick } from "./production";
import { openSafe, raidLootCap, startRaid, stopRaid } from "./raid";
import { parseSave, serializeSave } from "./save";
import type { GameState } from "./state";
import { ok } from "./testing";
import { getTurbo, pickTurboCard, type TurboCard } from "./turbo";

const RAID_ERAS = ["workshop", "factory", "launchPad", "orbit", "galaxy"];
const CARDS: TurboCard[] = ["boost", "bag", "sale", "energy"];
const inEra = (era: string, seed: number): GameState => startState(seed, typicalStart(era, CONTENT), CONTENT);
const withTurbo = (s: GameState, turbo: Partial<GameState["turbo"]>): GameState => ({ ...s, turbo: { ...s.turbo, ...turbo } });
const load = (json: string): GameState => {
  const r = parseSave(json);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
const reload = (s: GameState): GameState => load(serializeSave(s));
const seedOf = (i: number): number => Math.imul(i + 1, 2654435761) >>> 0;
const fill = (s: GameState): GameState => tick(withTurbo(s, { charge: 49.9, restSeconds: 0 }), 5);

/** Pearson's statistic against equal shares. */
const chiSquare = (counts: number[]): number => {
  const expected = counts.reduce((a, b) => a + b, 0) / counts.length;
  return counts.reduce((sum, n) => sum + (n - expected) ** 2 / expected, 0);
};

/** The raid levels of M5a (ce81911). M6a changed the costs and the safes, so the checksums run on these. */
const M5A_CONTENT: typeof CONTENT = {
  ...CONTENT,
  raids: {
    ...CONTENT.raids,
    levels: [
      { id: "safe", name: "Safe", energy: 1, safes: [{ safe: { kind: "coins", units: 2.5 }, count: 6 }, { safe: { kind: "empty" }, count: 3 }] },
      {
        id: "bold",
        name: "Bold",
        energy: 2,
        safes: [
          { safe: { kind: "coins", units: 7 }, count: 3 },
          { safe: { kind: "coins", units: 3 }, count: 3 },
          { safe: { kind: "energy", energy: 2 }, count: 1 },
          { safe: { kind: "empty" }, count: 1 },
          { safe: { kind: "alarm" }, count: 1 },
        ],
      },
      CONTENT.raids.levels[2]!,
    ],
  },
};

describe("AC 1: raids pay what they paid in M5a", () => {
  // Checksums of 2,000 raids per level (5 eras, 400 seeds, 1 to 3 picks), made by running this loop with the code of ce81911,
  // on the M5a levels.
  it.each([
    ["safe", 263827491],
    ["bold", 879943164],
    ["reckless", 1322265370],
  ])("%s", (level, expected) => {
    let hash = 0x811c9dc5;
    const add = (x: string) => {
      for (let i = 0; i < x.length; i++) hash = Math.imul(hash ^ x.charCodeAt(i), 0x01000193) >>> 0;
    };
    for (const era of RAID_ERAS) {
      for (let i = 0; i < 400; i++) {
        let s: GameState = { ...inEra(era, seedOf(i)), energy: { amount: 3 + (i % 48), refillSeconds: 0 } };
        let r: ActionResult = startRaid(s, level, 1, M5A_CONTENT);
        s = ok(r);
        const picks = [i % 9, (i * 5 + 1) % 9, (i * 7 + 2) % 9].filter((p, k, all) => all.indexOf(p) === k).slice(0, 1 + (i % 3));
        for (const p of picks) if (s.raid) s = ok((r = openSafe(s, p, M5A_CONTENT)));
        if (s.raid) s = ok((r = stopRaid(s, M5A_CONTENT)));
        const e = r.ok ? r.events.at(-1) : undefined;
        if (e?.type !== "raidEnded") throw new Error("the raid didn't end");
        add(JSON.stringify([era, i, e.outcome, e.coins, e.units, e.energy, s.coins, s.energy.amount, s.rngState, s.stats.coinsEarnedThisRun]));
      }
    }
    expect(hash).toBe(expected);
  });
});

describe("AC 6: who is raided", () => {
  it("only the reached eras, equally often, in one long game that also draws Turbo cards", () => {
    RAID_ERAS.forEach((era, e) => {
      const times = new Map<string, number>();
      let s = inEra(era, 4242);
      const raids = 6000;
      for (let i = 0; i < raids; i++) {
        s = ok(startRaid({ ...s, energy: { amount: 10, refillSeconds: 0 } }, ["safe", "bold", "reckless"][i % 3]!));
        times.set(s.raid!.targetId, (times.get(s.raid!.targetId) ?? 0) + 1);
        s = { ...s, raid: null };
        if (era !== "workshop" && i % 4 === 0) s = fill(s);
      }
      const allowed = CONTENT.raids.targets.filter((t) => RAID_ERAS.indexOf(t.era) <= e).map((t) => t.id);
      expect(allowed).toHaveLength(4 + 2 * e);
      expect([...times.keys()].sort()).toEqual([...allowed].sort());
      // Far above the 0.1% limit for 11 degrees of freedom (31.3) only if it is really uneven.
      expect(chiSquare([...times.values()]), era).toBeLessThan(35);
    });
  });
});

describe("AC 7: the draw", () => {
  it("each card is left out equally often, also in one long game, whatever was left out before", () => {
    let s = inEra("factory", 99);
    const pairs = new Map<string, number>();
    let last = "";
    for (let i = 0; i < 16_000; i++) {
      s = fill(withTurbo(s, { sale: null, boostSeconds: 0 }));
      expect(new Set(s.turbo.cards).size).toBe(3);
      const missing = CARDS.find((c) => !s.turbo.cards.includes(c))!;
      if (last) pairs.set(`${last}>${missing}`, (pairs.get(`${last}>${missing}`) ?? 0) + 1);
      last = missing;
      s = withTurbo(s, { charge: 0, cards: [] });
    }
    expect(pairs.size).toBe(16);
    expect(chiSquare([...pairs.values()])).toBeLessThan(45); // 15 degrees of freedom, 0.01%: 44.3
  });

  it("no mix of reloads, time away, raids, purchases, taps and era changes changes the offer or gives a second card", () => {
    for (let seed = 0; seed < 40; seed++) {
      let s = fill({ ...inEra("factory", seedOf(seed)), coins: 1e30, energy: { amount: 50 - (seed % 3), refillSeconds: 0 } });
      const offer = s.turbo.cards;
      let wall = 1_700_000_000_000;
      let random = seed;
      const attempts: ((s: GameState) => GameState)[] = [
        reload,
        (x) => tick(x, 400),
        (x) => returnFromAway(x, (wall += 30_000)).state,
        (x) => returnFromAway(x, (wall += 40 * 3_600_000)).state,
        (x) => returnFromAway(x, wall - 5_000_000).state,
        ...["safe", "bold", "reckless"].map((l) => (x: GameState) => attempt(x, (y) => startRaid(y, l))),
        ...[0, 4, 8].map((p) => (x: GameState) => attempt(x, (y) => openSafe(y, p))),
        (x) => attempt(x, stopRaid),
        (x) => attempt({ ...x, coins: 1e60 }, changeEra),
        (x) => era(x).lines.reduce((y, l) => attempt(attempt(attempt(y, (z) => unlockLine(z, l.id)), (z) => tapLine(z, l.id)), (z) => hireMechanic(z, l.id)), x),
        (x) => era(x).shop.reduce((y, i) => attempt(y, (z) => buyShopItem(z, i.id)), x),
        // A card that isn't offered.
        (x) => CARDS.filter((c) => !offer.includes(c)).reduce((y, c) => attempt(y, (z) => pickTurboCard(z, c)), x),
      ];
      for (let step = 0; step < 60; step++) {
        random = Math.imul(random + 1, 1103515245) >>> 0;
        s = attempts[(random >>> 8) % attempts.length]!(s);
        expect(s.turbo.cards).toEqual(offer);
        expect(s.turbo.charge).toBe(50);
      }
      const card = offer.find((c) => c === "boost" || c === "bag")!;
      let after = ok(pickTurboCard(s, card));
      for (const c of CARDS) {
        expect(pickTurboCard(after, c).ok).toBe(false);
        expect(pickTurboCard(reload(after), c).ok).toBe(false);
      }
      // The rest of 20 minutes and the filling can't be jumped over by reloading or being away.
      after = reload(returnFromAway(after, wall + 50 * 3_600_000).state);
      expect(after.turbo).toMatchObject({ charge: 0, cards: [] });
    }
  });

  it("a sale that can't be used isn't drawn; the other three are offered", () => {
    const s = inEra("factory", 5);
    const e = era(s);
    const lines = Object.fromEntries(e.lines.map((l) => [l.id, { ...s.lines[l.id]!, level: 30, hasMechanic: true, repairing: true }]));
    const complete = { ...s, lines, shopOwned: e.shop.map((i) => i.id) };
    for (const state of [complete, withTurbo(s, { sale: { savingLeft: 1e9, secondsLeft: 30, started: false } })]) {
      for (let i = 0; i < 100; i++) expect([...fill({ ...state, rngState: seedOf(i) }).turbo.cards].sort()).toEqual(["bag", "boost", "energy"]);
    }
  });

  it("an offered card that became useless is refused without costing the meter", () => {
    const s = withTurbo(fill(inEra("factory", 1)), { cards: ["bag", "sale", "energy"] });
    const maxed = { ...s, energy: { amount: 50, refillSeconds: 0 } };
    expect(pickTurboCard(maxed, "energy")).toEqual({ ok: false, reason: "cardUnavailable" });
    expect(reload(maxed).turbo.cards).toEqual(["bag", "sale", "energy"]);
    expect(getTurbo(maxed).energy.available).toBe(false);
  });
});

describe("AC 8: the energy card", () => {
  it.each(Array.from({ length: 50 }, (_, n) => n))("gives exactly 1 at %i energy", (amount) => {
    const refillSeconds = amount < 10 ? 1199 : 0;
    const s = withTurbo({ ...inEra("factory", 3), energy: { amount, refillSeconds } }, { charge: 50, cards: ["boost", "bag", "energy"] });
    const after = ok(pickTurboCard(s, "energy"));
    expect(after.energy).toEqual({ amount: amount + 1, refillSeconds: amount + 1 < 10 ? 1199 : 0 });
    expect(after.coins).toBe(s.coins);
    expect(after.turbo).toEqual({ charge: 0, cards: [], restSeconds: 1200, boostSeconds: 0, sale: null });
    // Above 10 the refill doesn't go on.
    expect(tick(after, 1200).energy.amount).toBe(amount + 1 < 10 ? amount + 2 : amount + 1);
  });
});

describe("AC 9: version 6 saves", () => {
  // Written by the code of ce81911: a Factory with a full Turbo, a running sale and boost, 35 energy and an open Bold raid.
  const V6 =
    '{"saveVersion":6,"rngState":3599190506,"elapsedSeconds":0,"coins":123456789.5,"eraIndex":2,"blueprints":7,"lastEraRuns":0,"lines":{"bus":{"level":1,"hasMechanic":false,"repairing":false,"progress":0,"repairsCompleted":0},"truck":{"level":0,"hasMechanic":false,"repairing":false,"progress":0,"repairsCompleted":0},"excavator":{"level":0,"hasMechanic":false,"repairing":false,"progress":0,"repairsCompleted":0}},"shopOwned":[],"recentTapTimes":[],"stats":{"coinsEarnedThisRun":0,"totalTaps":0},"deposit":{"amount":0,"filledSeconds":0,"capLevel":2},"wallClock":{"lastSeenMs":null,"firstSeenMs":null},"help":{"stuckSeconds":0,"pauseSeconds":0,"order":null},"turbo":{"charge":50,"restSeconds":0,"boostSeconds":61.25,"sale":{"savingLeft":99.5,"secondsLeft":20.25,"started":true}},"energy":{"amount":35,"refillSeconds":0},"raid":{"levelId":"bold","targetId":"rex","unit":8910000000,"safes":[{"kind":"energy","energy":2},{"kind":"coins","units":7},{"kind":"coins","units":3},{"kind":"alarm"},{"kind":"empty"},{"kind":"coins","units":7},{"kind":"coins","units":3},{"kind":"coins","units":7},{"kind":"coins","units":3}],"seed":77,"opened":[0]}}';

  it("keeps everything, gets its draw once, and the raid pays on", () => {
    const old = JSON.parse(V6) as GameState;
    const s = load(V6);
    // The sale runs, so it isn't drawn and the offer is certain.
    expect(s).toEqual({
      ...old,
      saveVersion: 11,
      capsule: null,
      raid: { ...old.raid!, stake: 1, kind: "normal", maxCoins: raidLootCap(old) },
      raidRestSeconds: 0,
      turbo: { ...old.turbo, cards: ["boost", "bag", "energy"] },
      defense: { shields: 0, countedSeconds: 0, damagedLineId: null, log: [], nextLogId: 1, absence: null, theft: null },
      daily: { day: null, daysPlayed: 0, lastStreakSeconds: null, giftClaimed: false, missions: [], allDonePaid: false, visitGifts: 0, lastGiftSeconds: null, visitSeconds: 0, returnedSinceGift: false, streak: { count: 0, best: 0, perks: [], winBack: null } },
      review: { asks: 0, lastAskDay: null, lastLossSeconds: null },
    });
    expect(load(V6)).toEqual(s);
    expect(reload(s)).toEqual(s);
    const end = ok(openSafe(ok(openSafe(s, 1)), 2));
    expect(end.raid).toBeNull();
    expect(end.coins).toBe(123456789.5 + 10 * 8_910_000_000);
    expect(end.energy.amount).toBe(37);
  });

  it("a raid against any of the six old targets stays with that target, also in an era before theirs", () => {
    for (const targetId of ["rex", "bolt", "diesel", "wrench", "piston", "chrome"]) {
      const old = JSON.parse(V6) as GameState;
      const raid = { ...old.raid!, targetId };
      const first = CONTENT.eras.find((e) => e.id === "workshop")!.lines;
      const lines = Object.fromEntries(first.map((l, i) => [l.id, { level: i === 0 ? 5 : 0, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 0 }]));
      const s = load(JSON.stringify({ ...old, eraIndex: 1, lines, raid: { ...raid, unit: 1 } }));
      expect(s.raid).toEqual({ ...raid, unit: 1, stake: 1, kind: "normal", maxCoins: raidLootCap({ eraIndex: 1, lastEraRuns: 0 }) });
    }
  });

  it("a full meter without a sale gets 3 different cards, the same on every load", () => {
    const old = JSON.parse(V6) as GameState;
    const left = new Map<string, number>();
    for (let i = 0; i < 4000; i++) {
      const json = JSON.stringify({ ...old, rngState: seedOf(i), turbo: { ...old.turbo, sale: null } });
      const { cards } = load(json).turbo;
      expect(new Set(cards).size).toBe(3);
      if (i < 50) expect(load(json).turbo.cards).toEqual(cards);
      const missing = CARDS.find((c) => !cards.includes(c))!;
      left.set(missing, (left.get(missing) ?? 0) + 1);
    }
    expect(left.size).toBe(4);
    expect(chiSquare([...left.values()])).toBeLessThan(21.1); // 3 degrees of freedom, 0.01%
  });
});

function era(s: GameState) {
  return CONTENT.eras[s.eraIndex]!;
}

/** The state after an action, or the same state if it was refused. */
function attempt(s: GameState, action: (s: GameState) => ActionResult): GameState {
  const r = action(s);
  return r.ok ? r.state : s;
}
