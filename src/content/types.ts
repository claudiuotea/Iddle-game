/**
 * Shapes of the game data in src/content/. Data only: content never imports from core.
 */
export type LineId = string;
export type ShopItemId = string;

export type ModifierStat = "pay" | "speed" | "tapPower";

/** A multiplier on one stat, for one line or for all lines. tapPower ignores the target. */
export interface Modifier {
  stat: ModifierStat;
  target: LineId | "all";
  multiplier: number;
}

export interface LineDef {
  id: LineId;
  name: string;
  /** 0 = unlocked at the start of the era. */
  unlockCost: number;
  /** Seconds per repair at speed ×1. */
  repairSeconds: number;
  /** Pay per repair at level 1. */
  basePay: number;
  /** The upgrade from level L to L+1 costs levelCostBase × levelCostGrowth^(L-1). */
  levelCostBase: number;
  levelCostGrowth: number;
  mechanicCost: number;
}

export interface ShopItemDef {
  id: ShopItemId;
  name: string;
  description: string;
  cost: number;
  effect: Modifier;
}

export interface EraDef {
  id: string;
  name: string;
  /** The name inside a sentence: "the Workshop", "in the Workshop"; "Orbit", "in Orbit". */
  phrase: { the: string; in: string };
  /** In unlock order. */
  lines: LineDef[];
  shop: ShopItemDef[];
  /** What moving on to the next era costs (GDD §5). In the last era: the next run of it, and the price rises per run. */
  goal: { name: string; cost: number };
}

/** A line level that multiplies the line's repair speed or its pay. */
export interface Milestone {
  level: number;
  stat: "speed" | "pay";
  multiplier: number;
}

/**
 * What is in a safe. An alarm ends the raid and takes its loot. A shield safe gives one shield (never multiplied by the bag size);
 * before the era of defending it is rolled and shown as empty.
 */
export type SafeDef =
  | { kind: "coins"; units: number }
  | { kind: "energy"; energy: number }
  | { kind: "shield" }
  | { kind: "empty" }
  | { kind: "alarm" };

export interface RaidLevelDef {
  id: string;
  name: string;
  /** Energy it costs. */
  energy: number;
  safes: readonly { readonly safe: SafeDef; readonly count: number }[];
}

/** Coins as seconds of normal income, at most a share of the era goal (like the capsule). */
export interface CoinReward {
  incomeSeconds: number;
  maxGoalShare: number;
}

/** A daily reward (docs/milestones/M7.md §3.6). A part that can't be given yet is paid as its coin fallback (daily.fallbacks). */
export interface Reward {
  coins?: CoinReward;
  /** Energy, above the refill's maximum if needed (up to raids.energy.maxWithRewards). */
  energy?: number;
  /** Fills the Turbo meter (its cards are drawn as usual). */
  turbo?: boolean;
  shields?: number;
}

/** What the streak perks add, kind by kind (perks.ts sums them; daily.streak.perkCaps bounds each sum). */
export interface PerkTotals {
  /** Extra income for good, as a share (0.03 = +3%), on all lines. */
  incomeShare: number;
  /** Extra deposit seconds at every cap level. */
  depositSeconds: number;
  /** Extra energy the refill reaches. */
  energyCap: number;
  /** How much faster energy refills, as a share of its time (0.1 = 10% faster). */
  refillShare: number;
  /** Extra shields a player can hold. */
  shieldSlots: number;
}

/** A milestone's perk: some kinds of PerkTotals, and maybe a badge (cosmetic). */
export interface PerkDef extends Partial<PerkTotals> {
  badge?: string;
}

export interface StreakMilestoneDef {
  /** The streak day that reaches it. */
  day: number;
  /** Given for good the first time ever; null: a gift only. */
  perk: PerkDef | null;
  /** Given every time the milestone is reached. */
  gift: Reward;
}

/** The event counter a mission counts (docs/milestones/M7.md §3.4). A closed list: no mission needs code of its own. */
export type MissionCount =
  | "taps"
  | "levels"
  | "bonusLevels"
  | "shopItems"
  | "mechanics"
  | "unlocks"
  | "raids"
  | "bigBag"
  | "safes"
  | "turboCards"
  | "collects"
  | "capsules";

/** What must hold for a mission to be drawn: `target` unowned Shop items in the era, a line without a mechanic, a locked line. */
export type MissionCheck = "unownedShopItems" | "lineWithoutMechanic" | "lockedLine";

export interface MissionDef {
  id: string;
  text: string;
  /** The era it belongs to (open from it on); null: a basic mission, open in every era. */
  era: string | null;
  count: MissionCount;
  target: number;
  reward: Reward;
  /** It can be finished in one visit (the only ones on a win-back day). */
  oneVisit: boolean;
  possible?: MissionCheck;
}

export interface Content {
  /** In order. The last one can be repeated forever. Line and Shop ids are unique over all eras. */
  eras: EraDef[];
  lines: {
    /** Level from which a mechanic can be hired. */
    mechanicLevel: number;
    /** Levels that give a bonus, ascending. */
    milestones: Milestone[];
  };
  taps: {
    /** At most this many taps are accepted per window (all lines together). */
    maxPerSecond: number;
    windowSeconds: number;
    /** Fraction of a repair one tap adds, at tap power ×1. */
    progressPerTap: number;
  };
  deposit: {
    /** Index = cap level; level 0 is free. Hours ascending. `era`: id of the era from which the level can be bought. */
    capLevels: { hours: number; cost: number; era: string }[];
  };
  /** The era change (docs/milestones/M4a.md §4.3). */
  prestige: {
    /** Extra income per Blueprint, as a share (0.05 = +5%). */
    incomePerBlueprint: number;
    /** Blueprints for money earned = goal price: the guaranteed minimum. */
    blueprintsAtGoal: number;
    /** Blueprints grow with (money earned / goal price) to this power. */
    blueprintPower: number;
    /** Most Blueprints one era change gives (null = no limit). The last era never has a limit. */
    maxPerChange: number | null;
    /** Most money that moves along, as a share of the base goal price of the era before the new one. */
    carryShare: number;
    /** How much the last era's goal price rises per finished run, as a share of the first price. */
    repeatGoalGrowth: number;
  };
  /** Help for players who make no progress (docs/milestones/M4b.md §3.2). Seconds of play, without time away. */
  help: {
    /** The hint comes after this long without a meaningful purchase, in the first era and later. */
    firstEraHintSeconds: number;
    hintSeconds: number;
    /** No hint for a goal further away than this. */
    hintMaxWaitSeconds: number;
    /** A rush order is offered after this long without a meaningful purchase. */
    orderAfterSeconds: number;
    /** It pays this many seconds of normal income, at most this share of the era goal. */
    orderPaySeconds: number;
    orderMaxGoalShare: number;
    /** How long it runs, and what one tap on its vehicle takes off. */
    orderRunSeconds: number;
    orderTapSeconds: number;
    /** From accepting an order until the next offer. */
    orderPauseSeconds: number;
  };
  /** Energy and raids (docs/milestones/M5a.md §3). */
  raids: {
    /** Id of the era from which raids are open. */
    era: string;
    energy: {
      start: number;
      /** One more every so many seconds, in play and away, up to `max`. Rewards can go above it, up to `maxWithRewards`. */
      refillSeconds: number;
      max: number;
      maxWithRewards: number;
    };
    /** The unit of loot: so many seconds of normal income, at most this share of the era goal. */
    unitIncomeSeconds: number;
    unitMaxGoalShare: number;
    /** The coins one raid can bring home, as a share of the era goal (the bag size included). */
    lootMaxGoalShare: number;
    /** Safes a raid may open. */
    picks: number;
    /** Bag sizes, ascending, 1 first: a bag of s costs s × the level's energy and multiplies all loot by s. */
    stakes: readonly number[];
    /** Rest after a raid ends, in game seconds (play and away). */
    restSeconds: number;
    levels: readonly RaidLevelDef[];
    /** Computer-controlled targets and the era from which each can be raided. Loot never depends on them. */
    targets: readonly { id: string; name: string; era: string }[];
  };
  /** Being raided while away (docs/milestones/M6b.md §3.1). Times are game seconds. */
  defense: {
    /** Id of the era from which the player is raided. */
    era: string;
    /** No raid in the first seconds of each absence; only time after it counts towards the next raid. */
    graceSeconds: number;
    /**
     * An absence ends only with a real visit: collecting the deposit, or this many seconds of play. A shorter look at the game without a
     * collect continues the same absence (its grace isn't given again). User decision 2026-12-15, after the full M6 check.
     */
    visitSeconds: number;
    /** A raid is due once this much counted time away has added up. */
    raidEverySeconds: number;
    /** The rolling "day" of the limit below. */
    windowSeconds: number;
    /** Most raids in one window, shielded ones included. */
    maxRaidsPerWindow: number;
    /** Most raids in one absence, shielded ones included. */
    maxRaidsPerAbsence: number;
    /** A theft takes a share of the deposit at that moment, uniform in [min, max] and drawn per theft with the saved rng... */
    stealShare: readonly [number, number];
    /**
     * ...but all thefts since the last collect together take at most this share of the deposit's coins (what it holds plus what was stolen
     * from it since the last collect), uniform in [min, max] and drawn once, at the first theft after a collect, with the saved rng.
     */
    absenceTheftCap: readonly [number, number];
    /** A damaged line makes this share until it is repaired. */
    damagedPay: number;
    /** The repair costs so many seconds of normal income. */
    repairIncomeSeconds: number;
    /** Revenge is possible so long after a raid, and pays this much more loot. */
    revengeSeconds: number;
    revengeBonus: number;
    /** Entries kept in the raid log. */
    logSize: number;
  };
  shields: {
    /** Most shields a player can hold. */
    max: number;
    /** Shields given when the era of defending is reached. */
    atUnlock: number;
  };
  /** The capsule (docs/milestones/M5c.md). */
  capsule: {
    /** Id of the era from which it is open. */
    era: string;
    /** Each pays so many seconds of normal income, at most this share of the era goal. */
    flights: readonly { hours: number; incomeSeconds: number; maxGoalShare: number }[];
  };
  /** The Turbo meter and its cards (docs/milestones/M4b.md §3.3). */
  turbo: {
    /** Id of the era from which it is open. */
    era: string;
    /** Taps that fill it, and how many taps a second of play counts for by itself. */
    tapsToFill: number;
    chargePerSecond: number;
    /** Rest after picking a card; also runs while the player is away. */
    restSeconds: number;
    boostMultiplier: number;
    boostSeconds: number;
    /** Coin bag: seconds of normal income, at most this share of the era goal. */
    bagIncomeSeconds: number;
    bagMaxGoalShare: number;
    /** Sale on vehicles, mechanics and Shop items. Runs from the first purchase, saves at most this many seconds of normal income. */
    saleShare: number;
    saleSeconds: number;
    saleMaxIncomeSeconds: number;
    /** Energy of the energy card. */
    energyReward: number;
    /** Cards a full meter offers. */
    cardsOffered: number;
  };
  /** Daily gifts, the streak and missions (docs/milestones/M7.md §3.4). Rough until M9. */
  daily: {
    /** The day gifts by days played, repeating (never by the streak: a break never makes them smaller). */
    dayGifts: readonly Reward[];
    /** Shields with every day-gift claim, from the era of defending on. */
    dailyShields: number;
    /** What a part of a reward that can't be given yet pays instead: per energy, per Turbo fill, per shield. */
    fallbacks: { energy: CoinReward; turbo: CoinReward; shields: CoinReward };
    /** Visit gifts: given on real visits, at most `perDay` a local day, `gapSeconds` of game time apart. */
    gifts: { perDay: number; gapSeconds: number; reward: Reward };
    missionsPerDay: number;
    /** The random bonus for all of a day's missions (seeded). */
    allDoneTable: readonly { weight: number; reward: Reward }[];
    streak: {
      /** A broken streak can be won back if at most this many local days were missed. */
      winBackMaxMissedDays: number;
      /** A gap of local days breaks the streak only if this much game time passed since the last streak day too (time-zone jumps). */
      breakMinGameSeconds: number;
      /** Ascending by day. */
      milestones: readonly StreakMilestoneDef[];
      /** After the last milestone, one every so many days, with the last milestone's gift and no perk. */
      repeatEveryDays: number;
      /** The most all perks together may add, kind by kind (the pacing guard). */
      perkCaps: PerkTotals;
    };
    /** The mission pool. */
    missions: readonly MissionDef[];
  };
  /** When the game may ask for a store review (docs/milestones/M7.md §3.8). */
  review: {
    minDaysPlayed: number;
    /** No ask this long (game time) after a theft or an alarm. */
    lossQuietSeconds: number;
    /** Local days between two asks. */
    minDaysBetween: number;
    maxAsks: number;
  };
  offline: {
    /** Absences shorter than this pay coins like online play (no deposit, no return screen). */
    minAwaySeconds: number;
    /** Absences at least this long show the return screen (shorter ones fill the deposit quietly). */
    returnScreenSeconds: number;
    /** Most game time one return can add. */
    maxAwaySeconds: number;
    /** How far the last-seen wall-clock stamp may stay ahead of the wall clock. */
    maxClockDebtSeconds: number;
  };
  /** Upper bounds for values loaded from a save (clamped; game time is rebased). Money in play never goes above maxCoins either. */
  saveLimits: {
    /** Highest line level. */
    maxLineLevel: number;
    /** Highest coins and coins earned this run. */
    maxCoins: number;
    /** Highest game time in seconds; a save above it is rebased (all game-time stamps shifted down). */
    maxElapsedSeconds: number;
    /** Highest number of Blueprints. */
    maxBlueprints: number;
    /** An open raid's safes: how many, and the units of loot in one. Well above any level's, so that a level can change. */
    maxRaidSafes: number;
    maxSafeUnits: number;
    /** Highest bag size of a loaded raid, so that a raid stays valid if an update removes a size from raids.stakes. */
    maxRaidStake: number;
    /** Most entries of a loaded raid log. */
    maxRaidLog: number;
  };
}
