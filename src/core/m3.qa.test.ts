/**
 * QA tests for M3 (rounded prices, purchases, time away, tuned content), written from docs/milestones/M3.md §7 and
 * docs/GDD.md, independent of the implementer's tests. Most of them run on the LIVE content on purpose: the rules must
 * hold for the numbers players get, not only for the frozen test numbers. None depends on a particular tuned value.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTENT, type Content } from "../content";
import { CONTENT as FIXTURE } from "../content/fixture";
import { formatMoney } from "../game/format";
import { buyLevels, levelCost, maxAffordableLevels, mechanicCost, shopItemCost, tapLine, unlockCost } from "./actions";
import { collectDeposit, depositCapCost } from "./deposit";
import { creditAway, returnFromAway } from "./offline";
import { roundPrice } from "./price";
import { incomePerSecond, tick } from "./production";
import { applyPurchase, purchaseOptions } from "./purchases";
import { createRng } from "./rng";
import { parseSave, serializeSave } from "./save";
import { SAVE_VERSION, createInitialState, type GameState } from "./state";
import { deepFreeze, ok, withLineFields } from "./testing";
import { getGarageView, type BuyAmount } from "./view";

const ERA = CONTENT.eras[0]!;
const CONTENTS: [string, Content][] = [
  ["live", CONTENT],
  ["fixture", FIXTURE],
];

/** The largest number below n. */
const justBelow = (n: number): number => n - Math.max(Number.EPSILON, n * 2 ** -52);
const fresh = (): GameState => createInitialState(1);
const withCoins = (s: GameState, coins: number): GameState => ({ ...s, coins });

describe("AC 1: roundPrice against integer arithmetic", () => {
  it("is right for every whole price from 0 to 300,000 and around every later step up to 1e15", () => {
    const reference = (n: number): number => {
      if (n < 1000) return n;
      const step = 10n ** BigInt(String(n).length - 3);
      return Number(((BigInt(n) + step - 1n) / step) * step);
    };
    for (let n = 0; n <= 300_000; n++) if (roundPrice(n) !== reference(n)) expect([n, roundPrice(n)]).toEqual([n, reference(n)]);
    for (let exponent = 5; exponent <= 12; exponent++) {
      for (let digits = 100; digits < 1000; digits++) {
        const p = digits * 10 ** exponent;
        if (p > Number.MAX_SAFE_INTEGER / 10) break;
        expect(roundPrice(p)).toBe(p);
        // A dollar more is the next step (as long as a dollar is more than float noise at this size).
        if (p <= 1e10) expect(roundPrice(p + 1)).toBe((digits + 1) * 10 ** exponent);
      }
    }
  });
});

describe.each(CONTENTS)("AC 3-7 on the %s content", (_name, content) => {
  const era = content.eras[0]!;
  const at = (lineId: string, level: number) => withLineFields(fresh(), lineId, { level });

  it("every line, level 1 to 150: the shown price buys with exactly that much, and fails one float step below", () => {
    for (const { id } of era.lines) {
      for (let level = 1; level <= 150; level++) {
        for (const count of [1, 10]) {
          const s = at(id, level);
          const cost = levelCost(s, id, count, content);
          expect(formatMoney(cost, "up")).toBe(formatMoney(cost, "down"));
          expect(ok(buyLevels(withCoins(s, cost), id, count, content)).coins).toBe(0);
          expect(buyLevels(withCoins(s, justBelow(cost)), id, count, content)).toEqual({ ok: false, reason: "notEnoughCoins" });
        }
      }
    }
  });

  it("level prices never fall with the level, and x10 is within 1% above ten singles (AC 6)", () => {
    for (const { id } of era.lines) {
      const singles = Array.from({ length: 310 }, (_, i) => levelCost(at(id, i + 1), id, 1, content));
      for (let i = 1; i < singles.length; i++) expect(singles[i]!).toBeGreaterThanOrEqual(singles[i - 1]!);
      for (let level = 1; level <= 300; level++) {
        const sum = singles.slice(level - 1, level + 9).reduce((a, b) => a + b, 0);
        expect(levelCost(at(id, level), id, 10, content)).toBeLessThanOrEqual(sum * 1.01);
      }
    }
  });

  it("Max with exactly the price of n levels buys those n; one float step less buys fewer (AC 5)", () => {
    for (const { id } of era.lines) {
      for (const level of [1, 4, 9, 24, 49, 99, 199]) {
        for (let n = 1; n <= 40; n++) {
          const s = at(id, level);
          const cost = levelCost(s, id, n, content);
          // Rounding can give n and n + 1 levels the same price; then Max takes the larger.
          const max = maxAffordableLevels(withCoins(s, cost), id, content);
          expect(max).toBeGreaterThanOrEqual(n);
          expect(levelCost(s, id, max, content)).toBe(cost);
          expect(maxAffordableLevels(withCoins(s, justBelow(cost)), id, content)).toBeLessThan(n);
        }
      }
    }
  });

  it("with zero, huge, or overflowing numbers nothing is bought for free and nothing hangs", () => {
    const s = at("bicycle", 1);
    expect(purchaseOptions(withCoins(fresh(), 0), content).filter((o) => o.affordable)).toEqual([]);
    const n = maxAffordableLevels(withCoins(s, 1e300), "bicycle", content);
    const after = ok(buyLevels(withCoins(s, 1e300), "bicycle", n, content));
    expect(after.coins).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(after.coins)).toBe(true);
    const top = at("bicycle", content.saveLimits.maxLineLevel);
    expect(maxAffordableLevels(withCoins(top, 1e300), "bicycle", content)).toBe(0);
    expect(getGarageView(withCoins(top, 1e300), "max", content).lines[0]!.canBuyLevel).toBe(false);
  });

  it("a whole game of x1, x10 and Max purchases: view = option = event = coins taken, at every step (AC 4, 7)", () => {
    const rng = createRng(33);
    const kinds = new Set<string>();
    for (let game = 0; game < 6; game++) {
      let s = createInitialState(game, content);
      for (let step = 0; step < 900; step++) {
        for (const l of era.lines) {
          const tapped = tapLine(s, l.id, content);
          if (tapped.ok) s = tapped.state;
        }
        // Waits grow with the game, so it reaches all of the shop within the test.
        s = tick(s, rng.next() * (step < 300 ? 5 : 60), content);
        const amount = ([1, 10, "max"] as BuyAmount[])[rng.int(0, 2)]!;
        const view = getGarageView(s, amount, content);
        const options = purchaseOptions(s, content).filter((o) => o.affordable);
        if (options.length === 0) continue;
        const picked = options[rng.int(0, options.length - 1)]!;
        const line = "lineId" in picked ? view.lines.find((l) => l.id === picked.lineId)! : null;
        const option = picked.kind === "levels" ? { ...picked, count: line!.levelCount } : picked;
        const item = option.kind === "shopItem" ? view.shop.find((i) => i.id === option.itemId)! : null;
        const shown =
          option.kind === "levels"
            ? { cost: line!.levelCost, can: line!.canBuyLevel }
            : option.kind === "unlockLine"
              ? { cost: line!.unlockCost, can: line!.canUnlock }
              : option.kind === "mechanic"
                ? { cost: line!.mechanicCost, can: line!.canHireMechanic }
                : option.kind === "depositCap"
                  ? { cost: view.deposit.nextCapCost!, can: view.deposit.canUpgrade }
                  : { cost: item!.cost, can: item!.canBuy };
        const result = applyPurchase(deepFreeze(s), option, content);
        expect(result.ok).toBe(shown.can);
        if (!result.ok) continue;
        expect(result.state.coins).toBe(s.coins - shown.cost);
        expect(result.events).toHaveLength(1);
        expect(result.events[0]).toMatchObject({ cost: shown.cost });
        kinds.add(option.kind);
        s = result.state;
      }
    }
    expect([...kinds].sort()).toEqual(["depositCap", "levels", "mechanic", "shopItem", "unlockLine"]);
  });

  it("buying the same one-time thing twice in a row charges once", () => {
    let s = withCoins(withLineFields(fresh(), "bicycle", { level: 5 }), 1e12);
    for (const option of purchaseOptions(s, content)) {
      if (option.kind === "levels" || option.kind === "depositCap") continue;
      const once = ok(applyPurchase(s, option, content));
      expect(applyPurchase(once, option, content)).toEqual({ ok: false, reason: "alreadyOwned" });
      s = once;
    }
  });
});

describe("AC 8-9: time away on the live content", () => {
  const working = (): GameState => {
    let s = fresh();
    for (const { id } of ERA.lines) s = withLineFields(s, id, { level: 30, hasMechanic: true, repairing: true, progress: 0.37 });
    return s;
  };

  it("an absence split into 1 to 50 random pieces credits the same as in one go", () => {
    const rng = createRng(8);
    for (let i = 0; i < 200; i++) {
      const pieces = Array.from({ length: rng.int(1, 50) }, () => 10 ** (rng.next() * 4));
      const total = pieces.reduce((a, b) => a + b, 0);
      const whole = creditAway(working(), total).state;
      const split = pieces.reduce((s, p) => creditAway(s, p).state, working());
      expect(Math.abs(split.deposit.amount / whole.deposit.amount - 1)).toBeLessThan(1e-9);
      expect(split.deposit.filledSeconds).toBeCloseTo(whole.deposit.filledSeconds, 5);
      expect(split.elapsedSeconds).toBeCloseTo(whole.elapsedSeconds, 5);
      expect(split.coins).toBe(whole.coins);
    }
  });

  it("stored + not stored = time away, at every cap level, also after 30 days (AC 9)", () => {
    const T = 1_765_000_000_000;
    CONTENT.deposit.capLevels.forEach(({ hours }, capLevel) => {
      for (const away of [60, 1800, hours * 3600 - 1, hours * 3600, hours * 3600 + 1, 3 * 3600, 86_400, 30 * 86_400]) {
        const s = { ...working(), deposit: { amount: 0, filledSeconds: 0, capLevel }, wallClock: { lastSeenMs: T, firstSeenMs: T } };
        // Up to a day passes the forward clock check; a month is checked on its own credited seconds.
        const { report, state } = returnFromAway(s, T + away * 1000);
        expect(report.mode).toBe("deposit");
        expect(report.creditedSeconds + report.notStoredSeconds).toBeCloseTo(report.awaySeconds, 6);
        expect(report.creditedSeconds).toBeCloseTo(Math.min(report.awaySeconds, hours * 3600), 6);
        expect(state.deposit.amount).toBeLessThanOrEqual(incomePerSecond(s) * hours * 3600 + 1e-6 * state.deposit.amount + 30 * 1000);
      }
    });
    const two = { ...working(), wallClock: { lastSeenMs: T, firstSeenMs: T } };
    expect(returnFromAway(two, T + 3 * 3_600_000).report.notStoredSeconds).toBe(3600);
  });
});

describe("AC 23: only the values of §5.2 differ from the fixture", () => {
  // M4a added eras 2-6 and pay milestones to the live content; the fixture keeps the speed milestones and has its own later eras.
  const comparable = (c: Content) => ({
    ...c,
    eras: [c.eras[0]],
    lines: { ...c.lines, milestones: c.lines.milestones.filter((m) => m.stat === "speed") },
  });

  it("has no other difference in the Garage or the rules", () => {
    const allowed = [
      /^eras\.0\.lines\.\d\.(unlockCost|repairSeconds|basePay|levelCostBase|levelCostGrowth|mechanicCost)$/,
      /^eras\.0\.goal\.cost$/,
      /^eras\.0\.shop\.\d+\.(cost|description|effect\.multiplier)$/,
      /^taps\.progressPerTap$/,
      /^deposit\.capLevels\.[1-5]\.(cost|era)$/, // era: M4a
      /^raids\.(era$|targets\.)/, // M5a, M5b: the era of raids and of each target, like the Turbo's
      /^capsule\.era$/, // M5c
      /^raids\.levels\.\d\.(energy|safes\.\d\.safe\.(units|energy))$/, // M6a: every level costs 3, the safes scaled
      /^turbo\.era$/, // M4b: the fixture has its own later eras
      /^defense\.era$/, // M6b: the same
      /^daily\.missions\.\d+\.era$/, // M7: the same
    ];
    const differences: string[] = [];
    const walk = (a: unknown, b: unknown, path: string): void => {
      if (typeof a === "object" && a !== null && typeof b === "object" && b !== null) {
        for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
          walk((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], path === "" ? key : `${path}.${key}`);
        }
      } else if (a !== b) differences.push(path);
    };
    // The fixture holds exactly the fields core can read.
    walk(Object.fromEntries(Object.keys(FIXTURE).map((k) => [k, (comparable(CONTENT) as unknown as Record<string, unknown>)[k]])), comparable(FIXTURE), "");
    expect(differences.filter((path) => !allowed.some((a) => a.test(path)))).toEqual([]);
    expect(CONTENT.taps.progressPerTap).toBeGreaterThanOrEqual(0.02);
    expect(CONTENT.taps.progressPerTap).toBeLessThanOrEqual(0.1);
  });
});

describe("AC 25: the GDD shows the numbers of src/content", () => {
  const gdd = readFileSync(new URL("../../docs/GDD.md", import.meta.url), "utf8");
  const section = (from: string, to: string) => gdd.slice(gdd.indexOf(from), gdd.indexOf(to));
  const rows = (text: string) =>
    text
      .split("\n")
      .filter((l) => l.startsWith("|") && !l.startsWith("|---"))
      .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
  const dollars = (n: number) => `$${n.toLocaleString("en-US")}`;

  it("§4.2 line table, goal and tap power", () => {
    const text = section("### 4.2", "### 4.3");
    expect(rows(text).slice(1)).toEqual(
      ERA.lines.map((l, i) => [
        l.name,
        l.unlockCost === 0 ? "free" : dollars(l.unlockCost),
        `${l.repairSeconds} s`,
        dollars(l.basePay),
        i === 0 ? `×${l.levelCostGrowth} per level, base ${dollars(l.levelCostBase)}` : `×${l.levelCostGrowth}, base ${dollars(l.levelCostBase)}`,
        dollars(l.mechanicCost),
      ]),
    );
    expect(text).toContain(`**${dollars(ERA.goal.cost)}**`);
    const perTap = Math.round(CONTENT.taps.progressPerTap * 100);
    expect(section("### 4.1", "### 4.2")).toContain(`each tap = ${perTap}% of the repair, ${perTap * 2}% with Tap Gloves`);
  });

  it("§4.3 shop table", () => {
    expect(rows(section("### 4.3", "## 5.")).slice(1)).toEqual(ERA.shop.map((i) => [i.name, i.description, dollars(i.cost)]));
  });

  it("§6 cap hours and prices", () => {
    const text = section("## 6.", "## 7.");
    // From the Workshop on, prices are too long to write out: the GDD shows them as the screen does.
    const shown = (cost: number) => (cost < ERA.goal.cost ? dollars(cost) : formatMoney(cost, "up"));
    for (const { hours, cost } of CONTENT.deposit.capLevels.slice(1)) expect(text).toMatch(new RegExp(`${hours} h (= \\*\\*)?\\${shown(cost)}\\b`));
  });
});

describe("AC 26: saves from M2", () => {
  /** Written by the M2 code (commit 1ce0e3c): 5 minutes of play on the M2 numbers, then 1 h away. */
  const M2_SAVE =
    '{"saveVersion":3,"rngState":42,"elapsedSeconds":3900.1,"coins":19969.83942014104,"eraIndex":0,"lines":{"bicycle":{"level":12,"hasMechanic":true,"repairing":true,"progress":0.5166666666664241,"repairsCompleted":5440},"scooter":{"level":12,"hasMechanic":true,"repairing":true,"progress":0.5,"repairsCompleted":1912},"motorbike":{"level":12,"hasMechanic":true,"repairing":true,"progress":0.20000000000004547,"repairsCompleted":738}},"shopOwned":["proWrench","tapGloves"],"recentTapTimes":[],"stats":{"coinsEarnedThisRun":190140,"totalTaps":2814},"deposit":{"amount":5414400,"filledSeconds":3600,"capLevel":3},"wallClock":{"lastSeenMs":1765003900000,"firstSeenMs":1765000000000}}';

  it("loads into the current version and loses nothing", () => {
    expect(SAVE_VERSION).toBe(11);
    const loaded = parseSave(M2_SAVE);
    if (!loaded.ok) throw new Error(loaded.error);
    expect(loaded.migratedFrom).toBe(3);
    expect(JSON.parse(serializeSave(loaded.state))).toEqual({
      ...JSON.parse(M2_SAVE),
      saveVersion: 11,
      energy: { amount: 5, refillSeconds: 0 },
      raid: null,
      raidRestSeconds: 0,
      capsule: null,
      defense: { shields: 0, countedSeconds: 0, damagedLineId: null, log: [], nextLogId: 1, absence: null, theft: null },
      blueprints: 0,
      lastEraRuns: 0,
      help: { stuckSeconds: 0, pauseSeconds: 0, order: null },
      turbo: { charge: 0, cards: [], restSeconds: 0, boostSeconds: 0, sale: null },
      daily: { day: null, daysPlayed: 0, lastStreakSeconds: null, giftClaimed: false, missions: [], allDonePaid: false, visitGifts: 0, lastGiftSeconds: null, visitSeconds: 0, returnedSinceGift: false, streak: { count: 0, best: 0, perks: [], winBack: null } },
      review: { asks: 0, lastAskDay: null, lastLossSeconds: null },
    });
  });

  it("plays on at the new prices: collects the old deposit, returns, buys", () => {
    const loaded = parseSave(M2_SAVE);
    if (!loaded.ok) throw new Error(loaded.error);
    const collected = ok(collectDeposit(loaded.state));
    expect(collected.coins).toBeCloseTo(19_969.83942014104 + 5_414_400, 6);
    const view = getGarageView(collected);
    expect(view.shopOwnedCount).toBe(2);
    expect(view.lines.map((l) => l.level)).toEqual([12, 12, 12]);
    const bought = ok(buyLevels(collected, "scooter", 1));
    expect(collected.coins - bought.coins).toBeCloseTo(view.lines[1]!.levelCost, 6);
    expect(returnFromAway(collected, 1_765_003_900_000 + 7_200_000).report.earned).toBeGreaterThan(0);
  });

  it("a round trip in the middle of a tuned game keeps odd fractions of coins and prices exactly", () => {
    let s = withCoins(withLineFields(fresh(), "bicycle", { level: 17, hasMechanic: true, repairing: true }), 1234.000000001);
    s = tick(s, 12.3456789);
    const loaded = parseSave(serializeSave(s));
    if (!loaded.ok) throw new Error(loaded.error);
    expect(loaded.state).toEqual(s);
    expect(purchaseOptions(loaded.state)).toEqual(purchaseOptions(s));
  });
});

describe("unknown ids", () => {
  it("have a price nobody can pay", () => {
    const s = withCoins(fresh(), 1e300);
    expect([unlockCost(s, "tank"), mechanicCost(s, "tank"), shopItemCost(s, "tank"), levelCost(s, "tank", 1), depositCapCost(s, 99)]).toEqual(
      Array(5).fill(Number.POSITIVE_INFINITY),
    );
  });
});
