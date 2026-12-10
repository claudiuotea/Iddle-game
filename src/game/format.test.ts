import { describe, expect, it } from "vitest";
import { formatBonus, formatCount, formatHours, formatMoney, formatRate, formatTime, formatTimeMinutes, suffix } from "./format";

describe("formatMoney", () => {
  it("shows whole numbers below 1,000", () => {
    expect(formatMoney(0)).toBe("$0");
    expect(formatMoney(7.9)).toBe("$7");
    expect(formatMoney(999.99)).toBe("$999");
    expect(formatMoney(5.4, "up")).toBe("$6");
  });

  it("uses 3 significant digits with suffixes, dropping trailing zeros", () => {
    expect(formatMoney(1234)).toBe("$1.23K");
    expect(formatMoney(12_345)).toBe("$12.3K");
    expect(formatMoney(123_456)).toBe("$123K");
    expect(formatMoney(1_500_000)).toBe("$1.5M");
    expect(formatMoney(2000)).toBe("$2K");
    expect(formatMoney(10_000)).toBe("$10K");
    expect(formatMoney(4.5e9)).toBe("$4.5B");
    expect(formatMoney(1e12)).toBe("$1T");
  });

  it("rounds amounts you have down and prices up", () => {
    expect(formatMoney(1239)).toBe("$1.23K");
    expect(formatMoney(1231, "up")).toBe("$1.24K");
    expect(formatMoney(1230, "up")).toBe("$1.23K");
    expect(formatMoney(1230)).toBe("$1.23K");
    expect(formatMoney(999_999)).toBe("$999K");
    expect(formatMoney(999_999, "up")).toBe("$1M");
    expect(formatMoney(999.5, "up")).toBe("$1K");
  });

  it("continues with two-letter suffixes after T (M4a AC 15)", () => {
    expect(suffix(4)).toBe("T");
    expect(suffix(5)).toBe("aa");
    expect(suffix(6)).toBe("ab");
    expect(suffix(31)).toBe("ba");
    expect(formatMoney(999e12)).toBe("$999T");
    expect(formatMoney(999.5e12)).toBe("$999T");
    expect(formatMoney(999.5e12, "up")).toBe("$1aa");
    expect(formatMoney(1e15)).toBe("$1aa");
    expect(formatMoney(4.4e41)).toBe("$440ai");
    expect(formatMoney(1e300)).toBe("$1dr");
  });

  it("can show one decimal below $10", () => {
    expect(formatMoney(1.5, "down", true)).toBe("$1.5");
    expect(formatMoney(3, "down", true)).toBe("$3");
    expect(formatMoney(9.99, "down", true)).toBe("$9.9");
    expect(formatMoney(9.99, "up", true)).toBe("$10");
    expect(formatMoney(40, "down", true)).toBe("$40");
  });

  it("handles odd input", () => {
    expect(formatMoney(Number.POSITIVE_INFINITY)).toBe("$∞");
    expect(formatMoney(-1200)).toBe("-$1.2K");
  });
});

describe("formatCount and formatBonus", () => {
  it("show Blueprint counts without a dollar sign", () => {
    expect([0, 6, 999, 1000, 12_345, 1e6].map(formatCount)).toEqual(["0", "6", "999", "1K", "12.3K", "1M"]);
  });

  it("show the income bonus as a percentage up to +999%, then as a multiplier", () => {
    expect([0, 0.05 * 6, 0.05 * 7, 9.95, 9.99].map(formatBonus)).toEqual(["+0%", "+30%", "+35%", "+995%", "+999%"]);
    expect([10, 10.05, 10.3, 19, 998.95, 50_000].map(formatBonus)).toEqual(["×11", "×11", "×11.3", "×20", "×999.9", "×50K"]);
  });
});

describe("formatRate", () => {
  it("formats income per second", () => {
    expect(formatRate(1.5)).toBe("$1.5/s");
    expect(formatRate(3)).toBe("$3/s");
    expect(formatRate(45.6)).toBe("$45/s");
    expect(formatRate(1234)).toBe("$1.23K/s");
    expect(formatRate(6.666)).toBe("$6.6/s");
  });
});

describe("formatTime", () => {
  it("follows the style guide ranges", () => {
    expect(formatTime(1.5)).toBe("1.5 s");
    expect(formatTime(0.4)).toBe("0.4 s");
    expect(formatTime(2)).toBe("2 s");
    expect(formatTime(45)).toBe("45 s");
    expect(formatTime(200)).toBe("3m 20s");
    expect(formatTime(2 * 3600 + 5 * 60)).toBe("2h 05m");
    expect(formatTime(86400 + 4 * 3600)).toBe("1d 4h");
  });

  it("rounds up so a wait never shows as shorter than it is", () => {
    expect(formatTime(0.31)).toBe("0.4 s");
    expect(formatTime(31.2)).toBe("32 s");
    expect(formatTime(-3)).toBe("0 s");
  });
});

describe("formatHours", () => {
  it("shows whole hours short, anything else as a time", () => {
    expect(formatHours(7200)).toBe("2h");
    expect(formatHours(28_800)).toBe("8h");
    expect(formatHours(4320)).toBe("1h 12m");
    expect(formatHours(0)).toBe("0 s");
  });
});

describe("formatTimeMinutes", () => {
  it("shows seconds only under a minute", () => {
    expect(formatTimeMinutes(0)).toBe("0 s");
    expect(formatTimeMinutes(45)).toBe("45 s");
    expect(formatTimeMinutes(59)).toBe("59 s");
  });

  it("shows whole minutes from 1 minute up, rounded down", () => {
    expect(formatTimeMinutes(59.5)).toBe("1m");
    expect(formatTimeMinutes(60)).toBe("1m");
    expect(formatTimeMinutes(45 * 60 + 59)).toBe("45m");
    expect(formatTimeMinutes(3599)).toBe("59m");
    expect(formatTimeMinutes(3600)).toBe("1h 00m");
    expect(formatTimeMinutes(2 * 3600 + 5 * 60 + 30)).toBe("2h 05m");
    expect(formatTimeMinutes(100 * 60)).toBe("1h 40m");
    expect(formatTimeMinutes(86400 + 4 * 3600 + 59 * 60)).toBe("1d 4h");
  });

  it("handles bad input like formatTime", () => {
    expect(formatTimeMinutes(-5)).toBe("0 s");
    expect(formatTimeMinutes(Infinity)).toBe("—");
    expect(formatTimeMinutes(NaN)).toBe("—");
  });
});
