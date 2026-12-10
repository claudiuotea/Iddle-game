import { describe, expect, it } from "vitest";
import { formatMoney } from "../game/format";
import { roundPrice } from "./price";
import { createRng } from "./rng";

/** Log-uniform amounts from 0.01 to 1e300, plus amounts around the powers of 10. */
function amounts(): number[] {
  const rng = createRng(11);
  const random = Array.from({ length: 40_000 }, (_, i) => 10 ** (rng.next() * (i % 2 === 0 ? 32 : 302) - 2));
  const edges = Array.from({ length: 301 }, (_, e) => Number(`1e${e}`)).flatMap((p) => [p, p * (1 - 1e-12), p * (1 + 1e-12), p * 0.9995, p * 1.0005, p * 9.99, p * 9.991]);
  return [...random, ...edges];
}

describe("roundPrice", () => {
  it("shows whole dollars below 1,000, then 3 significant digits, always up (AC 1)", () => {
    expect([5.4, 999.2, 1230, 1231, 12_345, 999_001].map(roundPrice)).toEqual([6, 1000, 1230, 1240, 12_400, 1_000_000]);
    expect([0, 5, 999, 1000, 250_000].map(roundPrice)).toEqual([0, 5, 999, 1000, 250_000]);
  });

  it("ignores float noise and keeps non-finite values", () => {
    expect(roundPrice(1230.0000000001)).toBe(1230);
    expect(roundPrice(6.0000000000001)).toBe(6);
    expect(roundPrice(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY);
    expect(roundPrice(Number.NaN)).toBeNaN();
  });

  it("gives exactly the number its digits say, at every size (M4a AC 15)", () => {
    for (let e = 1; e <= 305; e++) {
      for (const digits of [100, 120, 980, 999, 123, 457]) expect(roundPrice(Number(`${digits}e${e}`))).toBe(Number(`${digits}e${e}`));
    }
    expect(roundPrice(9.8001e33)).toBe(9.81e33);
  });

  it("never lowers a price, raises prices from $1,000 by less than 1%, and rounding twice changes nothing (AC 1)", () => {
    for (const n of [...amounts(), 1e100 / 3, 1e300 / 7]) {
      const p = roundPrice(n);
      expect(p).toBeGreaterThanOrEqual(n - 1e-9 * Math.max(1, n));
      if (n >= 1000) expect(p).toBeLessThan(n * 1.01);
      else expect(p).toBeLessThan(n + 1);
      expect(roundPrice(p)).toBe(p);
    }
  });

  it("never decreases when the input grows (AC 1)", () => {
    const sorted = amounts().sort((a, b) => a - b).map(roundPrice);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]!).toBeGreaterThanOrEqual(sorted[i - 1]!);
  });

  it("is exactly what the screen shows (AC 2)", () => {
    for (const n of amounts()) {
      const shown = formatMoney(n, "up");
      expect(formatMoney(roundPrice(n), "up")).toBe(shown);
      expect(formatMoney(roundPrice(n), "down")).toBe(shown);
    }
  });
});
