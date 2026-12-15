/** M4a checks of the moving screen's words against what really happens, and of the session around an era change. */
import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { RecordingAnalytics } from "../core/analytics";
import { changeEra, previewEraChange } from "../core/eraChange";
import { createRng } from "../core/rng";
import { parseSave, serializeSave } from "../core/save";
import { createInitialState, freshLines, type GameState } from "../core/state";
import { ok, withLineFields } from "../core/testing";
import { GameSession } from "./GameSession";
import { moveTexts } from "./eraTexts";
import { formatMoney } from "./format";
import { MemorySaveStorage, SaveSlot } from "./storage";

const GOALS = CONTENT.eras.map((e) => e.goal.cost);
const T0 = 1_700_000_000_000;

const state = (eraIndex: number, fields: Partial<GameState>): GameState => ({ ...createInitialState(3), eraIndex, lines: freshLines(eraIndex), ...fields });

describe("what the moving screen says (AC 26)", () => {
  it("is what the player has after the tap, in every era and in later Galaxy runs", () => {
    const rng = createRng(12);
    for (let n = 0; n < 600; n++) {
      const eraIndex = n % 6;
      const lastEraRuns = eraIndex === 5 ? rng.int(0, 60) : 0;
      const goal = GOALS[eraIndex]! * (1 + 0.15 * lastEraRuns) * 1.01;
      const s = state(eraIndex, {
        lastEraRuns,
        blueprints: rng.int(0, 60),
        coins: goal * (1 + (n % 4 === 0 ? rng.next() / 200 : rng.next() * 50)),
        deposit: { amount: goal * rng.next() * 3, filledSeconds: 5, capLevel: 1 },
        stats: { coinsEarnedThisRun: goal * rng.next() * 60, totalTaps: 0 },
      });
      const texts = moveTexts(previewEraChange(s));
      const after = ok(changeEra(s));
      expect(texts.blueprints).toBe(`+${after.blueprints - s.blueprints} Blueprints`);
      expect(texts.money).toBe(formatMoney(after.coins, "down"));
      // From +1,000% on the screen shows a multiplier.
      const percent = after.blueprints * 5;
      expect(texts.bonus).toContain(percent < 1000 ? `+${percent}%` : "×");
      expect(texts.missing).toBeNull();
    }
  });

  it("the preview's 'or more' is a promise: earning on never gives fewer", () => {
    for (let eraIndex = 0; eraIndex < 6; eraIndex++) {
      const goal = GOALS[eraIndex]!;
      const early = previewEraChange(state(eraIndex, { coins: goal * 0.1, stats: { coinsEarnedThisRun: goal * 2, totalTaps: 0 } }));
      const later = previewEraChange(state(eraIndex, { coins: goal, stats: { coinsEarnedThisRun: goal * 2.9, totalTaps: 0 } }));
      expect(early.canChange).toBe(false);
      expect(moveTexts(early).blueprints).toBe(`+${early.blueprints} Blueprints or more`);
      expect(later.blueprints).toBeGreaterThanOrEqual(early.blueprints);
    }
  });
});

describe("later Galaxy runs on the moving screen", () => {
  const jump = (blueprints: number) =>
    moveTexts(previewEraChange(state(5, { blueprints, lastEraRuns: 60, coins: 5e42, stats: { coinsEarnedThisRun: 7e42, totalTaps: 0 } })));

  // QA bug, fixed: from about 200 Blueprints (a Casual player around day 50) the multiplier is cut to whole numbers: "×11 → ×11".
  it("show that the income bonus grows", () => {
    const [, before, after] = /All income (\S+) → (\S+), forever/.exec(jump(200).bonus)!;
    expect(after).not.toBe(before);
  });

  // QA bug, fixed: from about 500-600 Blueprints (an Active player around day 60) the jump is announced as "all income ×1".
  it("never call a jump ×1", () => {
    expect(jump(800).jump).not.toBe("This jump: all income ×1");
  });
});

describe("the session around an era change (AC 28, 29)", () => {
  const rich = () => withLineFields(state(0, { coins: 20e6, wallClock: { lastSeenMs: T0, firstSeenMs: T0 } }), "bicycle", { level: 50, hasMechanic: true, repairing: true });
  function tab(storage: MemorySaveStorage, clock: { ms: number }) {
    const analytics = new RecordingAnalytics();
    const session = new GameSession(new SaveSlot(storage), { now: () => clock.ms }, analytics);
    session.start();
    return { session, analytics };
  }

  it("a reload right after the tap is the new era, once, also after hours", () => {
    const storage = new MemorySaveStorage(serializeSave(rich()));
    const clock = { ms: T0 };
    const { session } = tab(storage, clock);
    const r = session.changeEra();
    expect(r.ok).toBe(true);
    // M7: an era change makes the visit a real one, so the day starts with its first visit gift (coins) on top of the 150,000 carried.
    const afterTap = session.state.coins;
    expect(afterTap).toBeGreaterThan(150_000);
    expect(session.changeEra()).toEqual({ ok: false, reason: "notEnoughCoins" });
    clock.ms += 10 * 3600 * 1000;
    const again = tab(storage, clock).session.state;
    expect(again).toMatchObject({ eraIndex: 1, coins: afterTap, blueprints: 5, deposit: { amount: 0, filledSeconds: 0 } });
  });

  it("with two tabs only the one that owns the save moves, and its move isn't overwritten", () => {
    const storage = new MemorySaveStorage(serializeSave(rich()));
    const clock = { ms: T0 };
    const first = tab(storage, clock);
    clock.ms += 1000;
    const second = tab(storage, clock);
    expect(first.session.changeEra()).toEqual({ ok: false, reason: "otherTab" });
    expect(first.analytics.events.filter((e) => e.name === "era_changed")).toHaveLength(0);
    expect(second.session.changeEra().ok).toBe(true);
    first.session.save();
    first.session.tick(60);
    expect(first.session.comeBack()).toBeNull();
    const saved = parseSave(storage.data!);
    expect(saved.ok && saved.state.eraIndex).toBe(1);
    expect(second.analytics.events.filter((e) => e.name === "era_changed")).toHaveLength(1);
  });
});
