/**
 * Game events: facts about what a tick, an action or a return from away did. The UI uses them for
 * feedback, analytics.ts turns them into analytics events, the simulator records them. Never saved.
 */
import type { LineId, ShopItemId } from "../content";
import type { EraRef } from "./eraChange";
import type { AwayReport } from "./offline";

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
