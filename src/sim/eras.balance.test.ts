/**
 * Serious problems in the live numbers of all eras (docs/milestones/M4a.md §7, AC 24): a small, fixed crowd plays until
 * the goal of the first Galaxy. Like garage.balance.test.ts, changing src/content/ may break this one. It judges no
 * lengths: those are rough until M9. The full check is `npm run sim -- --until galaxy`.
 */
import { describe, expect, it } from "vitest";
import { CONTENT, type Content } from "../content";
import { presetJobs, runJob } from "./crowd";
import { findProblems, type Crowd } from "./eras";
import { patchContent } from "./patch";
import { typicalStart } from "../core/eraStart";

const PLAYERS = 25;
/** The most common type, the one with the fewest visits, the one closest to the limits, and the one who could get stuck. */
const TYPES = ["casual", "idle", "impulsive", "neverSaves"];

const play = (id: string, content: Content): Crowd => ({
  id,
  name: id,
  runs: presetJobs(id, PLAYERS, { content, seed: 1, mode: "fast", until: { kind: "era", era: "galaxy" } }).map(runJob),
});
const blocking = (crowd: Crowd, content: Content) => findProblems([crowd], content).filter((c) => c.blocks);

describe("all eras, live numbers (M4a §7)", () => {
  it.each(TYPES)("%s players never get stuck and have something to do (S1, S3, S4)", (id) => {
    const crowd = play(id, CONTENT);
    expect(blocking(crowd, CONTENT)).toEqual([]);
    expect(crowd.runs.every((r) => r.eras.length === CONTENT.eras.length && r.eras.every((e) => e.finished))).toBe(true);
  });

  it("would notice an era that gets far too long: the Orbit goal × 30 (AC 24)", () => {
    const orbit = CONTENT.eras.find((e) => e.id === "orbit")!;
    const changed = patchContent(CONTENT, "eras.orbit.goal.cost", orbit.goal.cost * 30);
    const runs = presetJobs("impulsive", PLAYERS, { content: changed, seed: 1, mode: "fast", until: { kind: "era", era: "orbit" }, start: typicalStart("orbit", changed) }).map(runJob);
    const ids = new Set(blocking({ id: "impulsive", name: "impulsive", runs }, changed).map((c) => `${c.id} ${c.era}`));
    expect(ids).toContain("S3 Orbit");
  });
});
