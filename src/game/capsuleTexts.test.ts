import { describe, expect, it } from "vitest";
import type { CapsuleView } from "../core/capsule";
import { capsuleButtonTexts, capsuleSheetTexts } from "./capsuleTexts";

const home: CapsuleView = { open: true, flights: [{ hours: 2, pays: 1_239 }, { hours: 8, pays: 5e6 }], flight: null };
const away = (secondsLeft: number): CapsuleView => ({ ...home, flight: { flightSeconds: 7200, secondsLeft, pays: 1_239, landed: secondsLeft === 0 } });

describe("capsule texts (M5c)", () => {
  it("has no button before its era", () => {
    expect(capsuleButtonTexts({ ...home, open: false })).toBeNull();
  });

  it("offers the flights with their rewards, never rounded up", () => {
    expect(capsuleButtonTexts(home)).toEqual({ kind: "home", label: "CAPSULE" });
    expect(capsuleSheetTexts(home)).toMatchObject({ kind: "home", flights: [{ hours: 2, title: "2 hours", pays: "+$1.23K" }, { hours: 8, pays: "+$5M" }] });
  });

  it("counts down, then waits to be collected", () => {
    expect(capsuleButtonTexts(away(5400))).toEqual({ kind: "flying", label: "1h 30m" });
    expect(capsuleSheetTexts(away(5400))).toMatchObject({ kind: "flying", flights: [], status: "Back in 1h 30m", progress: 0.25, reward: "Brings $1.23K" });
    expect(capsuleButtonTexts(away(0))).toEqual({ kind: "back", label: "BACK!" });
    expect(capsuleSheetTexts(away(0))).toMatchObject({ kind: "back", progress: 1, reward: "COLLECT $1.23K" });
  });
});
