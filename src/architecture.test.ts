/**
 * Guards the rule from docs/GDD.md §13: the core logic and content must run
 * headless (in the simulator) and be deterministic.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, ".");
const HEADLESS_DIRS = ["core", "content", "sim"];

const FORBIDDEN: { pattern: RegExp; reason: string }[] = [
  { pattern: /from\s+["']phaser["']/, reason: "imports Phaser" },
  { pattern: /from\s+["'](\.\.\/)+game\//, reason: "imports UI code from src/game" },
  { pattern: /\bMath\.random\s*\(/, reason: "uses Math.random() (use an Rng)" },
  { pattern: /\bDate\.now\s*\(/, reason: "reads the clock (pass time in)" },
  { pattern: /\b(window|document|localStorage)\./, reason: "uses browser APIs" },
];

function listTsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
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
        const code = readFileSync(file, "utf8")
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .replace(/(^|[^:])\/\/.*$/gm, "$1");
        for (const { pattern, reason } of FORBIDDEN) {
          if (pattern.test(code)) problems.push(`${relative(SRC, file)} ${reason}`);
        }
      }
      expect(problems).toEqual([]);
    });
  }
});
