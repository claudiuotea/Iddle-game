import { describe, expect, it } from "vitest";
import { CONTENT } from "../content/fixture";
import { getRaids, openSafe, raidLayout, raidLootCap, startRaid } from "../core/raid";
import { createInitialState, type GameState } from "../core/state";
import { ok } from "../core/testing";
import {
  BAG_FULL,
  bagName,
  energyMessage,
  energyText,
  PICK_A_BAG,
  notEnoughEnergy,
  pickBagRefusal,
  raidButtonTexts,
  raidEndTexts,
  raidLevelTexts,
  raidListNote,
  restLine,
  restTexts,
  restingMessage,
  runningRaidTexts,
  safeText,
  stakeNote,
  stakeTexts,
  stakeTooBig,
} from "./raidTexts";

const garage = createInitialState(1, CONTENT);
const yard: GameState = { ...garage, eraIndex: CONTENT.eras.findIndex((e) => e.id === CONTENT.raids.era) };
const withEnergy = (amount: number, refillSeconds = 0): GameState => ({ ...yard, energy: { amount, refillSeconds } });
const view = (s: GameState) => getRaids(s, CONTENT);
/** The green "!" on the RAID button. */
const raidBadge = (v: ReturnType<typeof view>) => raidButtonTexts(v)?.badge === "go";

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
  /** Coins of 1000 per unit, times the bag size, so the texts are easy to read. */
  const readable = (s: GameState) =>
    view(s).levels.map((l) => ({
      ...l,
      safes: l.safes.map((x) => ({ ...x, coins: x.safe.kind === "coins" ? x.safe.units * 1000 : 0 })),
      stakes: l.stakes.map((b) => ({ ...b, safes: b.safes.map((x) => ({ ...x, coins: x.safe.kind === "coins" ? x.safe.units * 1000 * b.stake : 0 })) })),
    }));

  it("say what is in the safes, with the alarms apart", () => {
    const levels = readable(withEnergy(1));
    expect(levels.map((l) => raidLevelTexts(l))).toEqual([
      { id: "safe", name: "Safe", go: "RAID", energy: "1", battery: true, alarms: "No alarm", risky: false, money: "6 × $2.5K", others: "3 empty", canStart: true },
      { id: "bold", name: "Bold", go: "RAID", energy: "2", battery: true, alarms: "Alarm in 1 of 9 safes", risky: true, money: "3 × $7K   3 × $3K", others: "1 with 2 energy   1 empty", canStart: false },
      { id: "reckless", name: "Reckless", go: "RAID", energy: "3", battery: true, alarms: "Alarm in 2 of 9 safes", risky: true, money: "2 × $25K   3 × $8K   2 × $3K", others: "", canStart: false },
    ]);
    expect(notEnoughEnergy(2, view(withEnergy(1, 1140)))).toBe("You need 2 energy. Next one in 1:00");
  });

  it("follow the chosen bag size: amounts, the RAID label, its energy and the warning on risky levels", () => {
    const levels = readable(withEnergy(10));
    expect(raidLevelTexts(levels[1]!, 3)).toMatchObject({ go: "RAID ×3", energy: "6", alarms: "Alarm in 1 of 9 safes: you lose it all", money: "3 × $21K   3 × $9K", others: "1 with 6 energy   1 empty", canStart: true });
    expect(raidLevelTexts(levels[0]!, 2)).toMatchObject({ go: "RAID ×2", alarms: "No alarm", money: "6 × $5K" });
    // Nothing picked: the buttons ask for a bag, with the small bag's amounts.
    expect(raidLevelTexts(levels[2]!, null)).toMatchObject({ go: "Pick a bag", energy: "", battery: false, canStart: false, alarms: "Alarm in 2 of 9 safes", money: "2 × $25K   3 × $8K   2 × $3K" });
    // Resting: the time left instead of the energy.
    expect(raidLevelTexts(levels[2]!, 2, 2530)).toMatchObject({ go: "REST", energy: "42m", battery: false, canStart: false, alarms: "Alarm in 2 of 9 safes" });
  });
});

describe("bag sizes (never called a stake or a bet on screen)", () => {
  it("are named Small, Big and Huge bag", () => {
    expect([1, 2, 3].map(bagName)).toEqual(["Small bag ×1", "Big bag ×2", "Huge bag ×3"]);
  });

  it("show their energy, or how much of it there is", () => {
    // In the fixture the cheapest level costs 1, so the bags cost 1, 2 and 3.
    expect(stakeTexts(view(withEnergy(2)))).toEqual([
      { stake: 1, name: "Small bag ×1", energy: "1 energy", affordable: true, progress: 1 },
      { stake: 2, name: "Big bag ×2", energy: "2 energy", affordable: true, progress: 1 },
      { stake: 3, name: "Huge bag ×3", energy: "2/3 energy", affordable: false, progress: 2 / 3 },
    ]);
    expect(stakeTooBig(view(withEnergy(2, 300)), 3)).toBe("Huge bag ×3 needs 3 energy. You have 2: ready in 15m.");
  });

  it("have a note that speaks of the chosen size, in red for a big bag", () => {
    const some = view(withEnergy(2, 300));
    expect(stakeNote(some, null)).toEqual({ text: "Pick a bag size. A bigger bag holds more loot.", danger: false });
    expect(stakeNote(some, 1)).toEqual({ text: "Enough for a Huge bag ×3 in 15m", danger: false });
    expect(stakeNote(view(withEnergy(5)), 1)).toEqual({ text: "Small bag: an alarm takes this raid's loot.", danger: false });
    expect(stakeNote(some, 2)).toEqual({ text: "×2 loot for 2 energy. Where there is an alarm, it takes it all.", danger: true });
    for (const stake of [null, 1, 2, 3]) expect(stakeNote(view(withEnergy(9)), stake).text).not.toMatch(/stake|bet|gamble|double or nothing/i);
  });

  it("speak of an alarm only where there is one: on its rows, and not at all when no level has one", () => {
    const some = view(withEnergy(9));
    const quiet = { ...some, levels: some.levels.filter((l) => l.safes.every((x) => x.safe.kind !== "alarm")) };
    expect(quiet.levels.length).toBeGreaterThan(0);
    expect(stakeNote(quiet, 3)).toEqual({ text: "×3 loot for 3 energy.", danger: false });
    for (const l of some.levels) {
      const row = raidLevelTexts(l, 3);
      const hasAlarm = l.safes.some((x) => x.safe.kind === "alarm");
      expect(row.alarms.endsWith(": you lose it all")).toBe(hasAlarm);
      if (!hasAlarm) expect(row.alarms).toBe("No alarm");
    }
  });
});

describe("the rest", () => {
  const resting = (amount: number, raidRestSeconds: number, refillSeconds = 0) => view({ ...withEnergy(amount, refillSeconds), raidRestSeconds });

  it("says how long, fills its bar, and what the energy will be", () => {
    expect(restTexts(view(withEnergy(4)))).toBeNull();
    expect(restTexts(resting(1, 2530))).toEqual({ title: "Lying low after your raid", left: "Next raid in 42m 10s", fill: 1 - 2530 / 3600, energy: "Energy keeps filling: 3 by then, enough for a Huge bag ×3!" });
    expect(restTexts(resting(0, 1300))!.energy).toBe("Energy keeps filling: 1 by then");
    expect(restTexts(resting(1, 1300))!.energy).toBe("Energy keeps filling: 2 by then, enough for a Big bag ×2!");
    expect(restTexts(resting(9, 1300))!.energy).toBe("Energy keeps filling: full by then, enough for a Huge bag ×3!");
    expect(restTexts(resting(10, 1300))!.energy).toBe("Energy is full: 10/10, enough for a Huge bag ×3!");
    expect(restTexts(resting(3, 45))!.left).toBe("Next raid in 45 s");
    expect(restingMessage(resting(3, 2530))).toBe("Lying low: next raid in 42m 10s");
    expect(restLine(3600)).toBe("Lying low for 1h. Energy keeps filling.");
    expect(restLine(1800)).toBe("Lying low for 30m. Energy keeps filling.");
  });

  it("changes the energy message and takes the badge away, also with full energy", () => {
    expect(energyMessage(resting(4, 2530, 300))).toBe("Next energy in 15:00. Next raid in 42m.");
    expect(energyMessage(resting(10, 2530))).toBe("Your energy is full. Next raid in 42m.");
    expect(raidBadge(resting(10, 2530))).toBe(false);
  });
});

describe("the RAID button", () => {
  it("is hidden before the era, and says what waits: a raid, the rest, energy, or nothing", () => {
    expect(raidButtonTexts(view({ ...garage, energy: { amount: 10, refillSeconds: 0 } }))).toBeNull();
    expect(raidButtonTexts(view(ok(startRaid(withEnergy(5), "safe", 1, CONTENT))))).toEqual({ kind: "waiting", label: "RAID", faded: false, badge: "go" });
    expect(raidButtonTexts(view({ ...withEnergy(10), raidRestSeconds: 2530 }))).toEqual({ kind: "resting", label: "42m", faded: true, badge: "rest" });
    expect(raidButtonTexts(view({ ...withEnergy(0, 120) }))).toEqual({ kind: "low", label: "18m", faded: true, badge: "low" });
    expect(raidButtonTexts(view(withEnergy(10)))).toEqual({ kind: "full", label: "RAID", faded: false, badge: "go" });
    expect(raidButtonTexts(view(withEnergy(4)))).toEqual({ kind: "ready", label: "RAID", faded: false, badge: null });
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

  it("shows the bag size in the title", () => {
    const raid = view(ok(startRaid(withEnergy(9), "safe", 3, CONTENT))).raid!;
    expect(runningRaidTexts(raid).title).toBe(`Raid ×3: ${raid.targetName}`);
  });

  it("doesn't warn of an alarm that isn't there, and knows empty safes and energy", () => {
    const raid = view(ok(startRaid(withEnergy(5), "safe", 1, CONTENT))).raid!;
    expect(runningRaidTexts(raid)).toMatchObject({ risk: "No alarm here. Open them all!", risky: false });
    expect(runningRaidTexts({ ...raid, canStop: true, picksLeft: 2 }).stop).toBe("Stop with nothing");
    expect(runningRaidTexts({ ...raid, canStop: true, energy: 2 }).stop).toBe("Stop and keep 2 energy");
    expect(safeText({ safe: { kind: "energy", energy: 2 }, coins: 0, energy: 2, shields: 0 }).text).toBe("+2 energy");
  });
});

describe("a full bag (user, 2026-12-15)", () => {
  it("says to take the loot and go, offers only the stop button, and no longer counts the safes or the alarm odds", () => {
    let s = ok(startRaid(withEnergy(9), "reckless", 3, CONTENT));
    const cap = raidLootCap(s, CONTENT);
    s = { ...s, raid: { ...s.raid!, unit: cap } };
    const coins = raidLayout(s.raid!, CONTENT).findIndex((x) => x.kind === "coins");
    s = ok(openSafe(s, coins, CONTENT));
    const raid = view(s).raid!;
    expect(raid.bagFull).toBe(true);
    const texts = runningRaidTexts(raid);
    expect(BAG_FULL).toBe("Bag full! Take the loot and go.");
    expect(texts).toMatchObject({ risk: BAG_FULL, risky: false, bagFull: true, note: "Your bag can't hold any more", stop: `Stop and keep ${texts.loot.slice("Loot: ".length)}` });
    expect(texts.note).not.toMatch(/open/i);
    expect(texts.title).toBe(`Raid ×3: ${raid.targetName}`);
  });

  it("is not said while the bag has room", () => {
    const raid = view(ok(startRaid(withEnergy(9), "reckless", 3, CONTENT))).raid!;
    expect(runningRaidTexts(raid)).toMatchObject({ bagFull: false });
    expect(runningRaidTexts(raid).risk).not.toBe(BAG_FULL);
  });
});

describe("an opened energy safe", () => {
  it("shows the energy with the bag size, as core gives it, in the running raid and on the end page", () => {
    // The screen never multiplies: the text is the amount core passes.
    expect(safeText({ safe: { kind: "energy", energy: 3 }, coins: 0, energy: 9, shields: 0 }).text).toBe("+9 energy");
    // Bold has an energy safe of 2.
    let s = ok(startRaid(withEnergy(9), "bold", 3, CONTENT));
    const p = raidLayout(s.raid!, CONTENT).findIndex((x) => x.kind === "energy");
    s = ok(openSafe(s, p, CONTENT));
    expect(safeText(view(s).raid!.safes[p]!).text).toBe("+6 energy");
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

  it("names the bag on an alarm, so the loss connects with the choice", () => {
    expect(raidEndTexts("alarm", none, { coins: 36000, energy: 0 }, 3).note).toBe("Left behind: $36K (Huge bag ×3)");
    expect(raidEndTexts("alarm", none, none, 2).note).toBe("Your Big bag ×2 brought nothing back.");
    expect(raidEndTexts("stopped", { coins: 36000, energy: 0 }, none, 3).headline).toBe("You got $36K!");
  });
});

describe("no bag can be paid for (UI check, finding 3)", () => {
  it("says when the smallest bag can be paid, and the rows need energy instead of a bag", () => {
    const low = view(withEnergy(0, 1140));
    expect(stakeNote(low, null)).toEqual({ text: "Not enough energy: a Small bag ×1 in 1m", danger: false });
    // Each row: how long until its own smallest bag (Safe 1 energy, Bold 2, Reckless 3; one energy per 20 minutes).
    expect(low.levels.map((l) => raidLevelTexts(l, null)).map((t) => [t.go, t.energy, t.battery, t.canStart])).toEqual([
      ["Need energy", "1m", false, false],
      ["Need energy", "21m", false, false],
      ["Need energy", "41m", false, false],
    ]);
    expect(pickBagRefusal(low)).toBe(stakeTooBig(low, 1));
    // With energy for a bag: pick one first.
    const some = view(withEnergy(1));
    expect(stakeNote(some, null).text).toBe("Pick a bag size. A bigger bag holds more loot.");
    expect(raidLevelTexts(some.levels[0]!, null).go).toBe("Pick a bag");
    // A level whose smallest bag needs more than there is says so even then.
    expect(raidLevelTexts(some.levels[1]!, null).go).toBe("Need energy");
    expect(pickBagRefusal(some)).toBe(PICK_A_BAG);
    // Resting wins over the energy.
    expect(raidLevelTexts(low.levels[0]!, null, 600).go).toBe("REST");
  });
});

describe("a shield safe is loot (QA M6 §2.2)", () => {
  const moon: GameState = { ...garage, eraIndex: CONTENT.eras.findIndex((e) => e.id === CONTENT.defense.era), energy: { amount: 9, refillSeconds: 0 } };

  it("shows +1 shield on the tile, in the loot line and the stop button, and at the end", () => {
    let s = ok(startRaid(moon, "bold", 1, CONTENT));
    const p = raidLayout(s.raid!, CONTENT, moon).findIndex((x) => x.kind === "shield");
    s = ok(openSafe(s, p, CONTENT));
    const raid = view(s).raid!;
    expect(raid.shields).toBe(1);
    expect(safeText(raid.safes[p]!).text).toBe("+1 shield");
    expect(runningRaidTexts(raid)).toMatchObject({ loot: "Loot: 1 shield", stop: "Stop and keep 1 shield" });
    expect(raidEndTexts("stopped", { coins: 0, energy: 0, shields: 1 }, { coins: 0, energy: 0 }).headline).toBe("You got 1 shield!");
    expect(raidEndTexts("stopped", { coins: 5000, energy: 2, shields: 1 }, { coins: 0, energy: 0 }).headline).toBe("You got $5K, 2 energy and 1 shield!");
    expect(raidEndTexts("alarm", { coins: 0, energy: 0 }, { coins: 0, energy: 0, shields: 1 }).note).toBe("Left behind: 1 shield");
    // With the shields full it adds nothing: the tile says so, and the loot stays empty.
    const full = { ...s, defense: { ...s.defense, shields: CONTENT.shields.max } };
    expect(view(full).raid!.shields).toBe(0);
    expect(safeText(view(full).raid!.safes[p]!, true).text).toBe("Shields full");
    expect(runningRaidTexts(view(full).raid!).loot).toBe("Loot: nothing yet");
  });
});
