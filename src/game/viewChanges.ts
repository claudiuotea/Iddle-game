/** What changed between two frames and deserves feedback (garage-screen.md §9). Pure. */
import type { GarageView } from "../core/view";

export interface LineChange {
  /** Position of the card. */
  index: number;
  /** "SPEED ×2" or "PAY ×2": a bonus level was reached. */
  bonus: string | null;
  unlocked: boolean;
  /** The next locked line: it can be unlocked now. */
  revealed: boolean;
  hired: boolean;
}

/** The lines that changed. Nothing when the two views show different lines (another era). */
export function lineChanges(prev: GarageView, view: GarageView): LineChange[] {
  return view.lines.flatMap((line, index) => {
    const before = prev.lines[index];
    if (!before || before.id !== line.id) return [];
    let bonus: string | null = null;
    if (before.nextMilestone !== null && line.level >= before.nextMilestone.level && before.status !== "locked") {
      // Several milestones at once (×10, MAX) multiply: show the real bonus. With both kinds at once, the speed-up.
      const speedUp = Math.round(before.repairSeconds / line.repairSeconds);
      const payUp = Math.round(line.basePayPerRepair / before.basePayPerRepair);
      bonus = speedUp > 1 ? `SPEED ×${speedUp}` : `PAY ×${payUp}`;
    }
    const change: LineChange = {
      index,
      bonus,
      unlocked: before.status === "locked" && line.status !== "locked",
      revealed: !before.isNextUnlock && line.isNextUnlock && before.status === "locked",
      hired: before.status === "manual" && line.status === "automated",
    };
    return change.bonus !== null || change.unlocked || change.revealed || change.hired ? [change] : [];
  });
}

/** Any part of the income line went up: the mechanics' income, or the income by hand. */
export function incomeGrew(prev: GarageView, view: GarageView): boolean {
  const NOISE = 1e-9;
  return view.incomePerSecond > prev.incomePerSecond + NOISE || view.handIncomePerSecond > prev.handIncomePerSecond + NOISE;
}
