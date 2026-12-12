import { describe, expect, it } from "vitest";
import type { AwayReport } from "../core/offline";
import { createInitialState } from "../core/state";
import { getDepositView } from "../core/view";
import { ReturnFlow } from "./ui/ReturnFlow";

/** GDD §5.2 rule 3: no era change while "Welcome back" is open. The moving screen (and everything else) closes first. */
describe("ReturnFlow", () => {
  function setup(amount: number) {
    const calls: string[] = [];
    const modal = { isOpen: false, shown: null, show: () => calls.push("welcome back") };
    const flow = new ReturnFlow({
      modal: modal as never,
      chip: { filled: () => calls.push("chip") } as never,
      toast: { show: () => calls.push("toast") } as never,
      deposit: () => ({ ...getDepositView(createInitialState(1)), amount }),
      closeEverythingElse: () => calls.push("close everything"),
    });
    return { flow, calls };
  }
  const report = (awaySeconds: number) => ({ mode: "deposit", awaySeconds, earned: 500, notStoredSeconds: 0 }) as AwayReport;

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
});
