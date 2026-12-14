import { describe, expect, it } from "vitest";
import type { AwayReport } from "../core/offline";
import { createInitialState } from "../core/state";
import { getDepositView } from "../core/view";
import { ReturnFlow } from "./ui/ReturnFlow";

/** GDD §5.2 rule 3: no era change while "Welcome back" is open. The moving screen (and everything else) closes first. */
describe("ReturnFlow", () => {
  function setup(amount: number, newsDue = false) {
    const calls: string[] = [];
    const rested: boolean[] = [];
    const modal = { isOpen: false, shown: null, show: () => calls.push("welcome back") };
    const flow = new ReturnFlow({
      modal: modal as never,
      chip: { filled: () => calls.push("chip") } as never,
      toast: { show: () => calls.push("toast") } as never,
      deposit: () => ({ ...getDepositView(createInitialState(1)), amount }),
      closeEverythingElse: () => calls.push("close everything"),
      newsDue: () => newsDue,
      news: (r) => {
        rested.push(r);
        return null;
      },
    });
    return { flow, calls, rested, modal };
  }
  const report = (awaySeconds: number, extra: Partial<AwayReport> = {}) =>
    ({ mode: "deposit", awaySeconds, earned: 500, notStoredSeconds: 0, raidRestEnded: false, raidIds: [], ...extra }) as AwayReport;

  it("closes every other screen before it shows Welcome back", () => {
    const { flow, calls } = setup(500);
    expect(flow.show(report(3 * 3600))).toBe(true);
    expect(calls).toEqual(["close everything", "welcome back"]);
  });

  it("leaves the open screen alone after a short absence", () => {
    const { flow, calls } = setup(500);
    expect(flow.show(report(90))).toBe(false);
    expect(calls).toEqual(["chip"]);
  });

  it("opens for raid news alone: an empty deposit, a short absence, or a changed clock (M6b AC 11)", () => {
    expect(setup(0, true).flow.show(report(90))).toBe(true);
    expect(setup(0, true).flow.show(report(0, { mode: "none", clock: "backward" }))).toBe(true);
    expect(setup(0, false).flow.show(report(3 * 3600))).toBe(false);
  });

  it("doesn't open for a rest that ended alone, but passes it on when it opens anyway (decision D6)", () => {
    const alone = setup(0, false);
    expect(alone.flow.show(report(3 * 3600, { raidRestEnded: true }))).toBe(false);
    expect(alone.calls).not.toContain("welcome back");
    const withDeposit = setup(500, false);
    expect(withDeposit.flow.show(report(3 * 3600, { raidRestEnded: true }))).toBe(true);
    expect(withDeposit.rested).toEqual([true]);
  });

  it("keeps the rest line while it stays open over more absences", () => {
    const { flow, rested, modal } = setup(500, true);
    flow.show(report(3 * 3600, { raidRestEnded: true }));
    modal.isOpen = true;
    flow.show(report(60));
    expect(rested).toEqual([true, true]);
  });
});
