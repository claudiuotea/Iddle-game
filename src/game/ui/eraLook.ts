/**
 * How each era looks (docs/ui/era-change.md §4.2, art/STYLE.md §6): four things change, everything else stays the same.
 * Data only, without Phaser, so a test can check that every era has an entry.
 */
export interface EraLook {
  /** Background of the screen. */
  mood: number;
  /** Panels: goal strip, nav, chips, modals. */
  panel: number;
  /** The page around the game, and the dark edge of panel-colored buttons. */
  edge: number;
  /** Era name and glow. */
  light: number;
  /** Behind the vehicles, and the floor they stand on. */
  box: number;
  floor: number;
}

export const ERA_LOOK: Record<string, EraLook> = {
  garage: { mood: 0x34366b, panel: 0x222346, edge: 0x171830, light: 0xffc46b, box: 0xd6dbf2, floor: 0xb9c0e2 },
  workshop: { mood: 0x24545c, panel: 0x17373c, edge: 0x102629, light: 0xffe3a6, box: 0xcfe6e6, floor: 0xafd0d1 },
  factory: { mood: 0x5c3040, panel: 0x3c1f2a, edge: 0x29161d, light: 0xff9a5c, box: 0xf1dace, floor: 0xddbdae },
  launchPad: { mood: 0x365488, panel: 0x233758, edge: 0x18263d, light: 0xffb59a, box: 0xcfe2f7, floor: 0xafc9e6 },
  orbit: { mood: 0x1a2350, panel: 0x111734, edge: 0x0c1024, light: 0x7fd8d2, box: 0xdbddf0, floor: 0xbcc0de },
  galaxy: { mood: 0x4b2a78, panel: 0x311b4e, edge: 0x221336, light: 0xf3a6d8, box: 0xe6d8f2, floor: 0xcdb9e2 },
};

/** A visible default, so a missing era is noticed but doesn't break the game. */
export const ERA_LOOK_DEFAULT: EraLook = { mood: 0x555555, panel: 0x333333, edge: 0x222222, light: 0xffffff, box: 0xdddddd, floor: 0xbbbbbb };

/** An era's look. Every repeated run of an era keeps its colors, but takes the light color of another era in turn. */
export function eraLook(eraId: string, run = 1): EraLook {
  const look = ERA_LOOK[eraId] ?? ERA_LOOK_DEFAULT;
  if (run <= 1) return look;
  const others = Object.entries(ERA_LOOK).filter(([id]) => id !== eraId);
  const lights = [look, ...others.map(([, other]) => other)].map((l) => l.light);
  return { ...look, light: lights[(run - 1) % lights.length]! };
}

/** A color as CSS: 0x34366b → "#34366b". */
export const cssColor = (color: number): string => `#${color.toString(16).padStart(6, "0")}`;
