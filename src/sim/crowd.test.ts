import { describe, expect, it } from "vitest";
import { CONTENT } from "../content/fixture";
import { defaultWorkers, mixJobs, presetJobs, runCrowd, runJob } from "./crowd";
import { playedEras, summarize } from "./metrics";
import { MIXES } from "./players";
import { crowdTable, detailsText, targetTable, toJson } from "./report";
import type { SimOptions } from "./simulate";
import { bandOf, judge } from "./targets";
import { slowed } from "./testing";

const OPTIONS: SimOptions = { content: slowed(CONTENT), seed: 1, mode: "fast", until: { kind: "era", era: "garage" } };

describe("runCrowd", () => {
  it("gives identical results, in player order, for any number of workers (M3 AC 10)", async () => {
    const jobs = mixJobs(MIXES.standard!, 60, OPTIONS);
    const alone = jobs.map(runJob);
    for (const workers of [1, 2, 4, 8]) expect(await runCrowd(jobs, workers)).toEqual(alone);
    expect(alone.map((r) => `${r.preset}:${r.player}`)).toEqual(jobs.map((j) => `${j.traits.id}:${j.player}`));
  }, 20_000);

  it("a preset gives the same players alone and together with others; another seed gives others (M3 AC 10)", () => {
    const mixed = mixJobs(MIXES.standard!, 40, OPTIONS).map(runJob).filter((r) => r.preset === "idle");
    expect(presetJobs("idle", 8, OPTIONS).map(runJob)).toEqual(mixed);
    expect(presetJobs("idle", 8, { ...OPTIONS, seed: 2 }).map(runJob)).not.toEqual(mixed);
  });

  it("passes errors of a worker on, and rejects a bad number of workers", async () => {
    const broken = { ...OPTIONS, content: { ...OPTIONS.content, eras: [] } };
    await expect(runCrowd(presetJobs("idle", 40, broken), 2)).rejects.toThrow(/no era/);
    await expect(runCrowd([], 0)).rejects.toThrow(RangeError);
    expect(defaultWorkers()).toBeGreaterThanOrEqual(1);
    expect(defaultWorkers()).toBeLessThanOrEqual(8);
  }, 20_000);
});

describe("report", () => {
  it("shows every §3.7 metric and the target table (M3 AC 14, 20)", () => {
    const crowds = ["active", "casual"].map((id) => summarize(id, id, playedEras(presetJobs(id, 20, OPTIONS).map(runJob), "garage"), bandOf));
    const first = crowdTable(crowds);
    for (const text of ["too fast", "too slow", "unfinished", "fastest 1%", "median", "slowest 10%", "Active time", "Elapsed time", "stall: median"]) {
      expect(first).toContain(text);
    }
    const details = detailsText(crowds[1]!);
    for (const text of [
      "Goal", "Longest stall", "nothing affordable", "First purchase", "First mechanic", "Visits until the goal", "without a meaningful purchase",
      "Final levels", "speed-up taps", "from the deposit", "collected per return", "fill time lost", "Deposit cap at the end", "Analytics events",
      "Where stalls happen", "unlock scooter", "Estimated income per second", "Fastest: player casual:", "Slowest: player casual:",
    ]) {
      expect(details).toContain(text);
    }
    const targets = targetTable(judge(crowds, OPTIONS.content, OPTIONS.content.eras[0]!));
    expect(targets).toMatch(/RULES[^]*(PASS|MISS)[^]*GUIDELINES[^]*(OK|OUTSIDE)/);
    expect(details + first + targets).not.toMatch(/NaN|undefined/);
  });

  it("writes never-reached times as null in JSON", () => {
    expect(JSON.parse(toJson({ a: Infinity, b: 1 }))).toEqual({ a: null, b: 1 });
  });
});
