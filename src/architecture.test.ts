/**
 * Guards the rule from docs/GDD.md §13: the core logic and content must run
 * headless (in the simulator) and be deterministic.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { CONTENT as LIVE } from "./content";
import { CONTENT as FIXTURE } from "./content/fixture";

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

/**
 * Numbers core may use whatever the content says: whole numbers up to 10, and units (time, rounding).
 * Everything else that appears in the era, line, deposit, offline, tap or era change content belongs in src/content only.
 */
const SMALL_WHOLE_NUMBER = 10;
const UNIT_CONSTANTS = new Set([24, 100, 1000, 3600]);

/** Every number inside a value (objects and arrays included). */
function numbersIn(value: unknown): number[] {
  if (typeof value === "number") return [value];
  if (typeof value === "object" && value !== null) return Object.values(value).flatMap(numbersIn);
  return [];
}

/** Balance numbers of the live content and of the test fixture. */
const BALANCE_NUMBERS = new Set(
  [LIVE, FIXTURE]
    .flatMap((c) => numbersIn([c.eras, c.lines, c.deposit, c.offline, c.taps, c.prestige, c.help, c.turbo, c.raids]))
    .filter((n) => !(Number.isInteger(n) && n <= SMALL_WHOLE_NUMBER) && !UNIT_CONSTANTS.has(n)),
);

/** The balance numbers a piece of code contains as literals (1500, 1_500 and 1.5e3 are the same number). */
function balanceNumbersIn(code: string): number[] {
  const literals = code.match(/(?<![\w.$])(?:\d[\d_]*)?\.?\d[\d_]*(?:e[+-]?\d+)?(?![\w$])/gi) ?? [];
  return literals.map((l) => Number(l.replaceAll("_", ""))).filter((n) => BALANCE_NUMBERS.has(n));
}

/**
 * Two kinds of ordinary numbers that can equal a balance number by chance: named unit constants
 * (const SECONDS_PER_MINUTE = 60) and the bit shifts of the random number generator (t >>> 15).
 */
function stripOrdinaryNumbers(code: string): string {
  return code.replace(/\bconst [A-Z]+_PER_[A-Z]+ = [\d_]+;/g, "").replace(/>>>?\s*\d+/g, "");
}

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

  it("keeps the balance numbers of the content out of src/core", () => {
    const problems = listTsFiles(join(SRC, "core"))
      .map((file) => ({ file: relative(SRC, file), numbers: balanceNumbersIn(stripOrdinaryNumbers(stripComments(readFileSync(file, "utf8")))) }))
      .filter((p) => p.numbers.length > 0);
    expect(problems).toEqual([]);
  });

  it("never uses the simulator's averaged play in the game", () => {
    const problems = [...listTsFiles(join(SRC, "game")), join(SRC, "main.ts")]
      .filter((file) => /\btickWithPlay\b|\bSteadyPlay\b/.test(stripComments(readFileSync(file, "utf8"))))
      .map((file) => relative(SRC, file));
    expect(problems).toEqual([]);
  });

  it("imports the live content into the simulator only in run.ts (everything else gets it passed in)", () => {
    const problems = listTsFiles(join(SRC, "sim"))
      .filter((file) => /^import(?! type)[^;]*\bCONTENT\b[^;]*from/m.test(stripComments(readFileSync(file, "utf8"))))
      .map((file) => relative(SRC, file));
    expect(problems).toEqual([join("sim", "run.ts")]);
  });

  it("finds balance numbers however they are written", () => {
    expect(balanceNumbersIn("x * 1.08 + 1_500 + 86400 + 2.5e6 + .05")).toEqual([1.08, 1500, 86400, 2_500_000, 0.05]);
    expect(balanceNumbersIn("a1500 + 1000 * 3600 + 15000.5 + 10")).toEqual([]);
    // Line rules and era change.
    expect(balanceNumbersIn("level >= 75 || level === 200; goal * 0.15")).toEqual([75, 200, 0.15]);
    // Only a named unit and a shift are let through, not the same number elsewhere.
    expect(balanceNumbersIn(stripOrdinaryNumbers("const SECONDS_PER_MINUTE = 60; t >>> 15; x * 60 + 15"))).toEqual([60, 15]);
  });

  it("uses the test fixture only in tests", () => {
    const problems = listTsFiles(SRC)
      .filter((file) => /["'][^"']*\/fixture["']/.test(stripComments(readFileSync(file, "utf8"))))
      .map((file) => relative(SRC, file));
    expect(problems).toEqual([]);
  });
});

describe("logic in src/game that is tested without a screen", () => {
  const FILES = ["GameSession.ts", "confirmGuard.ts", "eraTexts.ts", "messages.ts", "screenTexts.ts", "viewChanges.ts", "ui/eraLook.ts", "ui/lineArt.ts"];

  it.each(FILES)("%s doesn't load Phaser or touch the page", (file) => {
    const code = stripComments(readFileSync(join(SRC, "game", file), "utf8"));
    expect(code).not.toMatch(/import\s+(?!type\b)[^;]*from\s+["']phaser["']/);
    expect(code).not.toMatch(/\b(window|document|localStorage)\./);
    expect(code).not.toMatch(/\b(Date|performance)\.now\s*\(|\bMath\.random\s*\(/);
  });
});
