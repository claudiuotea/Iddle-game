import { describe, expect, it } from "vitest";
import { CONFIRM_GUARD_MS, ConfirmGuard } from "./confirmGuard";

describe("ConfirmGuard", () => {
  it("ignores presses for a moment after the screen opened", () => {
    const guard = new ConfirmGuard(true, 1000);
    expect(guard.ready(1000)).toBe(false);
    expect(guard.ready(1000 + CONFIRM_GUARD_MS - 1)).toBe(false);
    expect(guard.ready(1000 + CONFIRM_GUARD_MS)).toBe(true);
  });

  it("starts the pause again when the price becomes affordable, once", () => {
    const guard = new ConfirmGuard(false, 0);
    expect(guard.update(false, 5000)).toBe(false);
    expect(guard.update(true, 6000)).toBe(true);
    expect(guard.ready(6000)).toBe(false);
    expect(guard.update(true, 6300)).toBe(false);
    expect(guard.ready(6000 + CONFIRM_GUARD_MS)).toBe(true);
  });

  it("starts the pause again when the price was out of reach in between", () => {
    const guard = new ConfirmGuard(true, 0);
    expect(guard.update(false, 1000)).toBe(false);
    expect(guard.update(true, 2000)).toBe(true);
    expect(guard.ready(2100)).toBe(false);
  });

  it("reports how much of the pause has passed, from 0 to 1", () => {
    const guard = new ConfirmGuard(true, 0);
    expect(guard.progress(0)).toBe(0);
    expect(guard.progress(CONFIRM_GUARD_MS / 2)).toBeCloseTo(0.5);
    expect(guard.progress(CONFIRM_GUARD_MS * 5)).toBe(1);
  });
});
