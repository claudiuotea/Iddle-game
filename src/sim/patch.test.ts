import { describe, expect, it } from "vitest";
import { CONTENT } from "../content/fixture";
import { parseAssignment, patchContent } from "./patch";

describe("patchContent", () => {
  it("changes one number in a copy, by ids and indexes", () => {
    const before = JSON.stringify(CONTENT);
    const pay = patchContent(CONTENT, "eras.garage.lines.motorbike.basePay", 7);
    expect(pay.eras[0]!.lines[2]!.basePay).toBe(7);
    expect(patchContent(CONTENT, "eras.garage.goal.cost", 400_000).eras[0]!.goal.cost).toBe(400_000);
    expect(patchContent(CONTENT, "eras.garage.shop.proWrench.effect.multiplier", 3).eras[0]!.shop[0]!.effect.multiplier).toBe(3);
    expect(patchContent(CONTENT, "deposit.capLevels.1.cost", 9).deposit.capLevels[1]).toEqual({ hours: 3, cost: 9, era: "garage" });
    expect(patchContent(CONTENT, "taps.progressPerTap", 0.1).taps.progressPerTap).toBe(0.1);
    expect(JSON.stringify(CONTENT)).toBe(before);
    // Nothing else changed.
    expect(patchContent(pay, "eras.garage.lines.motorbike.basePay", 500)).toEqual(CONTENT);
  });

  it("throws for unknown paths and for paths that aren't numbers", () => {
    for (const path of ["", "eras", "eras.garage", "eras.garage.name", "eras.workshop.goal.cost", "eras.garage.goal.price", "eras.length", "eras.garage.lines.9.basePay", "taps.toString", "__proto__.x", "deposit.capLevels.1.cost.x"]) {
      expect(() => patchContent(CONTENT, path, 1), path).toThrow(/content path/);
    }
    expect(() => patchContent(CONTENT, "taps.progressPerTap", Number.NaN)).toThrow();
  });

  it("parses path=value", () => {
    expect(parseAssignment("a.b=1,2")).toEqual({ path: "a.b", value: "1,2" });
    for (const bad of ["a.b", "=1", "a.b=", ""]) expect(() => parseAssignment(bad)).toThrow();
  });
});
