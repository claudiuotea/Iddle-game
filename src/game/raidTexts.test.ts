import { describe, expect, it } from "vitest";
import { CONTENT } from "../content/fixture";
import { getRaids, openSafe, raidLayout, startRaid } from "../core/raid";
import { createInitialState, type GameState } from "../core/state";
import { ok } from "../core/testing";
import { energyMessage, energyText, notEnoughEnergy, raidBadge, raidEndTexts, raidLevelTexts, raidListNote, runningRaidTexts, safeText } from "./raidTexts";

const garage = createInitialState(1, CONTENT);
const yard: GameState = { ...garage, eraIndex: CONTENT.eras.findIndex((e) => e.id === CONTENT.raids.era) };
const withEnergy = (amount: number, refillSeconds = 0): GameState => ({ ...yard, energy: { amount, refillSeconds } });
const view = (s: GameState) => getRaids(s, CONTENT);

describe("the energy and the RAID button", () => {
  it("are not there before the raids' era", () => {
    expect(energyText(view(garage))).toBeNull();
    expect(raidBadge(view({ ...garage, energy: { amount: 10, refillSeconds: 0 } }))).toBe(false);
  });

  it("show the amount, the time to the next one and a mark when it is full", () => {
    const some = view(withEnergy(7, 300));
    expect([energyText(some), energyMessage(some), raidBadge(some)]).toEqual(["7/10", "Next energy in 15:00", false]);
    expect(raidListNote(some)).toBe("Your energy: 7/10, next in 15:00");
    const full = view(withEnergy(12));
    expect([energyText(full), energyMessage(full), raidBadge(full)]).toEqual(["12/10", "Your energy is full. Time for a raid!", true]);
    expect(raidListNote(full)).toBe("Your energy: 12/10");
  });

  it("mark a raid that waits", () => {
    expect(raidBadge(view(ok(startRaid(withEnergy(5), "safe", 1, CONTENT))))).toBe(true);
  });
});

describe("the levels", () => {
  it("say what is in the safes, with the alarms apart", () => {
    const levels = view(withEnergy(1)).levels.map((l) => ({ ...l, safes: l.safes.map((s) => ({ ...s, coins: s.safe.kind === "coins" ? s.safe.units * 1000 : 0 })) }));
    expect(levels.map(raidLevelTexts)).toEqual([
      { id: "safe", name: "Safe", energy: "1", alarms: "No alarm", risky: false, money: "6 × $2.5K", others: "3 empty", canStart: true },
      { id: "bold", name: "Bold", energy: "2", alarms: "Alarm in 1 of 9 safes", risky: true, money: "3 × $7K   3 × $3K", others: "1 with 2 energy   1 empty", canStart: false },
      { id: "reckless", name: "Reckless", energy: "3", alarms: "Alarm in 2 of 9 safes", risky: true, money: "2 × $25K   3 × $8K   2 × $3K", others: "", canStart: false },
    ]);
    expect(notEnoughEnergy(levels[1]!, view(withEnergy(1, 1140)))).toBe("You need 2 energy. Next one in 1:00");
  });
});

describe("a running raid", () => {
  it("says the loot and the real chance of an alarm, and lets you stop only after the first safe", () => {
    let s = ok(startRaid(withEnergy(5), "reckless", 1, CONTENT));
    const layout = raidLayout(s.raid!, CONTENT);
    expect(runningRaidTexts(view(s).raid!)).toMatchObject({ note: "Open up to 3 safes", loot: "Loot: nothing yet", risk: "Alarm: 2 of 9. It takes all the loot!", risky: true, stop: null });
    s = { ...s, raid: { ...s.raid!, unit: 1000 } };
    const [first, second] = layout.flatMap((safe, i) => (safe.kind === "coins" && safe.units === 8 ? [i] : []));
    s = ok(openSafe(s, first!, CONTENT));
    expect(runningRaidTexts(view(s).raid!)).toMatchObject({ note: "You can open 2 more safes", loot: "Loot: $8K", risk: "Alarm: 2 of 8. It takes all the loot!", stop: "Stop and keep $8K" });
    s = ok(openSafe(s, second!, CONTENT));
    expect(runningRaidTexts(view(s).raid!)).toMatchObject({ note: "You can open 1 more safe", risk: "Alarm: 2 of 7. It takes all the loot!", stop: "Stop and keep $16K" });
  });

  it("doesn't warn of an alarm that isn't there, and knows empty safes and energy", () => {
    const raid = view(ok(startRaid(withEnergy(5), "safe", 1, CONTENT))).raid!;
    expect(runningRaidTexts(raid)).toMatchObject({ risk: "No alarm here. Open them all!", risky: false });
    expect(runningRaidTexts({ ...raid, canStop: true, picksLeft: 2 }).stop).toBe("Stop with nothing");
    expect(runningRaidTexts({ ...raid, canStop: true, energy: 2 }).stop).toBe("Stop and keep 2 energy");
    expect(safeText({ safe: { kind: "energy", energy: 2 }, coins: 0 }).text).toBe("+2 energy");
  });
});

describe("the end of a raid", () => {
  const none = { coins: 0, energy: 0 };
  it("says what was won or left behind", () => {
    expect(raidEndTexts("stopped", { coins: 5000, energy: 2 }, none).headline).toBe("You got $5K and 2 energy!");
    expect(raidEndTexts("finished", none, none).headline).toBe("Nothing this time");
    expect(raidEndTexts("alarm", none, { coins: 5000, energy: 0 })).toEqual({ headline: "Alarm! You had to run.", note: "Left behind: $5K" });
    expect(raidEndTexts("alarm", none, none).note).toBe("You had no loot yet.");
  });
});
