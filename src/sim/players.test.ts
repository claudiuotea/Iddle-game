import { describe, expect, it } from "vitest";
import { MIXES, PRESETS, VARIATION, findPreset, mixCounts, playerSeed, playerStreams, varyTraits } from "./players";

describe("presets and mixes", () => {
  it("the standard mix of 1,000 has exactly the planned numbers (M3 AC 19)", () => {
    expect(Object.fromEntries(mixCounts(MIXES.standard!, 1000).map((c) => [c.preset, c.count]))).toEqual({
      casual: 400,
      idle: 200,
      impulsive: 150,
      slow: 100,
      active: 100,
      optimizer: 50,
    });
  });

  it("always adds up to the crowd size, and rejects wrong weights and unknown presets (M3 AC 19)", () => {
    for (const total of [1, 7, 20, 99, 333, 1000]) {
      const counts = mixCounts(MIXES.standard!, total).map((c) => c.count);
      expect(counts.reduce((a, b) => a + b, 0)).toBe(total);
      expect(Math.min(...counts)).toBeGreaterThanOrEqual(0);
    }
    expect(() => mixCounts({ casual: 50, idle: 49 }, 100)).toThrow(/add up to 100/);
    expect(() => mixCounts({ casual: 50, payer: 50 }, 100)).toThrow(/unknown preset/);
    expect(() => mixCounts({ casual: 150, idle: -50 }, 100)).toThrow();
    expect(() => findPreset("nobody")).toThrow(/unknown preset/);
  });
});

describe("variation", () => {
  it("keeps every player within the spread around the preset", () => {
    const rates = new Set<number>();
    for (const preset of PRESETS) {
      for (let i = 0; i < 200; i++) {
        const t = varyTraits(preset, playerStreams(playerSeed(1, preset.id, i)).traits);
        expect(Math.abs(t.tapsPerSecond - preset.tapsPerSecond)).toBeLessThanOrEqual(preset.tapsPerSecond * VARIATION.tapsPerSecond + 1e-9);
        expect(Math.abs(t.lookSeconds - preset.lookSeconds)).toBeLessThanOrEqual(preset.lookSeconds * VARIATION.lookSeconds + 1e-9);
        expect(t.tapShare).toBeLessThanOrEqual(1);
        rates.add(t.lookSeconds);
      }
    }
    expect(rates.size).toBe(PRESETS.length * 200);
  });

  it("gives every player a different seed that depends only on base seed, preset and number", () => {
    const seeds = PRESETS.flatMap((p) => [1, 2].flatMap((base) => Array.from({ length: 1000 }, (_, i) => playerSeed(base, p.id, i))));
    expect(new Set(seeds).size).toBeGreaterThan(seeds.length - 5);
    expect(playerSeed(1, "active", 3)).toBe(playerSeed(1, "active", 3));
  });
});
