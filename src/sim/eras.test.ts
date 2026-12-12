import { describe, expect, it } from "vitest";
import { CONTENT } from "../content/fixture";
import { presetJobs, runCrowd, runJob } from "./crowd";
import { eraRows, findProblems, repeatRows, runRows, type Crowd } from "./eras";
import type { CrowdRun, EraMetrics, RepeatRun } from "./metrics";
import { eraTables, playerText, problemTable, repeatTable, runTable } from "./report";
import type { SimOptions } from "./simulate";
import { slowedEras } from "./testing";

const DAYS_12: SimOptions = { content: slowedEras(CONTENT), seed: 1, mode: "fast", until: { kind: "days", days: 12 } };
const DAY = 86_400;
const real: CrowdRun[] = presetJobs("active", 10, DAYS_12).map(runJob);
const crowd = (runs: CrowdRun[], id = "active"): Crowd => ({ id, name: id, runs });

/** The first real player, with every visit worth it. */
const worth = <T extends EraMetrics | RepeatRun>(e: T): T => ({ ...e, visitsWithPurchase: e.visits, longestEmptyRun: 0 });
const good: CrowdRun = { ...real[0]!, eras: real[0]!.eras.map(worth), repeats: real[0]!.repeats.map(worth) };
/** 100 such players; `change` edits some of them. */
const hundred = (change: (run: CrowdRun, i: number) => CrowdRun = (r) => r): Crowd => crowd(Array.from({ length: 100 }, (_, i) => change(good, i)));
const inEra = (run: CrowdRun, index: number, changes: Partial<EraMetrics>): CrowdRun => ({ ...run, eras: run.eras.map((e, i) => (i === index ? { ...e, ...changes } : e)) });
const inRepeats = (run: CrowdRun, changes: Partial<RepeatRun>): CrowdRun => ({ ...run, repeats: run.repeats.map((r) => ({ ...r, ...changes })) });
const blocking = (...crowds: Crowd[]) => findProblems(crowds, CONTENT).filter((c) => c.blocks).map((c) => `${c.id} ${c.title} ${c.era}`.trim());

describe("serious problems (M4a §7)", () => {
  it("a normal crowd has none", () => {
    expect(blocking(hundred())).toEqual([]);
  });

  it("S1: one stuck player is enough, in any era", () => {
    const stuck = (index: number) => hundred((r, i) => (i === 0 ? inEra(r, index, { elapsed: 31 * DAY }) : r));
    expect(blocking(stuck(0))).toEqual(["S1 players stuck in an era Garage"]);
    expect(blocking(stuck(1))).toEqual(["S1 players stuck in an era Yard"]);
    expect(blocking(hundred((r, i) => (i === 0 ? { ...inEra(r, 2, { finished: false }), gaveUp: true } : r)))).toEqual(["S1 players stuck in an era Moon"]);
    // The days were over: not stuck.
    expect(blocking(hundred((r, i) => (i === 0 ? inEra(r, 2, { finished: false }) : r)))).toEqual([]);
    expect(blocking(hundred((r, i) => (i === 0 ? inRepeats(r, { elapsed: 31 * DAY }) : r)))).toEqual(["S1 players stuck in an era Moon 2 and later"]);
  });

  it("S1: more than 5% leave an era's first visit without a mechanic", () => {
    const late = (players: number, index: number) =>
      hundred((r, i) => (i < players ? inEra(r, index, { timeline: r.eras[index]!.timeline.map((e) => ({ ...e, visit: 2 })) }) : r));
    expect(blocking(late(5, 1))).toEqual([]);
    expect(blocking(late(6, 1))).toEqual(["S1 first visit without a mechanic Yard"]);
    // The Garage has its own rule (T8).
    expect(blocking(late(6, 0))).toEqual([]);
  });

  it("S2: waiting pays when it is more than 5% faster", () => {
    const faster = (factor: number, id = "activeWaits") => crowd(hundred().runs.map((r) => inEra(r, 2, { elapsed: (r.eras[2]!.start.elapsed + r.eras[2]!.elapsed) * factor - r.eras[2]!.start.elapsed })), id);
    expect(blocking(hundred(), faster(0.951))).toEqual([]);
    expect(blocking(hundred(), faster(0.949))).toEqual(["S2 waiting before every era change is faster by"]);
    // Waiting only once is judged on its own, also next to the other one.
    expect(blocking(hundred(), faster(0.951, "activeWaitsOnce"))).toEqual([]);
    expect(blocking(hundred(), faster(1.1), faster(0.949, "activeWaitsOnce"))).toEqual(["S2 waiting before the first era change is faster by"]);
    expect(findProblems([faster(0.5)], CONTENT).some((c) => c.id === "S2")).toBe(false);
  });

  it("S3: more than 40% empty visits, or 1 in 100 players with more than 6 in a row", () => {
    expect(blocking(hundred((r) => inEra(r, 1, { visits: 10, visitsWithPurchase: 6 })))).toEqual([]);
    expect(blocking(hundred((r, i) => inEra(r, 1, { visits: 10, visitsWithPurchase: i === 0 ? 5 : 6 })))).toEqual(["S3 visits without a purchase Yard"]);
    const row = (length: number) => hundred((r, i) => (i === 0 ? inEra(r, 2, { longestEmptyRun: length }) : r));
    expect(blocking(row(6))).toEqual([]);
    expect(blocking(row(7))).toEqual(["S3 over 6 such visits in a row Moon"]);
    expect(blocking(hundred((r, i) => (i === 0 ? inRepeats(r, { longestEmptyRun: 7 }) : r)))).toEqual(["S3 over 6 such visits in a row Moon 2 and later"]);
  });

  it("S4: a broken rule, or money above 1e100 or not a number", () => {
    expect(blocking(hundred((r, i) => (i === 0 ? { ...r, brokenRules: ["no purchase is free"] } : r)))).toEqual(["S4 broken: no purchase is free"]);
    for (const highestCoins of [1.1e100, Infinity, NaN]) {
      expect(blocking(hundred((r, i) => (i === 0 ? { ...r, total: { ...r.total, highestCoins } } : r)))).toEqual(["S4 highest money"]);
    }
  });
});

describe("tables per era", () => {
  it("count only players who reached the era", () => {
    const some = crowd(real.map((r, i) => (i < 4 ? { ...r, eras: r.eras.slice(0, 1), repeats: [] } : r)));
    expect(eraRows([some], CONTENT).map((r) => [r.era, r.players])).toEqual([["garage", 10], ["yard", 6], ["moon", 6]]);
    expect(repeatRows([some])[0]).toMatchObject({ players: 6 });
    expect(eraRows([crowd(real.map((r) => ({ ...r, eras: r.eras.slice(0, 1) })))], CONTENT)).toHaveLength(1);
    // The others haven't finished the last era.
    expect(runRows([some], CONTENT)[0]!.allErasDone).toMatchObject({ median: expect.any(Number), p90: Infinity });
  });

  it("show every value without gaps", () => {
    const name = (id: string) => id;
    const rows = [crowd(real)];
    const text = [
      eraTables(eraRows(rows, CONTENT), name), repeatTable(repeatRows(rows), "Moon"), runTable(runRows(rows, CONTENT), "Moon"),
      problemTable(findProblems(rows, CONTENT)), playerText("Active", 0, real[0]!, name),
    ].join("\n");
    for (const part of ["GARAGE", "YARD", "MOON 2 AND LATER", "empty visits", "Blueprints", "first Moon finished", "SERIOUS PROBLEMS", "none", "Era change:", "run 2"]) expect(text).toContain(part);
    expect(text).not.toMatch(/NaN|undefined/);
  });

  it("are the same for any number of workers (AC 17)", async () => {
    const jobs = ["casual", "neverSaves", "activeWaits"].flatMap((id) => presetJobs(id, 8, DAYS_12));
    const alone = await runCrowd(jobs, 1);
    for (const workers of [2, 4]) expect(await runCrowd(jobs, workers)).toEqual(alone);
  }, 20_000);
});
