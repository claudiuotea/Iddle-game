import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { getDefense, type DefenseView, type RaidLogView } from "../core/defense";
import { getRaids, type RaidsView } from "../core/raid";
import { createInitialState, type GameState } from "../core/state";
import {
  EMPTY_LOG,
  LOG_SUBTITLE,
  agoText,
  damagedPayNote,
  damagedRibbon,
  defenseArrivalMessage,
  fixButtonTexts,
  fixTooExpensive,
  leftText,
  logEntryTexts,
  logRevengeNote,
  logShieldTexts,
  newestOpenRevenge,
  openRevenges,
  raidNewsTexts,
  TOO_LATE_FOR_REVENGE,
  awayLine,
  revengeTooLateOn,
  revengeBonusText,
  revengeButtonTexts,
  revengeLevelTexts,
  revengeLink,
  revengeNeedsEnergy,
  revengeRefusal,
  revengeRestLine,
  revengeTitle,
  revengeTooLate,
  shieldMessage,
  shieldPips,
} from "./defenseTexts";
import { raidEndTexts, raidLevelTexts, runningRaidTexts, safeText } from "./raidTexts";

const HOUR = 3600;

const entry = (over: Partial<RaidLogView> = {}): RaidLogView => ({
  id: 1,
  raiderId: "rita",
  raiderName: "Rocket Rita",
  agoSeconds: 2 * HOUR,
  outcome: "stolen",
  stolen: 12_400,
  damagedLineName: "Jet",
  revengeSecondsLeft: 22 * HOUR,
  canRevenge: true,
  revenged: false,
  seen: false,
  ...over,
});

/** A view like getDefense's for this log (newest first), with its unseen thefts added up the same way. */
const defense = (log: RaidLogView[], over: Partial<DefenseView> = {}): DefenseView => {
  const thefts = log.filter((e) => !e.seen && e.outcome === "stolen");
  return {
    open: true,
    shields: 1,
    maxShields: 3,
    damage: { lineId: "jet", lineName: "Jet", repairCost: 1_200, canRepair: false },
    log,
    unseen: log.filter((e) => !e.seen).map((e) => e.id),
    thefts:
      thefts.length === 0
        ? null
        : {
            count: thefts.length,
            stolen: thefts.reduce((sum, e) => sum + e.stolen, 0),
            newestId: thefts[0]!.id,
            raiderNames: [...new Set(thefts.map((e) => e.raiderName))],
            damagedLineName: thefts.find((e) => e.damagedLineName !== null)?.damagedLineName ?? null,
          },
    ...over,
  };
};

const raids = (over: Partial<Pick<RaidsView, "raid" | "energy" | "minEnergy">> = {}) => ({
  raid: null,
  energy: { amount: 7, max: 10, secondsToNext: 300 },
  minEnergy: 3,
  ...over,
});

/** Words of betting, never on screen (user decision C4). */
const BETTING = /\b(bet|wager|gamble|stake|odds|jackpot)\b/i;

describe("Welcome back with raid news (defending.md §2, §7.1)", () => {
  it("has no news when everything is seen", () => {
    expect(raidNewsTexts(defense([entry({ seen: true })]))).toBeNull();
  });

  it("tells the theft, the new damage and what it costs, with Fix as the word (decision D1)", () => {
    const news = raidNewsTexts(defense([entry()]))!;
    expect(news.theft).toEqual({
      entryId: 1,
      raiderId: "rita",
      line1: "Rocket Rita stole $12.4K",
      line2: "and damaged your Jet!",
      line3: "Your Jet earns half until fixed.",
    });
    expect(news.blocked).toBeNull();
    expect(news.leftAfterRaid).toBe("left after the raid");
  });

  it("says a line is still damaged when the theft damaged nothing new", () => {
    const news = raidNewsTexts(defense([entry({ damagedLineName: null })]))!;
    expect(news.theft?.line2).toBe("Your Jet is still damaged.");
  });

  it("tells a theft from an empty deposit as damage only", () => {
    const news = raidNewsTexts(defense([entry({ stolen: 0 })]))!;
    expect([news.theft?.line1, news.theft?.line2]).toEqual(["Rocket Rita found your deposit empty,", "but damaged your Jet!"]);
    expect(news.leftAfterRaid).toBeNull();
    const nothing = raidNewsTexts(defense([entry({ stolen: 0, damagedLineName: null })], { damage: null }))!;
    expect([nothing.theft?.line1, nothing.theft?.line2, nothing.theft?.line3]).toEqual(["Rocket Rita found your deposit empty.", "", ""]);
  });

  it("puts the blocked raids into one row with the shields left", () => {
    const one = raidNewsTexts(defense([entry({ outcome: "blocked", stolen: 0, damagedLineName: null })], { damage: null }))!;
    expect(one.theft).toBeNull();
    expect(one.blocked).toEqual({ text: "Your shield stopped Rocket Rita!", shieldsLeft: 1, maxShields: 3 });
    const two = raidNewsTexts(defense([entry({ id: 2, outcome: "blocked" }), entry({ outcome: "blocked" })]))!;
    expect(two.blocked?.text).toBe("Your shields stopped 2 raids!");
  });

  it("shows several unseen thefts as one card: how often and how much; revenge and face go to the newest (user decisions, 2026-12-15)", () => {
    const rex = (id: number, over: Partial<RaidLogView> = {}) => entry({ id, raiderId: "rex", raiderName: "Rex Ratchet", stolen: 1_000, damagedLineName: null, ...over });
    // Three raiders, the oldest one damaged the Jet; a blocked raid keeps its own row; a seen theft doesn't count.
    const three = raidNewsTexts(
      defense([entry({ id: 4, raiderName: "Captain Countdown", raiderId: "countdown", stolen: 600, damagedLineName: null }), rex(3), entry({ id: 2, outcome: "blocked", stolen: 0, damagedLineName: null }), entry({ id: 1 }), rex(0, { seen: true, stolen: 9e9 })]),
    )!;
    expect(three.theft).toEqual({ entryId: 4, raiderId: "countdown", line1: "You were raided 3 times", line2: "and lost $14K!", line3: "Your Jet earns half until fixed." });
    expect(three.blocked?.text).toBe("Your shield stopped Rocket Rita!");
    expect(three.leftAfterRaid).toBe("left after the raids");
    // Two raiders, or one raider twice: the same card.
    expect(raidNewsTexts(defense([rex(2), entry()]))!.theft).toMatchObject({ line1: "You were raided 2 times", line2: "and lost $13.4K!" });
    expect(raidNewsTexts(defense([rex(2), rex(1)]))!.theft).toMatchObject({ line1: "You were raided 2 times", line2: "and lost $2K!" });
    // Only empty deposits: nothing stolen, nothing left "after the raid".
    const empty = raidNewsTexts(defense([rex(2, { stolen: 0 }), entry({ stolen: 0 })]))!;
    expect([empty.theft?.line1, empty.theft?.line2, empty.theft?.line3]).toEqual(["You were raided 2 times", "but your deposit was empty.", "Your Jet earns half until fixed."]);
    expect(empty.leftAfterRaid).toBeNull();
    // The card's lines stay short at every count (the longest money text included).
    const many = raidNewsTexts(defense([rex(3, { stolen: 1.43e33 }), rex(2), rex(1)]))!;
    expect(many.theft?.line1.length).toBeLessThanOrEqual(24);
    expect(many.theft?.line2.length).toBeLessThanOrEqual(24);
  });

  it("says when revenge ran out on the card, and leaves out the time away of a reload", () => {
    expect(TOO_LATE_FOR_REVENGE).toBe("Too late for revenge");
    expect(revengeTooLateOn(entry({ revengeSecondsLeft: null }))).toBe(true);
    expect(revengeTooLateOn(entry({ revengeSecondsLeft: null, revenged: true }))).toBe(false);
    expect(revengeTooLateOn(entry({ revengeSecondsLeft: 60 }))).toBe(false);
    expect(awayLine(0.1)).toBeNull();
    expect(awayLine(59)).toBeNull();
    expect(awayLine(60)).toBe("You were away 1m");
    expect(awayLine(3 * HOUR + 120)).toBe("You were away 3h 02m");
  });

  it("works on the core's view", () => {
    const era = CONTENT.eras.findIndex((e) => e.id === CONTENT.defense.era);
    const base = createInitialState(1);
    const s: GameState = {
      ...base,
      eraIndex: era,
      elapsedSeconds: 10 * HOUR,
      defense: { ...base.defense, log: [{ id: 1, raiderId: "rita", atSeconds: 9 * HOUR, outcome: "stolen", stolen: 500, damagedLineId: null, revenged: false, seen: false }], nextLogId: 2 },
    };
    expect(raidNewsTexts(getDefense(s))?.theft?.line1).toBe("Rocket Rita stole $500");
    // Two thefts of one absence, added up by the core.
    const two: GameState = {
      ...s,
      defense: {
        ...s.defense,
        log: [{ id: 2, raiderId: "rex", atSeconds: 9.5 * HOUR, outcome: "stolen", stolen: 250, damagedLineId: null, revenged: false, seen: false }, ...s.defense.log],
        nextLogId: 3,
      },
    };
    expect(getDefense(two).thefts).toMatchObject({ count: 2, stolen: 750, newestId: 2 });
    expect(raidNewsTexts(getDefense(two))?.theft).toMatchObject({ entryId: 2, raiderId: "rex", line1: "You were raided 2 times", line2: "and lost $750!" });
  });
});

describe("Fix", () => {
  it("is green when the coins pay it, else shows the coins against the price", () => {
    expect(fixButtonTexts(1_200, 1_200)).toEqual({ line1: "Fix", price: "$1.2K", canPay: true, progress: 1 });
    expect(fixButtonTexts(1_200, 300)).toMatchObject({ canPay: false, progress: 0.25 });
  });

  it("says how long until it can be paid", () => {
    expect(fixTooExpensive(1_200, 0, 5)).toBe("Fix needs $1.2K. About 4m to go.");
    expect(fixTooExpensive(1_200, 0, 0)).toBe("Fix needs $1.2K.");
  });

  it("marks the damaged card with the content's share", () => {
    expect(damagedRibbon(0.5)).toBe("DAMAGED · 50%");
    expect(damagedPayNote(0.5)).toBe("(half)");
    expect(damagedPayNote(0.7)).toBe("(70%)");
  });
});

describe("shields", () => {
  it("are not shown before the era of defending", () => {
    expect(shieldPips({ open: false, shields: 0, maxShields: 3 })).toBeNull();
    expect(shieldPips({ open: true, shields: 2, maxShields: 3 })).toEqual({ owned: 2, max: 3 });
  });

  it("say what they do without any limit of raids (decision D9)", () => {
    const some = shieldMessage({ shields: 2, maxShields: 3 });
    expect(some).toMatch(/^Shields stop raids while you're away: 2 of 3\./);
    expect(some).toContain("Bold");
    expect(shieldMessage({ shields: 3, maxShields: 3 })).toBe("Shields stop raids while you're away: 3 of 3, full.");
    for (const text of [some, LOG_SUBTITLE, ...EMPTY_LOG, logRevengeNote(), defenseArrivalMessage(2)]) {
      expect(text).not.toMatch(/a day|per day|at most|only while/i);
    }
  });

  it("are named on the first arrival", () => {
    expect(defenseArrivalMessage(2)).toBe("New: raiders may visit while you're away. Your 2 shields stop them, and collected coins are safe.");
    expect(defenseArrivalMessage(1)).toContain("Your shield stops them");
  });

  it("show in the log's panel", () => {
    expect(logShieldTexts({ shields: 2, maxShields: 3 })).toEqual({ title: "2 of 3 shields", note: "Each one stops a raid." });
    expect(logShieldTexts({ shields: 3, maxShields: 3 }).title).toBe("3 of 3 shields, full");
  });
});

describe("the raid log (§6.2)", () => {
  it("says how long ago and how long is left", () => {
    expect([agoText(30), agoText(35 * 60), agoText(2 * HOUR + 59), agoText(27 * HOUR)]).toEqual(["just now", "35m ago", "2h ago", "1d 3h ago"]);
    expect([leftText(18 * HOUR + 1), leftText(45 * 60), leftText(10)]).toEqual(["18h left", "45m left", "1m left"]);
  });

  it("shows a theft with its revenge, a block, an avenged raid and one too late", () => {
    expect(logEntryTexts(entry())).toEqual({
      id: 1,
      raiderId: "rita",
      title: "Rocket Rita · 2h ago",
      line2: "Stole $12.4K",
      line3: "Damaged your Jet",
      blocked: false,
      right: { kind: "revenge", left: "22h left" },
    });
    const blocked = logEntryTexts(entry({ outcome: "blocked", stolen: 0, damagedLineName: null }));
    expect([blocked.line2, blocked.line3, blocked.blocked]).toEqual(["Stopped by your shield", "", true]);
    expect(logEntryTexts(entry({ revengeSecondsLeft: null, revenged: true })).right).toEqual({ kind: "avenged" });
    const late = logEntryTexts(entry({ revengeSecondsLeft: null, damagedLineName: null }));
    expect([late.right, late.line3]).toEqual([{ kind: "late" }, "Too late for revenge"]);
  });

  it("counts the open revenges for the badge and finds the newest", () => {
    const log = [entry({ id: 3, revengeSecondsLeft: null, revenged: true }), entry({ id: 2 }), entry({ id: 1 })];
    expect(openRevenges({ log })).toBe(2);
    expect(newestOpenRevenge({ log })?.id).toBe(2);
    expect(newestOpenRevenge({ log: [] })).toBeNull();
  });
});

describe("revenge (§5)", () => {
  it("offers the bonus, or says why it can't start", () => {
    expect(revengeBonusText(1.5)).toBe("+50%");
    expect(revengeButtonTexts(entry(), raids())).toEqual({ line1: "REVENGE", line2: "+50% loot", canStart: true, progress: 1 });
    expect(revengeButtonTexts(entry(), raids({ energy: { amount: 2, max: 10, secondsToNext: 60 } }))).toMatchObject({ line2: "2/3 energy", canStart: false });
    expect(revengeButtonTexts(entry(), raids({ raid: {} as never }))).toMatchObject({ line2: "Raid open", canStart: false });
    expect(revengeButtonTexts(entry({ revengeSecondsLeft: null }), raids())).toBeNull();
  });

  it("explains a refusal", () => {
    expect(revengeRefusal(entry(), raids({ raid: {} as never }))).toBe("Finish your open raid first.");
    expect(revengeRefusal(entry(), raids({ energy: { amount: 1, max: 10, secondsToNext: 60 } }))).toBe("Revenge needs 3 energy. You have 1.");
    expect(revengeRefusal(entry({ revengeSecondsLeft: null }), raids())).toBe(revengeTooLate("Rocket Rita"));
    expect(revengeTooLate("Rocket Rita")).toBe("Too late: Rocket Rita's trail went cold.");
    expect(revengeNeedsEnergy(6, raids({ energy: { amount: 4, max: 10, secondsToNext: 60 } }), 2400)).toBe("Revenge needs 6 energy. You have 4: ready in 40m.");
  });

  it("names the raider on the sheet, the rest link and the running raid", () => {
    expect(revengeTitle("Rocket Rita")).toBe("Revenge on Rocket Rita");
    expect(revengeLink("Rocket Rita")).toBe("Revenge on Rocket Rita doesn't wait  ›");
    const era = CONTENT.eras.findIndex((e) => e.id === CONTENT.defense.era);
    const s: GameState = { ...createInitialState(1), eraIndex: era, energy: { amount: 10, refillSeconds: 0 } };
    const level = getRaids(s).levels[0]!;
    expect(revengeLevelTexts(level, 2).go).toBe("REVENGE ×2");
    expect(revengeLevelTexts(level, 1).go).toBe("REVENGE");
    expect(revengeLevelTexts(level, null).go).toBe("Pick a bag");
    const running = { stake: 3, kind: "revenge", targetName: "Rocket Rita", picksLeft: 3, canStop: false, coins: 0, energy: 0, alarmsLeft: 1, closedLeft: 9, bagFull: false };
    expect(runningRaidTexts(running as never).title).toBe("Revenge ×3: Rocket Rita");
    expect(runningRaidTexts({ ...running, stake: 1 } as never).title).toBe("Revenge: Rocket Rita");
  });

  it("ends with its own headline and rest line", () => {
    const none = { coins: 0, energy: 0 };
    expect(raidEndTexts("stopped", { coins: 36_000, energy: 0 }, none, 1, "Rocket Rita").headline).toBe("Revenge! You got $36K back!");
    expect(raidEndTexts("alarm", none, { coins: 36_000, energy: 0 }, 2, "Rocket Rita")).toEqual({ headline: "Alarm! Rocket Rita gets away this time.", note: "Left behind: $36K" });
    expect(revengeRestLine(null)).toBe("No rest after revenge. Raid whenever you like.");
    expect(revengeRestLine(32 * 60)).toBe("Your rest goes on: next raid in 32m.");
  });

  it("uses no betting words", () => {
    const texts = [logRevengeNote(), revengeLink("Rex"), revengeTitle("Rex"), revengeRestLine(null), revengeRestLine(60), ...Object.values(revengeButtonTexts(entry(), raids())!)];
    for (const t of texts) if (typeof t === "string") expect(t).not.toMatch(BETTING);
  });
});

describe("the shield safe (§4.3)", () => {
  it("says +1 shield, or Shields full", () => {
    const opened = { safe: { kind: "shield" as const }, coins: 0, energy: 0, shields: 1 };
    expect(safeText(opened).text).toBe("+1 shield");
    expect(safeText(opened, true).text).toBe("Shields full");
  });

  it("is listed with the level's other safes, marked when the shields are full", () => {
    const era = CONTENT.eras.findIndex((e) => e.id === CONTENT.defense.era);
    const s: GameState = { ...createInitialState(1), eraIndex: era };
    const bold = getRaids(s).levels.find((l) => l.safes.some((x) => x.safe.kind === "shield"))!;
    expect(raidLevelTexts(bold, 1).others).toContain("1 with a shield");
    expect(raidLevelTexts(bold, 1, null, true).others).toContain("1 with a shield (shields full)");
  });
});
