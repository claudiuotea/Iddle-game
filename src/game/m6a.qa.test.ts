/**
 * Independent QA of docs/milestones/M6a.md §3.7, §5.1 (AC 6, 11) and §8 (C2, C4, H): texts, button states, a restart mid-raid.
 * `it.fails(...)` = an open bug (asserts the right behaviour; flip to `it` once fixed).
 */
import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { RecordingAnalytics } from "../core/analytics";
import { eraGoalCost } from "../core/actions";
import { startState, typicalStart } from "../core/eraStart";
import { tick } from "../core/production";
import { getRaids, openSafe, startRaid, stopRaid, type RaidsView } from "../core/raid";
import { serializeSave } from "../core/save";
import type { GameState } from "../core/state";
import { ok } from "../core/testing";
import { GameSession } from "./GameSession";
import {
  energyMessage,
  raidButtonTexts,
  raidEndTexts,
  raidLevelTexts,
  raidListNote,
  restLine,
  restTexts,
  runningRaidTexts,
  safeText,
  stakeNote,
  stakeTexts,
  stakeTooBig,
} from "./raidTexts";
import { MemorySaveStorage, SaveSlot } from "./storage";

const at = (amount: number, fields: Partial<GameState> = {}, era = "workshop", seed = 1): GameState => ({
  ...startState(seed, typicalStart(era, CONTENT), CONTENT),
  energy: { amount, refillSeconds: 0 },
  ...fields,
});
const BETTING = /stake|\bbet\b|gambl|double or nothing|wager|odds/i;

/** Every text the raid screens can make from a view. */
function allTexts(view: RaidsView): string[] {
  const out: string[] = [energyMessage(view), raidListNote(view)];
  const button = raidButtonTexts(view);
  if (button) out.push(button.label);
  for (const s of stakeTexts(view)) out.push(s.name, s.energy, stakeTooBig(view, s.stake));
  for (const chosen of [null, 1, 2, 3]) {
    out.push(stakeNote(view, chosen).text);
    for (const l of view.levels) out.push(...Object.values(raidLevelTexts(l, chosen, view.rest?.secondsLeft ?? null)).filter((x): x is string => typeof x === "string"));
  }
  const rest = restTexts(view);
  if (rest) out.push(rest.title, rest.left, rest.energy);
  if (view.raid) out.push(...Object.values(runningRaidTexts(view.raid)).filter((x): x is string => typeof x === "string"));
  return out;
}

describe("C2: nothing is preselected", () => {
  it("with no bag picked, no level can be started and the buttons say Pick a bag", () => {
    const view = getRaids(at(10));
    for (const l of view.levels) {
      const t = raidLevelTexts(l, null, null);
      expect(t.canStart).toBe(false);
      expect(t.go).toBe("Pick a bag");
    }
    expect(stakeNote(view, null).text).toMatch(/Pick a bag size/);
  });

  it("each bag, once picked, gives a startable button with its energy", () => {
    const view = getRaids(at(10));
    for (const [stake, energy] of [[1, "3"], [2, "6"], [3, "9"]] as const) {
      const t = raidLevelTexts(view.levels[2]!, stake, null);
      expect(t).toMatchObject({ canStart: true, energy });
      expect(t.go).toBe(stake === 1 ? "RAID" : `RAID ×${stake}`);
    }
  });
});

describe("C4: bag names, never betting words", () => {
  it("names are Small bag ×1, Big bag ×2, Huge bag ×3", () => {
    expect(stakeTexts(getRaids(at(10))).map((s) => s.name)).toEqual(["Small bag ×1", "Big bag ×2", "Huge bag ×3"]);
  });

  it("no text in any state uses a betting word", () => {
    const states: GameState[] = [at(0), at(2), at(5), at(10), at(13), { ...at(10), raidRestSeconds: 1234 }, { ...at(1, { energy: { amount: 1, refillSeconds: 600 } }), raidRestSeconds: 3600 }];
    for (const stake of [1, 2, 3]) {
      let s = ok(startRaid(at(10), "reckless", stake));
      states.push(s);
      s = ok(openSafe(s, s.raid!.safes.findIndex((x) => x.kind === "coins")));
      states.push(s);
    }
    for (const s of states) for (const text of allTexts(getRaids(s))) expect(text).not.toMatch(BETTING);
    for (const stake of [1, 2, 3])
      for (const outcome of ["stopped", "finished", "alarm"] as const) {
        const t = raidEndTexts(outcome, { coins: 10, energy: 3 }, { coins: 10, energy: 0 }, stake);
        expect(t.headline + t.note).not.toMatch(BETTING);
      }
    expect(restLine(3600)).toBe("Lying low for 1h. Energy keeps filling.");
  });
});

describe("§3.7: RAID button and the bag choice in each state", () => {
  it("resting: minutes left, faded, Zz badge, never the 'go' badge even at full energy", () => {
    const b = raidButtonTexts(getRaids({ ...at(10), raidRestSeconds: 2520 }))!;
    expect(b).toMatchObject({ kind: "resting", faded: true, badge: "rest" });
    expect(b.label).toMatch(/42/);
    const over = raidButtonTexts(getRaids({ ...at(13), raidRestSeconds: 30 }))!;
    expect(over.badge).not.toBe("go");
  });

  it("low energy: time until 3 energy; full: go badge; ready: none; open raid: waiting", () => {
    expect(raidButtonTexts(getRaids(at(1, { energy: { amount: 1, refillSeconds: 600 } })))).toMatchObject({ kind: "low", faded: true, badge: "low" });
    expect(raidButtonTexts(getRaids(at(10)))).toMatchObject({ kind: "full", badge: "go" });
    expect(raidButtonTexts(getRaids(at(5)))).toMatchObject({ kind: "ready", badge: null });
    expect(raidButtonTexts(getRaids(ok(startRaid(at(10), "safe", 3))))).toMatchObject({ kind: "waiting" });
    expect(raidButtonTexts(getRaids(at(10, { eraIndex: 0 })))).toBeNull();
  });

  it("unaffordable bags show what is missing; exactly enough is affordable", () => {
    const t = stakeTexts(getRaids(at(6)));
    expect(t.map((s) => s.affordable)).toEqual([true, true, false]);
    expect(t[2]!.energy).toBe("6/9 energy");
    expect(stakeTooBig(getRaids(at(6)), 3)).toMatch(/Huge bag ×3 needs 9 energy\. You have 6/);
  });

  it("the rest panel: title, countdown, and the energy by then", () => {
    const view = getRaids({ ...at(4, { energy: { amount: 4, refillSeconds: 0 } }), raidRestSeconds: 3600 });
    const r = restTexts(view)!;
    expect(r.left).toMatch(/Next raid in/);
    expect(r.fill).toBe(0);
    expect(r.energy).toMatch(/7 by then/); // 4 + 3 refills of 20 min in an hour
    for (const l of view.levels) expect(raidLevelTexts(l, 3, view.rest!.secondsLeft)).toMatchObject({ go: "REST", canStart: false });
  });

  it("H: the amounts shown at the cap never exceed 15% of the goal", () => {
    const s = at(10, {}, "galaxy");
    const rich = { ...CONTENT, raids: { ...CONTENT.raids, unitIncomeSeconds: 1e12 } };
    const view = getRaids(s, rich);
    const cap = eraGoalCost(s) * 0.15;
    for (const l of view.levels) for (const b of l.stakes) for (const row of b.safes) expect(row.coins).toBeLessThanOrEqual(cap * (1 + 1e-12));
  });
});

describe("AC 6: the game killed in the middle of a Huge bag raid", () => {
  it("goes on with the same bag size and pays once, then rests", () => {
    const clock = { now: () => 1_700_000_000_000 };
    const open = (data: string) => {
      const storage = new MemorySaveStorage(data);
      const session = new GameSession(new SaveSlot(storage), clock, new RecordingAnalytics());
      session.start();
      return { storage, session };
    };
    let game = open(serializeSave(at(10, {}, "workshop", 9)));
    const restart = () => (game = open(game.storage.data!));
    expect(game.session.run((x) => startRaid(x, "bold", 3)).ok).toBe(true);
    restart();
    expect(game.session.state.raid).toMatchObject({ stake: 3, kind: "normal" });
    expect(game.session.state.energy.amount).toBe(1);
    const coins = game.session.state.coins;
    const good = game.session.state.raid!.safes.flatMap((x, i) => (x.kind === "coins" ? [i] : []));
    expect(game.session.run((x) => openSafe(x, good[0]!)).ok).toBe(true);
    restart();
    const shown = getRaids(game.session.state).raid!;
    expect(shown.stake).toBe(3);
    expect(runningRaidTexts(shown).title).toMatch(/^Raid ×3: /);
    expect(game.session.run(stopRaid).ok).toBe(true);
    restart();
    expect(game.session.state.coins - coins).toBeCloseTo(shown.coins, 4);
    expect(game.session.state.raidRestSeconds).toBeGreaterThan(3599);
    expect(game.session.run(stopRaid).ok).toBe(false);
    expect(game.session.run((x) => startRaid({ ...x, energy: { amount: 10, refillSeconds: 0 } }, "safe", 1))).toEqual({ ok: false, reason: "raidResting" });
    expect(tick(game.session.state, 3600).raidRestSeconds).toBe(0);
  });
});

describe("§3.4/§3.7: an opened energy safe shows what it pays with the bag size", () => {
  // Bug: safeText uses safe.energy (the plain +3), while the level row says "1 with 9 energy" and the loot says "9 energy".
  it.fails("a Huge bag's energy safe reads +9 energy, in the running raid and on the end page", () => {
    let s = ok(startRaid(at(10), "bold", 3));
    const p = s.raid!.safes.findIndex((x) => x.kind === "energy");
    s = ok(openSafe(s, p));
    const view = getRaids(s).raid!;
    expect(view.energy).toBe(9);
    expect(safeText(view.safes[p]!).text).toBe("+9 energy");
  });
});
