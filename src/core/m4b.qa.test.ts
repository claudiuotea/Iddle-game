/**
 * Independent checks of M4b (docs/milestones/M4b.md §3, §7) on the live content. The expected values are worked out here
 * from the approved rules, not taken from the code under test.
 */
import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { buyLevels, buyShopItem, eraGoalCost, hireMechanic, levelCost, mechanicCost, shopItemCost, tapLine, unlockCost, unlockLine } from "./actions";
import { buyDepositCap, depositCapCost } from "./deposit";
import { changeEra, previewEraChange } from "./eraChange";
import { acceptRushOrder, getHelp } from "./help";
import { creditAway, returnFromAway } from "./offline";
import { playIncomePerSecond, tick, tickWithEvents } from "./production";
import { createRng } from "./rng";
import { parseSave, serializeSave } from "./save";
import { createInitialState, freshLines, type GameState } from "./state";
import { deepFreeze, ok, withLineFields } from "./testing";
import { getTurbo, pickTurboCard, type TurboCard } from "./turbo";
import { getGarageView, getGoal } from "./view";

const GARAGE = 0;
const FACTORY = 2;
const GALAXY = 5;
const T0 = 1_700_000_000_000;
const EMPTY = { help: { stuckSeconds: 0, pauseSeconds: 0, order: null }, turbo: { charge: 0, cards: [] as TurboCard[], restSeconds: 0, boostSeconds: 0, sale: null } };
/** A full meter offering the three cards of M4b. */
const FULL_METER = { charge: 50, cards: ["boost", "bag", "sale"] as TurboCard[] };

const lineIds = (eraIndex: number) => CONTENT.eras[eraIndex]!.lines.map((l) => l.id);
const inEra = (eraIndex: number, fields: Partial<GameState> = {}): GameState =>
  deepFreeze({ ...createInitialState(7), eraIndex, lines: freshLines(eraIndex), ...fields });
/** The first `open` lines of the era automated at this level. */
function running(eraIndex: number, level: number, fields: Partial<GameState> = {}, open = 3): GameState {
  let s = inEra(eraIndex, fields);
  for (const id of lineIds(eraIndex).slice(0, open)) s = withLineFields(s, id, { level, hasMechanic: true, repairing: true });
  return deepFreeze(s);
}
const turbo = (fields: Partial<GameState["turbo"]>): Pick<GameState, "turbo"> => ({ turbo: { ...EMPTY.turbo, ...fields } });
const help = (fields: Partial<GameState["help"]>): Pick<GameState, "help"> => ({ help: { ...EMPTY.help, ...fields } });
const plain = (s: GameState): GameState => ({ ...s, ...turbo({}) });
const near = (a: number, b: number, rel = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
const steps = (s: GameState, n: number, dt: number) => {
  for (let i = 0; i < n; i++) s = tick(s, dt);
  return s;
};

describe("help (AC 1, 2)", () => {
  it("hint at exactly 2 min in the Garage, 3 min later, in steps as in one go", () => {
    // Saving for the Motorbike ($3,500), with the coins set so that it is never affordable.
    const base = running(GARAGE, 10, {}, 2);
    for (const s of [tick(base, 119.5), steps(base, 239, 0.5)]) expect(getHelp({ ...s, coins: 0 }).kind).toBe("none");
    for (const s of [tick(base, 120), steps(base, 240, 0.5)]) {
      const { etaSeconds } = getGoal({ ...s, coins: 0 });
      expect(etaSeconds).toBeLessThanOrEqual(600);
      expect(getHelp({ ...s, coins: 0 })).toEqual({ kind: "hint", waitSeconds: etaSeconds });
      expect(getHelp({ ...s, coins: 3500 }).kind).toBe("none");
    }
    // Later eras: 3 min. A goal 10 minutes away at most, so most of its price is already there.
    const late = running(FACTORY, 10, { coins: 98.9e9, ...help({ stuckSeconds: 179.5, pauseSeconds: 500 }) }, 1);
    expect(getHelp(late).kind).toBe("none");
    expect(getHelp({ ...late, ...help({ stuckSeconds: 180, pauseSeconds: 500 }) }).kind).toBe(getGoal(late).etaSeconds! <= 600 ? "hint" : "none");
  });

  it("an absence of any length neither counts as stuck, nor shortens the pause or an order, nor pays it", () => {
    for (const away of [5, 59, 61, 3600, 30 * 86400]) {
      const order = { lineId: lineIds(GARAGE)[0]!, pays: 1234, secondsLeft: 11 };
      const s = running(GARAGE, 10, { ...help({ stuckSeconds: 119, pauseSeconds: 400, order }), wallClock: { lastSeenMs: T0, firstSeenMs: T0 } }, 2);
      const back = returnFromAway(s, T0 + away * 1000).state;
      expect(back.help).toEqual(s.help);
    }
  });

  it("pays once, whatever the order of ticks, taps, saves and absences", () => {
    const rng = createRng(5);
    for (let n = 0; n < 200; n++) {
      const id = lineIds(GARAGE)[0]!;
      let s = running(GARAGE, 12, { ...help({ stuckSeconds: 200 }), wallClock: { lastSeenMs: T0, firstSeenMs: T0 } }, 2);
      const offer = getHelp(s);
      if (offer.kind !== "offer") throw new Error("no offer");
      s = ok(acceptRushOrder(s));
      expect(acceptRushOrder(s)).toEqual({ ok: false, reason: "noOffer" });
      let paid = 0;
      let now = T0;
      for (let i = 0; i < 120; i++) {
        const kind = rng.int(0, 4);
        if (kind === 0) {
          const loaded = parseSave(serializeSave(s));
          if (!loaded.ok) throw new Error(loaded.error);
          expect(loaded.state).toEqual(s);
          s = loaded.state;
        } else if (kind === 1) {
          now += rng.int(1, 4000) * 1000;
          s = returnFromAway(s, now).state;
        } else if (kind === 2) {
          const tapped = tapLine(s, rng.next() < 0.5 ? id : offer.lineId);
          if (tapped.ok) s = tapped.state;
        } else {
          const r = tickWithEvents(s, rng.next() * 2);
          const done = r.events.filter((e) => e.type === "rushOrderDone");
          const repairs = r.events.reduce((sum, e) => sum + (e.type === "repairsCompleted" ? e.earned : 0), 0);
          const extra = done.length * offer.pays;
          near(r.state.coins - s.coins, repairs + extra, 1e-6);
          paid += extra;
          s = r.state;
        }
      }
      s = tick(s, 20);
      expect(s.help.order).toBeNull();
      expect(paid === offer.pays || paid === 0).toBe(true);
    }
  });

  it("a purchase that isn't meaningful keeps the offer; a meaningful one ends it but not an accepted order", () => {
    const s = running(FACTORY, 23, { coins: 9.8e10, ...help({ stuckSeconds: 200 }) }, 1);
    expect(getHelp(s).kind).toBe("offer");
    expect(getHelp(ok(buyLevels(s, lineIds(FACTORY)[0]!, 1))).kind).toBe("offer");
    expect(getHelp(ok(buyLevels(s, lineIds(FACTORY)[0]!, 2))).kind).toBe("none");
    const accepted = ok(buyLevels(ok(acceptRushOrder(s)), lineIds(FACTORY)[0]!, 2));
    expect(accepted.help.order).not.toBeNull();
    expect(tickWithEvents(accepted, 20).events.some((e) => e.type === "rushOrderDone")).toBe(true);
  });

  it("pays at most 60 s of normal income and 2% of the goal in every era, boosted or not", () => {
    for (let era = 0; era < 6; era++) {
      for (const level of [10, 60, 400]) {
        const s = running(era, level, { ...help({ stuckSeconds: 999 }) }, 2);
        const boosted = { ...s, ...turbo({ boostSeconds: 60 }) };
        const offer = getHelp(s);
        expect(getHelp(boosted)).toEqual(offer);
        if (offer.kind !== "offer") continue;
        near(offer.pays, Math.min(60 * playIncomePerSecond(s), 0.02 * CONTENT.eras[era]!.goal.cost));
      }
    }
  });
});

describe("Turbo meter (AC 4)", () => {
  it("nothing in Garage and Workshop, open from the Factory on", () => {
    for (let era = 0; era < 6; era++) {
      let s = running(era, 10);
      for (let i = 0; i < 49; i++) s = { ...ok(tapLine(s, lineIds(era)[0]!)), elapsedSeconds: s.elapsedSeconds + 0.2 };
      expect(getTurbo(s).full).toBe(false);
      s = ok(tapLine(s, lineIds(era)[1]!));
      expect(getTurbo(s).full).toBe(era >= FACTORY);
      expect(s.turbo.charge).toBe(era >= FACTORY ? 50 : 0);
      expect(pickTurboCard(s, "bag").ok).toBe(era >= FACTORY);
      if (era < FACTORY) expect(tick(s, 5000).turbo).toEqual(EMPTY.turbo);
    }
  });

  it("25 taps per second fill it no faster than 10 per second", () => {
    let s = running(FACTORY, 10);
    let t = 0;
    while (!getTurbo(s).full) {
      tapLine(s, lineIds(FACTORY)[0]!);
      const r = tapLine(s, lineIds(FACTORY)[0]!);
      if (r.ok) s = r.state;
      s = tick(s, 1 / 32);
      t += 1 / 32;
    }
    // 10 taps at once, then 10 per second, next to 0.25 per second by itself.
    expect(t).toBeGreaterThan(3.8);
    expect(t).toBeLessThan(5.1);
  });

  it("rest counts play and absence once; splitting either changes nothing", () => {
    const s = running(FACTORY, 10, { ...turbo({ restSeconds: 1200 }), wallClock: { lastSeenMs: T0, firstSeenMs: T0 } });
    const once = returnFromAway(s, T0 + 1000_000).state;
    let many = s;
    for (let i = 1; i <= 50; i++) many = returnFromAway(many, T0 + i * 20_000).state;
    near(once.turbo.restSeconds, 200);
    near(many.turbo.restSeconds, 200);
    expect(returnFromAway(s, T0 - 5_000_000).state.turbo.restSeconds).toBe(1200);
    near(tick(once, 400).turbo.charge, 50);
    near(steps(once, 1600, 0.25).turbo.charge, 50);
    expect(returnFromAway(once, T0 + 9e9).state.turbo.charge).toBe(0);
  });
});

describe("boost (AC 5, 6)", () => {
  it("one long step = many short ones: boost, rest, order and sale ending in between, in every era and for odd step lengths", () => {
    const rng = createRng(31);
    for (let n = 0; n < 60; n++) {
      const era = FACTORY + (n % 4);
      const s = running(era, rng.int(10, 80), {
        ...turbo({ boostSeconds: rng.next() * 500, restSeconds: rng.next() * 400, sale: { savingLeft: 1e9, secondsLeft: 30, started: true } }),
        ...help({ stuckSeconds: 10, pauseSeconds: 300, order: { lineId: lineIds(era)[0]!, pays: 5e9, secondsLeft: rng.next() * 20 } }),
      });
      const long = tick(s, 600);
      let short = s;
      let left = 600;
      while (left > 0) {
        const dt = n % 2 === 0 ? 0.25 : Math.min(left, rng.next() * 3);
        short = tick(short, dt);
        left -= dt;
        if (left < 1e-9) break;
      }
      // A repair ending within float noise of the last moment may fall on either side: one repair of each line.
      const slack = lineIds(era).reduce((sum, id) => sum + (short.lines[id]!.repairsCompleted === long.lines[id]!.repairsCompleted ? 0 : 1), 0);
      if (slack === 0) near(long.coins, short.coins, 2e-2);
      if (n % 2 === 0) near(long.coins, short.coins, 1e-9);
      near(long.turbo.charge, short.turbo.charge, 1e-6);
      expect(long.turbo.boostSeconds).toBe(0);
      expect(long.turbo.sale).toBeNull();
      expect(long.help.order).toBeNull();
    }
  });

  it("10 minutes with 3 boosted ones earn 13 minutes of income", () => {
    const s = running(FACTORY, 30, turbo({ boostSeconds: 180 }));
    const income = playIncomePerSecond(plain(s));
    near(tick(s, 600).coins, 780 * income, 0.01);
  });

  it("picked again while it runs, the time is added", () => {
    const s = running(FACTORY, 30, turbo({ ...FULL_METER, boostSeconds: 77 }));
    expect(ok(pickTurboCard(s, "boost")).turbo).toEqual({ charge: 0, cards: [], restSeconds: 1200, boostSeconds: 257, sale: null });
  });

  it("no absence uses it up or earns with it, short or long, whole or split", () => {
    for (const away of [10, 59.9, 60, 4000, 1e6]) {
      const s = running(FACTORY, 30, { ...turbo({ boostSeconds: 100 }), wallClock: { lastSeenMs: T0, firstSeenMs: T0 } });
      const a = returnFromAway(s, T0 + away * 1000).state;
      const b = returnFromAway({ ...s, ...turbo({}) }, T0 + away * 1000).state;
      expect(a).toEqual({ ...b, turbo: { ...b.turbo, boostSeconds: 100 } });
      expect(creditAway(creditAway(s, away / 2).state, away / 2).state.turbo.boostSeconds).toBe(100);
    }
  });

  it("goal wait, bag, sale limit, order, deposit and moving screen are the same with a boost", () => {
    const base = running(FACTORY, 30, { coins: 5e12, deposit: { amount: 1e12, filledSeconds: 100, capLevel: 0 }, ...turbo(FULL_METER) });
    const boosted = { ...base, turbo: { ...base.turbo, boostSeconds: 99 } };
    expect(getGoal(boosted)).toEqual(getGoal(base));
    expect(getGarageView(boosted, 1).deposit).toEqual(getGarageView(base, 1).deposit);
    expect(previewEraChange(boosted)).toEqual(previewEraChange(base));
    expect({ ...getTurbo(boosted), boostSecondsLeft: 0 }).toEqual(getTurbo(base));
  });
});

describe("coin bag", () => {
  it("adds what it shows, at most 1% of the goal, in coins and in the run's earnings", () => {
    for (let era = FACTORY; era < 6; era++) {
      for (const level of [1, 20, 700]) {
        const s = running(era, level, { coins: 0, lastEraRuns: era === GALAXY ? 9 : 0, ...turbo(FULL_METER) });
        const shown = getTurbo(s).bag.amount;
        near(shown, Math.min(180 * playIncomePerSecond(s), eraGoalCost(s) * 0.01));
        const after = ok(pickTurboCard(s, "bag"));
        expect(after.coins).toBe(shown);
        expect(after.stats.coinsEarnedThisRun).toBe(shown);
        expect(pickTurboCard(after, "bag")).toEqual({ ok: false, reason: "turboNotFull" });
      }
    }
  });
});

describe("sale (AC 7)", () => {
  const SALE = { savingLeft: 1e60, secondsLeft: 30, started: false };

  it("every price on the live content is charged as shown; levels, deposit and goal keep their price", () => {
    for (let era = FACTORY; era < 6; era++) {
      const def = CONTENT.eras[era]!;
      const coins = 1e70;
      for (const line of def.lines.slice(1)) {
        let s = inEra(era, { coins, ...turbo({ sale: SALE }) });
        for (const l of def.lines) if (l !== line && def.lines.indexOf(l) < def.lines.indexOf(line)) s = withLineFields(s, l.id, { level: 10 });
        const cost = unlockCost(s, line.id);
        near(cost, line.unlockCost * 0.9, 0.0101);
        const exact = { ...s, coins: cost };
        expect(ok(unlockLine(exact, line.id)).coins).toBe(0);
        expect(getGoal(exact)).toMatchObject({ cost, canBuy: true });
        expect(unlockLine({ ...s, coins: cost * (1 - 1e-12) }, line.id).ok).toBe(false);
      }
      const all = withLineFields(running(era, 10, { coins, ...turbo({ sale: SALE }) }), lineIds(era)[0]!, { hasMechanic: false });
      const m = mechanicCost(all, lineIds(era)[0]!);
      expect(ok(hireMechanic({ ...all, coins: m }, lineIds(era)[0]!)).coins).toBe(0);
      for (const item of def.shop) {
        const cost = shopItemCost(all, item.id);
        expect(cost).toBeLessThan(item.cost);
        expect(getGarageView(all, 1).shop.find((i) => i.id === item.id)!.cost).toBe(cost);
        const after = ok(buyShopItem({ ...all, coins: cost }, item.id));
        expect(after.coins).toBe(0);
        expect(after.turbo.sale!.started).toBe(true);
      }
      expect(levelCost(all, lineIds(era)[1]!, 10)).toBe(levelCost(plain(all), lineIds(era)[1]!, 10));
      expect(depositCapCost(all, 1)).toBe(depositCapCost(plain(all), 1));
      expect(eraGoalCost(all)).toBe(def.goal.cost);
      expect(ok(buyLevels(all, lineIds(era)[1]!, 1)).turbo.sale).toEqual(SALE);
      expect(ok(buyDepositCap(all)).turbo.sale).toEqual(SALE);
    }
  });

  it("all purchases together never save more than the limit, whatever the limit and the order", () => {
    const rng = createRng(77);
    for (let n = 0; n < 1500; n++) {
      const era = FACTORY + (n % 4);
      const def = CONTENT.eras[era]!;
      const limit = def.shop[rng.int(0, def.shop.length - 1)]!.cost * 10 ** (rng.next() * 4 - 3);
      let s = running(era, 10, { coins: 1e70, ...turbo({ sale: { savingLeft: limit, secondsLeft: 30, started: false } }) });
      let saved = 0;
      for (const item of [...def.shop].sort(() => rng.next() - 0.5)) {
        const cost = shopItemCost(s, item.id);
        expect(cost).toBeLessThanOrEqual(item.cost);
        expect(cost).toBeGreaterThanOrEqual(item.cost * 0.9 * (1 - 1e-12));
        saved += item.cost - cost;
        s = ok(buyShopItem(s, item.id));
      }
      expect(saved).toBeLessThanOrEqual(limit * (1 + 1e-9));
    }
  });

  it("waits through play and absence, and after the first purchase lasts exactly 30 s of play", () => {
    const id = lineIds(FACTORY)[0]!;
    let s = withLineFields(running(FACTORY, 10, { coins: 1e15, ...turbo({ sale: SALE }), wallClock: { lastSeenMs: T0, firstSeenMs: T0 } }), id, { hasMechanic: false });
    s = returnFromAway(tick(s, 9999), T0 + 1e9).state;
    expect(s.turbo.sale).toEqual(SALE);
    s = ok(hireMechanic(s, id));
    s = returnFromAway(tick(s, 29.5), T0 + 2e9).state;
    near(s.turbo.sale!.secondsLeft, 0.5);
    expect(shopItemCost(s, "comfySeats")).toBeLessThan(2.4e12);
    expect(shopItemCost(tick(s, 0.5), "comfySeats")).toBe(2.4e12);
  });

  it("its card can't be picked while one waits or runs, or when nothing is left", () => {
    for (const started of [false, true]) {
      const s = running(FACTORY, 10, turbo({ ...FULL_METER, sale: { ...SALE, started } }));
      expect(pickTurboCard(s, "sale")).toEqual({ ok: false, reason: "cardUnavailable" });
      expect(pickTurboCard(s, "boost").ok).toBe(true);
    }
    const all = running(FACTORY, 10, { shopOwned: CONTENT.eras[FACTORY]!.shop.map((i) => i.id), ...turbo(FULL_METER) });
    expect(pickTurboCard(all, "sale")).toEqual({ ok: false, reason: "cardUnavailable" });
  });
});

describe("era change with everything running (AC 8)", () => {
  it("ends boost, sale and help, keeps meter and rest, and does what the preview said", () => {
    for (let era = FACTORY; era < 6; era++) {
      for (const [charge, restSeconds] of [[50, 0], [0, 777], [33.25, 0]] as const) {
        const goal = eraGoalCost(inEra(era));
        const s = running(era, 50, {
          coins: goal * 1.37,
          deposit: { amount: goal * 0.77, filledSeconds: 50, capLevel: 1 },
          stats: { coinsEarnedThisRun: goal * 2.3, totalTaps: 9 },
          help: { stuckSeconds: 300, pauseSeconds: 200, order: { lineId: lineIds(era)[0]!, pays: goal / 50, secondsLeft: 0 } },
          ...turbo({ charge, cards: charge >= 50 ? FULL_METER.cards : [], restSeconds, boostSeconds: 90, sale: { savingLeft: goal, secondsLeft: 12, started: true } }),
        });
        const preview = previewEraChange(s);
        const after = ok(changeEra(s));
        expect(preview.cost).toBe(goal);
        expect(after.coins).toBe(preview.carried);
        expect(after.blueprints).toBe(preview.blueprintsAfter);
        expect(after.help).toEqual(EMPTY.help);
        expect(after.turbo).toEqual({ charge, cards: charge >= 50 ? FULL_METER.cards : [], restSeconds, boostSeconds: 0, sale: null });
        expect(parseSave(serializeSave(after))).toEqual({ ok: true, state: after });
      }
    }
  });
});

describe("saves (AC 9)", () => {
  it("v1 to v4 saves load with both parts empty and everything else unchanged", () => {
    const now = running(FACTORY, 33, { coins: 5e14, blueprints: 12, stats: { coinsEarnedThisRun: 6e14, totalTaps: 99 } });
    const { help: _h, turbo: _t, ...v4 } = now;
    expect(parseSave(JSON.stringify({ ...v4, saveVersion: 4 }))).toEqual({ ok: true, state: now, migratedFrom: 4 });
    const garage = running(GARAGE, 33, { coins: 5e5 });
    const { help: _h2, turbo: _t2, blueprints: _b, lastEraRuns: _l, ...v3 } = garage;
    expect(parseSave(JSON.stringify({ ...v3, saveVersion: 3 }))).toEqual({ ok: true, state: garage, migratedFrom: 3 });
    const { deposit: _d, wallClock: _w, ...v2 } = v3;
    expect(parseSave(JSON.stringify({ ...v2, saveVersion: 2 }))).toEqual({ ok: true, state: garage, migratedFrom: 2 });
    const v1 = parseSave(JSON.stringify({ saveVersion: 1, rngState: 4, coins: 77, elapsedSeconds: 5 }));
    expect(v1).toMatchObject({ ok: true, migratedFrom: 1, state: { coins: 77, ...EMPTY } });
  });

  it("edited saves load clamped, and the game then plays on with finite money", () => {
    const rng = createRng(99);
    const bad = [-1e308, -5, -0, 0, 1e-320, 0.5, 49.999, 1e9, 1e17, 1e300, 1.7e308];
    const pick = () => bad[rng.int(0, bad.length - 1)]!;
    const ids = [...lineIds(FACTORY), "nope", "bicycle", "__proto__", "constructor", "toString", ""];
    for (let n = 0; n < 3000; n++) {
      const raw = {
        ...running(FACTORY, 20, { coins: n % 3 === 0 ? 1e300 : 1e13 }, 1 + (n % 3)),
        help: { stuckSeconds: pick(), pauseSeconds: pick(), order: n % 4 === 0 ? null : { lineId: ids[rng.int(0, ids.length - 1)]!, pays: pick(), secondsLeft: pick() } },
        turbo: { charge: pick(), cards: n % 2 === 0 ? [] : FULL_METER.cards, restSeconds: pick(), boostSeconds: pick(), sale: n % 5 === 0 ? null : { savingLeft: pick(), secondsLeft: pick(), started: n % 2 === 0 } },
      };
      const loaded = parseSave(JSON.stringify(raw));
      if (!loaded.ok) throw new Error(loaded.error);
      let s = loaded.state;
      expect(parseSave(JSON.stringify(s))).toEqual({ ok: true, state: s });
      expect(s.turbo.charge).toBeLessThanOrEqual(50);
      expect(s.turbo.restSeconds).toBeLessThanOrEqual(1200);
      expect(s.help.pauseSeconds).toBeLessThanOrEqual(600);
      getHelp(s);
      getGarageView(s, 1);
      const accepted = acceptRushOrder(s);
      if (accepted.ok) s = accepted.state;
      for (const card of ["sale", "bag", "boost"] as const) {
        const r = pickTurboCard(s, card);
        if (r.ok) s = r.state;
      }
      for (const item of ["comfySeats", "doorRobot"]) {
        const before = s.coins;
        const r = buyShopItem(s, item);
        if (r.ok) {
          expect(r.state.coins).toBeLessThanOrEqual(before);
          s = r.state;
        }
      }
      s = tick(tick(s, 0.016), 700);
      expect(Number.isFinite(s.coins) && s.coins >= 0 && s.coins <= 1e300).toBe(true);
      serializeSave(s);
    }
  });

  it("broken types are refused, not half loaded", () => {
    const s = running(FACTORY, 20);
    for (const broken of [
      { help: undefined },
      { turbo: [] },
      { help: { ...EMPTY.help, order: 5 } },
      { turbo: { ...EMPTY.turbo, charge: "50" } },
      { turbo: { ...EMPTY.turbo, sale: { savingLeft: 1, secondsLeft: 1, started: 1 } } },
      { help: { ...EMPTY.help, order: { lineId: 3, pays: 1, secondsLeft: 1 } } },
    ]) {
      expect(parseSave(JSON.stringify({ ...s, ...broken }))).toMatchObject({ ok: false, reason: "invalid" });
    }
  });
});
