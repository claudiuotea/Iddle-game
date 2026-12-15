/**
 * Game events: facts about what a tick, an action or a return from away did. The UI uses them for
 * feedback, analytics.ts turns them into analytics events, the simulator records them. Never saved.
 */
import { CONTENT, type Content, type LineId, type ShopItemId } from "../content";
import type { EraRef } from "./eraChange";
import type { AwayReport } from "./offline";
import type { SafeDef } from "../content";
import type { PaidReward } from "./daily";
import type { PerkDef, Reward } from "../content";
import type { ReviewMoment } from "./review";
import type { ShieldSource } from "./shields";
import type { RaidKind } from "./state";
import type { TurboCard } from "./turbo";

export type GameEvent =
  | { type: "repairsCompleted"; lineId: LineId; count: number; earned: number; via: "tick" | "tap" | "away" }
  | { type: "tapped"; lineId: LineId; totalTaps: number }
  | { type: "lineUnlocked"; lineId: LineId; cost: number }
  | { type: "levelsBought"; lineId: LineId; count: number; cost: number; level: number }
  | { type: "mechanicHired"; lineId: LineId; cost: number; mechanicsOwned: number }
  | { type: "shopItemBought"; itemId: ShopItemId; cost: number }
  | { type: "returned"; report: AwayReport; daysSinceInstall: number }
  | { type: "depositCollected"; amount: number }
  | { type: "depositCapUpgraded"; capLevel: number; hours: number; cost: number }
  | { type: "rushOrderAccepted"; lineId: LineId; pays: number }
  | { type: "rushOrderDone"; lineId: LineId; pays: number }
  | { type: "turboFull" }
  /** `energy`: what was paid (the level's cost × the bag size). */
  | { type: "raidStarted"; levelId: string; stake: number; kind: RaidKind; energy: number }
  | { type: "safeOpened"; position: number; safe: SafeDef }
  | {
      type: "raidEnded";
      levelId: string;
      /** stopped: the player kept the loot early; finished: all safes allowed; alarm: the loot is lost. */
      outcome: "stopped" | "finished" | "alarm";
      stake: number;
      kind: RaidKind;
      /** What was paid: coins (with the bag size, at most the loot cap) and energy (with the bag size). */
      coins: number;
      /** The plain units of loot, without the bag size or the cap. */
      units: number;
      energy: number;
      /** With the level, enough to show the raid again (highlight log). */
      seed: number;
      opened: number[];
    }
  /** A raid on the player while away (defense.ts); `stolen` is 0 and `damagedLineId` null when a shield blocked it. */
  | { type: "raided"; entryId: number; raiderId: string; outcome: "stolen" | "blocked"; stolen: number; damagedLineId: LineId | null; shieldsLeft: number }
  | { type: "lineRepaired"; lineId: LineId; cost: number }
  /** `unlock`: the era of defending was reached; `safe`: a shield safe of a raid; `daily`: the day gift; `bonus`: the all-three bonus. */
  | { type: "shieldsGained"; amount: number; source: ShieldSource }
  /** A new local day started on a real visit (daily.ts): `streak` is the count after it. */
  | { type: "dayStarted"; day: number; daysPlayed: number; streak: number }
  /** A missed day broke the streak of `was` days; it can be won back today if `winBackPossible`. */
  | { type: "streakBroken"; was: number; winBackPossible: boolean }
  | { type: "streakWonBack"; count: number; via: "missions" | "ad" }
  /** The streak reached a milestone: its gift every time, its perk only the first time ever (else null). */
  | { type: "streakMilestone"; day: number; perk: PerkDef | null; gift: PaidReward }
  | { type: "dayGiftClaimed"; daysPlayed: number; gift: PaidReward }
  /** A visit gift, given by itself on a real visit: `number` is its number today. */
  | { type: "giftClaimed"; number: number; gift: PaidReward }
  /** Today's mission in `slot` reached its target and was paid at once. */
  | { type: "missionDone"; id: string; slot: number; gift: PaidReward }
  /** All of today's missions are done: the bonus `prize` (index in daily.allDoneTable, drawn seeded) was paid. */
  | { type: "allMissionsDone"; prize: number; reward: Reward; gift: PaidReward }
  /** A good moment to ask for a store review (review.ts); counted as an ask. M7: analytics only, the native dialog comes in M10. */
  | { type: "reviewAskDue"; moment: ReviewMoment }
  | { type: "capsuleSent"; hours: number; pays: number }
  | { type: "capsuleCollected"; hours: number; pays: number }
  /** `amount`: money in the coin bag, or the most the sale can save; 0 for the boost. */
  | { type: "turboCardPicked"; card: TurboCard; amount: number }
  | {
      type: "eraChanged";
      from: EraRef;
      to: EraRef;
      cost: number;
      /** Money earned in the old run, the uncollected deposit included. */
      earned: number;
      blueprints: number;
      blueprintsAfter: number;
      /** Coins and deposit left after paying: what moved along, and what didn't. */
      carried: number;
      leftBehind: number;
    };

/**
 * A purchase that moves the player forward (docs/milestones/M3.md §3.7): everything except levels that don't reach a
 * bonus. Help waits for it, and the simulator measures stalls with it.
 */
export function isMeaningful(e: GameEvent, content: Content = CONTENT): boolean {
  switch (e.type) {
    case "lineUnlocked":
    case "mechanicHired":
    case "shopItemBought":
    case "depositCapUpgraded":
      return true;
    case "levelsBought":
      return content.lines.milestones.some((m) => m.level > e.level - e.count && m.level <= e.level);
    default:
      return false;
  }
}
