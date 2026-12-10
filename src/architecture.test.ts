/**
 * Guards the rule from docs/GDD.md §13: the core logic and content must run
 * headless (in the simulator) and be deterministic.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, ".");
const HEADLESS_DIRS = ["core", "content", "sim"];

/** `onlyIn`: the rule applies only to these dirs (default: all headless dirs). */
const FORBIDDEN: { pattern: RegExp; reason: string; onlyIn?: string[] }[] = [
  { pattern: /from\s+["']phaser["']/, reason: "imports Phaser" },
  { pattern: /from\s+["'](\.\.\/)+game\//, reason: "imports UI code from src/game" },
  { pattern: /\bMath\.random\s*\(/, reason: "uses Math.random() (use an Rng)" },
  { pattern: /\bDate\.now\s*\(/, reason: "reads the clock (pass time in)" },
  // The simulator may time its own run with performance.now(); the rules may not.
  { pattern: /\bperformance\.now\s*\(/, reason: "reads the clock (pass time in)", onlyIn: ["core", "content"] },
  { pattern: /\bnew\s+Date\s*\(/, reason: "reads the clock (pass time in)", onlyIn: ["core", "content"] },
  { pattern: /\b(window|document|localStorage)\./, reason: "uses browser APIs" },
];

/** Balance numbers of GDD §4.2 that must only appear in src/content (docs/milestones/M1.md AC 20). */
const BALANCE_NUMBERS = /(?<![\w.])(1\.08|1\.12|1\.13|0\.05|1500|1_500)(?![\w.])/;

/** Deposit and offline numbers of M2 (cap hours, cap prices, time thresholds) that must only appear in src/content (M2.md AC 19). */
const DEPOSIT_NUMBERS = /(?<![\w.])(60|1800|1_800|86400|86_400|2592000|2_592_000|2000|2_000|20000|20_000|100000|100_000|500000|500_000|2500000|2_500_000)(?![\w.])/;

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function listTsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules") return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listTsFiles(path);
    return name.endsWith(".ts") && !name.endsWith(".test.ts") ? [path] : [];
  });
}

describe("architecture", () => {
  for (const dir of HEADLESS_DIRS) {
    it(`src/${dir} has no UI, browser, clock or unseeded randomness`, () => {
      const problems: string[] = [];
      for (const file of listTsFiles(join(SRC, dir))) {
        // Comments may mention the forbidden calls (to explain the rule), so drop them first.
        const code = stripComments(readFileSync(file, "utf8"));
        for (const { pattern, reason, onlyIn } of FORBIDDEN) {
          if (onlyIn && !onlyIn.includes(dir)) continue;
          if (pattern.test(code)) problems.push(`${relative(SRC, file)} ${reason}`);
        }
      }
      expect(problems).toEqual([]);
    });
  }

  it("reads the wall clock only in src/game/clock.ts (so server time can replace it there)", () => {
    const problems = listTsFiles(SRC)
      .filter((file) => /\bDate\.now\b|\bnew\s+Date\s*\(\s*\)/.test(stripComments(readFileSync(file, "utf8"))))
      .map((file) => relative(SRC, file));
    expect(problems).toEqual([join("game", "clock.ts")]);
  });

  it("keeps the Garage balance numbers out of src/core", () => {
    const problems = listTsFiles(join(SRC, "core"))
      .filter((file) => BALANCE_NUMBERS.test(stripComments(readFileSync(file, "utf8"))))
      .map((file) => relative(SRC, file));
    expect(problems).toEqual([]);
  });

  it("keeps the deposit and offline numbers out of src/core", () => {
    const problems = listTsFiles(join(SRC, "core"))
      .filter((file) => DEPOSIT_NUMBERS.test(stripComments(readFileSync(file, "utf8"))))
      .map((file) => relative(SRC, file));
    expect(problems).toEqual([]);
  });
});
