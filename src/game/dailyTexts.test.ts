import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { startDay } from "../core/daily";
import { getDaily, type DailyView } from "../core/dailyView";
import { startState, typicalStart } from "../core/eraStart";
import type { GameState } from "../core/state";
import {
  dayGiftItems,
  giftPopupTexts,
  milestoneLine,
  milestoneProgress,
  missionDoneText,
  missionGo,
  newDayIn,
  perkText,
  perkTileTexts,
  rewardItems,
  streakLine,
  surpriseChip,
  surpriseInfo,
  surpriseWon,
  visitGiftLine,
  winBackCard,
  wonBackText,
} from "./dailyTexts";

const DAY = 20_000;
const real = (s: GameState): GameState => ({ ...s, daily: { ...s.daily, visitSeconds: null } });
const on = (s: GameState, today: number, seconds = 86_400) => startDay(real({ ...s, elapsedSeconds: s.elapsedSeconds + seconds }), today).state;
const streakOf = (days: number, s: GameState = real(startState(1, typicalStart("workshop", CONTENT), CONTENT))) => {
  for (let d = 0; d < days; d++) s = on(s, DAY + d);
  return s;
};
const paid = (fields: Partial<{ coins: number; energy: number; turbo: boolean; shields: number }>) => ({ coins: 0, energy: 0, turbo: false, shields: 0, ...fields });
/** Words that must never be on a daily screen (daily.md §1). */
const BANNED = /\b(lost|lose|losing|broken|hurry|last chance|miss out|paying|pay (to|for|now)|buy now|bet)\b/i;

describe("daily texts (docs/ui/daily.md)", () => {
  it("lists reward items in a fixed order", () => {
    expect(rewardItems(paid({ coins: 1234, energy: 2, turbo: true, shields: 1 })).map((i) => i.text)).toEqual(["$1.23K", "+2 energy", "Turbo fill", "+1 shield"]);
    expect(rewardItems(paid({}))).toEqual([]);
    expect(dayGiftItems({ ready: true, claimed: false, reward: paid({ coins: 5 }), shields: 0, shieldsFull: true }).map((i) => i.text)).toEqual(["$5", "Shields full"]);
    expect(dayGiftItems({ ready: true, claimed: false, reward: paid({ coins: 5 }), shields: 1, shieldsFull: false }).map((i) => i.text)).toEqual(["$5", "+1 shield"]);
  });

  it("names every perk of the ladder in a few words", () => {
    expect(CONTENT.daily.streak.milestones.map((m) => perkText(m.perk))).toEqual([
      "Energy holds 1 more",
      "Deposit holds 30 min more",
      "+3% income",
      "Energy refills 10% faster",
      "A 4th shield slot",
      "Deposit holds 30 min more",
      "+3% income",
      "+4% income and the golden-wrench badge",
    ]);
    expect(perkText(null)).toBe("a big gift");
    expect(perkTileTexts({ kind: "incomeShare", amount: 0.06, days: [30, 200] })).toEqual({ title: "+6% income", since: "since Day 30 and Day 200" });
    expect(perkTileTexts({ kind: "depositSeconds", amount: 3600, days: [14, 150] }).title).toBe("Deposit +1 h");
  });

  it("shows the way to the next milestone", () => {
    const v = getDaily(streakOf(12));
    expect(milestoneLine(v.nextMilestone)).toBe("2 days to Day 14: Deposit holds 30 min more");
    expect(milestoneLine({ ...v.nextMilestone, daysLeft: 1 })).toBe("Tomorrow: Day 14! Deposit holds 30 min more");
    expect(milestoneProgress(v)).toBeCloseTo(5 / 7);
  });

  it("titles the gift popup by the day: first day, normal, milestone, win-back, fresh start", () => {
    const first = getDaily(streakOf(1));
    expect(giftPopupTexts(first, null)).toMatchObject({ kind: "normal", title: "DAY 1 GIFT!", chip: "Your first day!", footer: "6 days to Day 7: Energy holds 1 more" });
    const twelve = getDaily(streakOf(12));
    expect(giftPopupTexts(twelve, null)).toMatchObject({ kind: "normal", title: "DAY 12 GIFT!", chip: "12-day streak" });
    const fourteen = getDaily(streakOf(14));
    expect(giftPopupTexts(fourteen, CONTENT.daily.streak.milestones[1]!.perk)).toMatchObject({ kind: "milestone", title: "14-DAY STREAK!", perk: "Deposit holds 30 min more", footer: "Next: Day 30, +3% income" });
    const broken = getDaily(on(streakOf(12), DAY + 13, 2 * 86_400));
    expect(giftPopupTexts(broken, null)).toMatchObject({ kind: "winBack", chip: "Your 12-day streak is taking a break.", winBack: ["Win it back today:", "Finish all 3 missions", "Your perks stay forever."] });
    expect(streakLine(broken.streak)).toBe("Your 12-day streak is taking a break");
    expect(winBackCard(broken.streak.winBack!)).toEqual({ title: "Win back your 12-day streak", task: "Finish all 3 missions", progress: "0/3" });
    const fresh = getDaily(on(streakOf(5), DAY + 20, 15 * 86_400));
    expect(giftPopupTexts(fresh, null)).toMatchObject({ kind: "freshStart", title: "A FRESH START!", chip: "Best: 5 days", line: "Day 1 of a new streak." });
  });

  it("says when the next visit gift comes", () => {
    const gifts = (next: DailyView["visitGifts"]["next"]): DailyView["visitGifts"] => ({ given: 1, perDay: 3, next, reward: paid({}) });
    expect(visitGiftLine(gifts(null))).toEqual({ text: "All visit gifts today!", done: true });
    expect(visitGiftLine(gifts({ inSeconds: 100, needsReturn: true })).text).toBe("Next visit gift: come back later");
    expect(visitGiftLine(gifts({ inSeconds: 4320, needsReturn: false })).text).toBe("Next visit gift in 1h 12m");
    expect(newDayIn(5 * 3600 + 12 * 60)).toBe("New day in 5h 12m");
  });

  it("tells the surprise: the possible prizes before, what was won after", () => {
    expect(surpriseInfo(["coins", "energy", "turbo", "shields"], 3)).toBe("Finish all 3 missions today for a surprise: coins, energy, a Turbo fill or a shield.");
    expect(surpriseInfo(["coins"], 3)).toBe("Finish all 3 missions today for a surprise: coins.");
    expect(surpriseWon(paid({ shields: 1 }))).toBe("Surprise: +1 shield!");
    expect(surpriseChip(false, 3, null)).toBe("(?) All 3: a surprise");
    expect(surpriseChip(true, 3, paid({ energy: 3 }))).toBe("All 3 done ✓ · +3 energy");
    expect(surpriseChip(true, 3, null)).toBe("All 3 done ✓");
    expect(missionDoneText(["Pick a Turbo card"])).toBe("Mission done: Pick a Turbo card!");
    expect(missionDoneText(["a", "b"])).toBe("2 missions done!");
    expect(wonBackText(13)).toBe("Streak won back! 13 days");
  });

  it("leads every mission counter somewhere", () => {
    for (const m of CONTENT.daily.missions) expect(missionGo(m.count)).toEqual(expect.any(String));
    expect(missionGo("bigBag")).toBe("raid");
    expect(missionGo("capsules")).toBe("capsule");
  });

  it("never uses loss, pressure or paying words", () => {
    const views = [getDaily(streakOf(1)), getDaily(streakOf(14)), getDaily(on(streakOf(12), DAY + 13, 2 * 86_400)), getDaily(on(streakOf(5), DAY + 20, 15 * 86_400))];
    const texts = views.flatMap((v) => {
      const p = giftPopupTexts(v, CONTENT.daily.streak.milestones[0]!.perk);
      return [p.title, p.chip, p.line ?? "", p.perk ?? "", p.footer, ...(p.winBack ?? []), streakLine(v.streak), surpriseInfo(v.allDone.prizes, 3)];
    });
    texts.push(...CONTENT.daily.streak.milestones.map((m) => perkText(m.perk)), ...CONTENT.daily.missions.map((m) => m.text));
    for (const t of texts) expect(t, t).not.toMatch(BANNED);
  });
});
