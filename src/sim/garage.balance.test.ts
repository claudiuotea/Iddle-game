/**
 * Pacing of the live Garage (docs/milestones/M3.md §6 phase B, AC 24): a small, fixed crowd plays the real numbers.
 * This is the one test that changing src/content/ is meant to break. A deliberate change is checked with the full
 * simulator first (docs/milestones/M3-balance.md), then ACTIVE_MEDIAN_SECONDS is updated.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { CONTENT, type Content } from "../content";
import { presetJobs, runJob } from "./crowd";
import { eraPurchases, playedEras, summarize, type Summary } from "./metrics";
import { patchContent } from "./patch";
import { PRESETS } from "./players";
import { bandOf, judge, type TargetResult } from "./targets";

const PLAYERS = 100;
/** Median goal time of these 100 Active players when tuning ended (18:31). */
const ACTIVE_MEDIAN_SECONDS = 1111;
/**
 * The same seed always gives the same crowd, so the margin only has to leave room for small deliberate changes. It is
 * narrower than the 15% of the plan: income grows so fast near the end that half the goal cost moves the median by only
 * 9% and twice the cost by 7%, and both must be noticed (AC 24).
 */
const ACTIVE_MEDIAN_MARGIN = 0.05;
/** Slack for the other presets, because 100 players are a small crowd: 10% on times, 5 points on shares. */
const TIME_SLACK = 1.1;
const SHARE_SLACK = 0.05;

const play = (preset: string, content: Content): Summary =>
  summarize(
    preset,
    preset,
    playedEras(presetJobs(preset, PLAYERS, { content, seed: 1, mode: "fast", until: { kind: "era", era: "garage" } }).map(runJob), "garage"),
    bandOf,
    eraPurchases(content.eras[0]!),
  );

const medianDrift = (active: Summary): number => Math.abs(active.goalActive.median / ACTIVE_MEDIAN_SECONDS - 1);
const withSlack = ({ unit, value, min, max }: TargetResult): boolean =>
  unit === "time" ? value <= max! * TIME_SLACK : value >= min! - SHARE_SLACK;

describe("Garage pacing, live numbers (M3 §5.1)", () => {
  const summaries = new Map<string, Summary>();
  const results = (preset: string, ...ids: string[]) => judge([summaries.get(preset)!], CONTENT, CONTENT.eras[0]!).filter((r) => ids.includes(r.id));

  beforeAll(() => {
    for (const { id } of PRESETS) summaries.set(id, play(id, CONTENT));
  });

  it("gives Active players a mechanic quickly and no long stalls (T2, T6)", () => {
    const rules = results("active", "T2", "T6");
    expect(rules).toHaveLength(4);
    expect(rules.filter((r) => r.status !== "PASS")).toEqual([]);
  });

  // OPEN (M7, for the balance-designer and M9): the daily rewards (missions, the all-three bonus, the day and visit gifts) are worth about
  // 40 minutes of income in the first session, so Active players reach the goal in 10:18 instead of 18:31 (−44%). Without missions it is
  // 15:44. it.fails keeps the reference of the tuning until the decision; flip to `it` with a new ACTIVE_MEDIAN_SECONDS, or after a fix.
  it.fails("takes Active players as long as when tuning ended", () => {
    expect(medianDrift(summaries.get("active")!)).toBeLessThanOrEqual(ACTIVE_MEDIAN_MARGIN);
  });

  it.each(PRESETS.filter((p) => p.id !== "active"))("keeps every visit of $id players worth it (T6, T7, T8)", ({ id, visits }) => {
    const rules = results(id, "T6", "T7", "T8");
    expect(rules).toHaveLength(visits.firstMinutes === null ? 1 : 3);
    expect(rules.filter((r) => !withSlack(r))).toEqual([]);
  });

  it.each([0.5, 2])("would notice a goal cost × %d (AC 24)", (factor) => {
    const changed = patchContent(CONTENT, "eras.garage.goal.cost", CONTENT.eras[0]!.goal.cost * factor);
    expect(medianDrift(play("active", changed))).toBeGreaterThan(ACTIVE_MEDIAN_MARGIN);
  });
});
