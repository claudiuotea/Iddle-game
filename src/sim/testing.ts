/** Helpers for the simulator tests. */
import type { Content } from "../content";
import type { EraMetrics, RunMetrics } from "./metrics";
import { patchContent } from "./patch";

const SLOWED_PAY = 0.06;
const SLOWED_GOAL = 1_500_000;

/** The content slowed to an era of roughly 20 minutes: pay × 0.06 and a $1.5M goal (docs/milestones/M3.md §8.3). */
export function slowed(content: Content): Content {
  const era = content.eras[0]!;
  const slower = era.lines.reduce((c, l) => patchContent(c, `eras.${era.id}.lines.${l.id}.basePay`, l.basePay * SLOWED_PAY), content);
  return patchContent(slower, `eras.${era.id}.goal.cost`, SLOWED_GOAL);
}

/** A run with the values of its first era next to the totals. */
export function withFirstEra<T extends RunMetrics>(run: T): T & EraMetrics {
  return { ...run, ...run.eras[0]! };
}
