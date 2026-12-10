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
  /** In unlock order. */
  lines: LineDef[];
  shop: ShopItemDef[];
}

export interface Content {
  eras: EraDef[];
  lines: {
    /** Level from which a mechanic can be hired. */
    mechanicLevel: number;
    /** Levels at which the repair speed is multiplied. */
    speedMilestones: number[];
    milestoneSpeedMultiplier: number;
  };
  taps: {
    /** At most this many taps are accepted per window (all lines together). */
    maxPerSecond: number;
    windowSeconds: number;
    /** Fraction of a repair one tap adds, at tap power ×1. */
    progressPerTap: number;
  };
  /** Upper bounds checked when a save is loaded; a save above them is rejected. */
  saveLimits: {
    /** Highest line level. */
    maxLineLevel: number;
    /** Highest coins and coins earned this run. */
    maxCoins: number;
    /** Highest game time in seconds. */
    maxElapsedSeconds: number;
  };
}
