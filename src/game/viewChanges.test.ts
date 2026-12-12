import { describe, expect, it, vi } from "vitest";
import { createInitialState, type GameState } from "../core/state";
import { withLineFields } from "../core/testing";
import { getGarageView } from "../core/view";
import { incomeGrew, lineChanges } from "./viewChanges";

vi.mock("../content", () => import("../content/fixture"));

const start = createInitialState(1);
const changes = (a: GameState, b: GameState) => lineChanges(getGarageView(a), getGarageView(b));
const bicycle = (level: number, hasMechanic = false) => withLineFields(start, "bicycle", { level, hasMechanic, repairing: hasMechanic });

describe("lineChanges", () => {
  it("finds nothing when nothing happened", () => {
    expect(changes(start, start)).toEqual([]);
    expect(changes(bicycle(2), bicycle(3))).toEqual([]);
  });

  it("names the real factor of a bonus level, several at once multiplied", () => {
    expect(changes(bicycle(9), bicycle(10))).toEqual([{ index: 0, bonus: "SPEED ×2", unlocked: false, revealed: false, hired: false }]);
    expect(changes(bicycle(9), bicycle(50))[0]!.bonus).toBe("SPEED ×8");
  });

  it("finds an unlocked line and the line that comes next", () => {
    expect(changes(start, withLineFields(start, "scooter", { level: 1 }))).toEqual([
      { index: 1, bonus: null, unlocked: true, revealed: false, hired: false },
      { index: 2, bonus: null, unlocked: false, revealed: true, hired: false },
    ]);
  });

  it("finds a hired mechanic", () => {
    expect(changes(bicycle(5), bicycle(5, true))).toMatchObject([{ index: 0, hired: true }]);
  });

  it("compares no lines of different eras", () => {
    const view = getGarageView(bicycle(9));
    const other = { ...view, lines: view.lines.map((l) => ({ ...l, id: `new-${l.id}`, level: 50 })) };
    expect(lineChanges(view, other)).toEqual([]);
  });
});

describe("incomeGrew", () => {
  it("notices income by mechanics and by hand, but not a decrease or noise", () => {
    const income = (incomePerSecond: number, handIncomePerSecond: number) => ({ ...getGarageView(start), incomePerSecond, handIncomePerSecond });
    expect(incomeGrew(income(1, 1), income(2, 1))).toBe(true);
    expect(incomeGrew(income(1, 1), income(1, 2))).toBe(true);
    expect(incomeGrew(income(2, 2), income(1, 1))).toBe(false);
    expect(incomeGrew(income(1, 1), income(1 + 1e-12, 1))).toBe(false);
  });
});
