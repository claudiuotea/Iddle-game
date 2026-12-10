/**
 * Placeholder vehicles until M10: a paint (art/STYLE.md §6) and a simple shape per line. The three shapes of an era
 * differ in outline, not only in color. Drawn around (0, 0): about ±95 wide, ground at y 48. No Phaser at run time,
 * so a test can check that every line has an entry and run the drawings.
 */
import type * as Phaser from "phaser";

type G = Phaser.GameObjects.Graphics;

interface Colors {
  paint: number;
  /** Outlines, tyres and dark parts. */
  dark: number;
  glass: number;
  metal: number;
  accent: number;
  /** A second paint (black on a silhouette, like everything else). */
  second: (paint: number) => number;
}

interface LineArt {
  paint: number;
  draw: (g: G, c: Colors) => void;
}

const OUTLINE = 0x2a1e2e;
const SILHOUETTE = 0x120c14;
const GLASS = 0x9fd4ea;
const METAL = 0xcbd0e6;
const ACCENT = 0xf4e6c8;

const PAINT = {
  tomato: 0xdb4e22,
  mint: 0x45c2a4,
  plum: 0x994ba3,
  ice: 0xa9d8ea,
  moss: 0x93a63c,
  cherry: 0xa82848,
  mustard: 0xd79a2b,
  petrol: 0x23788a,
  denim: 0x3d5a9e,
  ivory: 0xf4e6c8,
} as const;

const STROKE = 4;
const GROUND = 48;

function poly(g: G, c: Colors, fill: number, points: [number, number][]): void {
  // Graphics only reads x and y.
  const path = points.map(([x, y]) => ({ x, y })) as Phaser.Math.Vector2[];
  g.fillStyle(fill, 1);
  g.fillPoints(path, true);
  g.lineStyle(STROKE, c.dark, 1);
  g.strokePoints(path, true, true);
}

function box(g: G, c: Colors, fill: number, x: number, y: number, w: number, h: number, r: number): void {
  g.fillStyle(fill, 1);
  g.fillRoundedRect(x, y, w, h, r);
  g.lineStyle(STROKE, c.dark, 1);
  g.strokeRoundedRect(x, y, w, h, r);
}

function disc(g: G, c: Colors, fill: number, x: number, y: number, r: number): void {
  g.fillStyle(fill, 1);
  g.fillCircle(x, y, r);
  g.lineStyle(STROKE, c.dark, 1);
  g.strokeCircle(x, y, r);
}

function oval(g: G, c: Colors, fill: number, x: number, y: number, w: number, h: number): void {
  g.fillStyle(fill, 1);
  g.fillEllipse(x, y, w, h);
  g.lineStyle(STROKE, c.dark, 1);
  g.strokeEllipse(x, y, w, h);
}

function tube(g: G, color: number, width: number, points: [number, number][]): void {
  g.lineStyle(width, color, 1);
  for (let i = 1; i < points.length; i++) g.lineBetween(...points[i - 1]!, ...points[i]!);
}

/** A wheel on the ground. */
function wheel(g: G, c: Colors, x: number, r: number): void {
  g.fillStyle(c.dark, 1);
  g.fillCircle(x, GROUND - r, r);
  g.fillStyle(c.metal, 1);
  g.fillCircle(x, GROUND - r, r * 0.45);
}

export const LINE_ART: Record<string, LineArt> = {
  // ---------- Garage ----------
  bicycle: {
    paint: PAINT.tomato,
    draw: (g, c) => {
      g.lineStyle(7, c.dark, 1);
      g.strokeCircle(-40, 21, 24);
      g.strokeCircle(40, 21, 24);
      tube(g, c.paint, 7, [[-40, 21], [-6, -12], [30, -12], [40, 21]]);
      tube(g, c.paint, 7, [[-6, -12], [2, 21], [-40, 21]]);
      tube(g, c.dark, 6, [[30, -12], [26, -30]]);
      tube(g, c.dark, 6, [[18, -30], [36, -30]]);
      tube(g, c.dark, 6, [[-14, -20], [2, -20]]);
    },
  },
  scooter: {
    paint: PAINT.mint,
    draw: (g, c) => {
      wheel(g, c, -44, 16);
      wheel(g, c, 46, 16);
      tube(g, c.dark, 12, [[42, 22], [32, -36]]);
      box(g, c, c.paint, -62, 10, 104, 18, 8);
      box(g, c, c.paint, -66, -8, 50, 24, 10);
      tube(g, c.dark, 7, [[18, -38], [44, -38]]);
    },
  },
  motorbike: {
    paint: PAINT.plum,
    draw: (g, c) => {
      wheel(g, c, -52, 24);
      wheel(g, c, 52, 24);
      tube(g, c.metal, 8, [[52, 24], [36, -26]]);
      box(g, c, c.metal, -22, 8, 44, 28, 8);
      box(g, c, c.paint, -44, -16, 84, 28, 14);
      box(g, c, c.dark, -50, -26, 50, 14, 7);
      tube(g, c.dark, 7, [[34, -22], [46, -40], [30, -44]]);
    },
  },
  // ---------- Workshop ----------
  hatchback: {
    paint: PAINT.ice,
    draw: (g, c) => {
      poly(g, c, c.paint, [[-58, 34], [-60, 0], [-46, -44], [24, -44], [42, -6], [62, 2], [64, 34]]);
      poly(g, c, c.glass, [[-44, -8], [-36, -34], [-12, -34], [-12, -8]]);
      poly(g, c, c.glass, [[0, -8], [0, -34], [18, -34], [30, -8]]);
      wheel(g, c, -34, 17);
      wheel(g, c, 38, 17);
    },
  },
  pickup: {
    paint: PAINT.moss,
    draw: (g, c) => {
      poly(g, c, c.paint, [[-94, 30], [-94, -8], [-12, -8], [-4, -42], [34, -42], [54, -8], [92, -2], [94, 30]]);
      poly(g, c, c.glass, [[6, -10], [10, -32], [28, -32], [42, -10]]);
      box(g, c, c.accent, -80, -22, 30, 16, 3);
      wheel(g, c, -58, 19);
      wheel(g, c, 60, 19);
    },
  },
  sportsCar: {
    paint: PAINT.cherry,
    draw: (g, c) => {
      tube(g, c.dark, 7, [[-96, -14], [-70, -14]]);
      tube(g, c.dark, 6, [[-82, -12], [-78, 6]]);
      poly(g, c, c.paint, [[-92, 36], [-90, 8], [-44, 0], [-18, -18], [16, -18], [40, 2], [96, 24], [96, 36]]);
      poly(g, c, c.glass, [[-22, 2], [-10, -10], [12, -10], [26, 4]]);
      wheel(g, c, -56, 16);
      wheel(g, c, 56, 16);
    },
  },
  // ---------- Factory ----------
  bus: {
    paint: PAINT.mint,
    draw: (g, c) => {
      box(g, c, c.paint, -96, -48, 192, 84, 12);
      for (let i = 0; i < 4; i++) box(g, c, c.glass, -84 + i * 44, -36, 34, 28, 4);
      tube(g, c.accent, 8, [[-92, 10], [92, 10]]);
      wheel(g, c, -56, 17);
      wheel(g, c, 60, 17);
    },
  },
  truck: {
    paint: PAINT.petrol,
    draw: (g, c) => {
      box(g, c, c.metal, -96, -50, 116, 80, 4);
      poly(g, c, c.paint, [[26, 32], [26, -28], [62, -28], [78, 0], [94, 4], [94, 32]]);
      poly(g, c, c.glass, [[40, -2], [40, -18], [58, -18], [68, -2]]);
      wheel(g, c, -74, 16);
      wheel(g, c, -36, 16);
      wheel(g, c, 66, 16);
    },
  },
  excavator: {
    paint: PAINT.mustard,
    draw: (g, c) => {
      tube(g, c.dark, 18, [[-8, 2], [38, -44], [78, -8]]);
      tube(g, c.paint, 11, [[-8, 2], [38, -44], [78, -8]]);
      poly(g, c, c.metal, [[64, -8], [94, -8], [88, 24], [66, 18]]);
      box(g, c, c.paint, -78, -16, 86, 38, 8);
      box(g, c, c.glass, -34, -46, 38, 42, 6);
      box(g, c, c.dark, -84, 24, 104, 24, 12);
      for (let i = 0; i < 4; i++) {
        g.fillStyle(c.metal, 1);
        g.fillCircle(-68 + i * 24, 36, 6);
      }
    },
  },
  // ---------- Launch Pad ----------
  propPlane: {
    paint: PAINT.tomato,
    draw: (g, c) => {
      poly(g, c, c.paint, [[-72, 0], [-94, -36], [-70, -36], [-46, -8]]);
      poly(g, c, c.paint, [[-84, -8], [40, -20], [70, -14], [70, 20], [36, 26], [-40, 16]]);
      poly(g, c, c.glass, [[-8, -18], [2, -36], [26, -36], [34, -20]]);
      box(g, c, c.accent, -34, 2, 76, 12, 6);
      tube(g, c.dark, 7, [[78, -40], [78, 42]]);
      disc(g, c, c.metal, 78, 2, 8);
      wheel(g, c, 34, 11);
    },
  },
  jet: {
    paint: PAINT.denim,
    draw: (g, c) => {
      poly(g, c, c.paint, [[-80, 0], [-98, -46], [-74, -46], [-36, -6]]);
      poly(g, c, c.paint, [[-90, 18], [-84, -6], [40, -14], [98, 10], [44, 22]]);
      poly(g, c, c.accent, [[-4, 8], [34, 8], [-34, 42], [-58, 42]]);
      poly(g, c, c.glass, [[28, -12], [40, -26], [58, -20], [66, -4]]);
    },
  },
  testRocket: {
    paint: PAINT.ivory,
    draw: (g, c) => {
      poly(g, c, c.second(PAINT.tomato), [[-18, 8], [-44, 40], [-18, 34]]);
      poly(g, c, c.second(PAINT.tomato), [[18, 8], [44, 40], [18, 34]]);
      poly(g, c, c.paint, [[-20, 36], [-22, -14], [0, -58], [22, -14], [20, 36]]);
      disc(g, c, c.glass, 0, -12, 9);
      tube(g, c.second(PAINT.tomato), 8, [[-19, 16], [19, 16]]);
      box(g, c, c.metal, -12, 36, 24, 12, 3);
    },
  },
  // ---------- Orbit ----------
  satellite: {
    paint: PAINT.mustard,
    draw: (g, c) => {
      tube(g, c.dark, 8, [[-40, 4], [40, 4]]);
      box(g, c, c.second(PAINT.denim), -96, -18, 58, 44, 3);
      box(g, c, c.second(PAINT.denim), 38, -18, 58, 44, 3);
      tube(g, c.metal, 3, [[-67, -16], [-67, 24]]);
      tube(g, c.metal, 3, [[67, -16], [67, 24]]);
      box(g, c, c.paint, -22, -20, 44, 50, 6);
      tube(g, c.dark, 6, [[0, -20], [0, -36]]);
      oval(g, c, c.metal, 0, -40, 48, 16);
    },
  },
  spaceCapsule: {
    paint: PAINT.ice,
    draw: (g, c) => {
      poly(g, c, c.paint, [[-52, 30], [-20, -42], [20, -42], [52, 30]]);
      box(g, c, c.metal, -16, -54, 32, 12, 3);
      disc(g, c, c.glass, 0, -8, 13);
      box(g, c, c.second(PAINT.plum), -58, 28, 116, 16, 8);
    },
  },
  stationModule: {
    paint: PAINT.petrol,
    draw: (g, c) => {
      tube(g, c.dark, 8, [[0, -50], [0, 46]]);
      box(g, c, c.second(PAINT.mustard), -54, -54, 108, 16, 3);
      box(g, c, c.paint, -96, -18, 84, 40, 14);
      box(g, c, c.paint, 12, -18, 84, 40, 14);
      box(g, c, c.metal, -22, -28, 44, 62, 8);
      disc(g, c, c.glass, -60, 2, 9);
      disc(g, c, c.glass, 60, 2, 9);
    },
  },
  // ---------- Galaxy ----------
  shuttle: {
    paint: PAINT.ivory,
    draw: (g, c) => {
      poly(g, c, c.second(PAINT.denim), [[-70, -10], [-92, -52], [-66, -52], [-34, -14]]);
      box(g, c, c.metal, -98, -6, 18, 30, 4);
      poly(g, c, c.paint, [[-84, 30], [-84, -14], [44, -18], [86, 8], [92, 30]]);
      poly(g, c, c.second(PAINT.denim), [[-84, 40], [-84, 22], [10, 22], [44, 40]]);
      poly(g, c, c.glass, [[42, -14], [62, -2], [58, 4], [38, 0]]);
    },
  },
  starship: {
    paint: PAINT.mint,
    draw: (g, c) => {
      tube(g, c.dark, 7, [[-34, 18], [-48, 46]]);
      tube(g, c.dark, 7, [[34, 18], [48, 46]]);
      oval(g, c, c.glass, 0, -12, 84, 64);
      oval(g, c, c.paint, 0, 8, 192, 40);
      for (const x of [-64, -22, 22, 64]) {
        g.fillStyle(c.accent, 1);
        g.fillCircle(x, 10, 6);
      }
    },
  },
  warpCruiser: {
    paint: PAINT.plum,
    draw: (g, c) => {
      poly(g, c, c.paint, [[-94, 14], [-70, -8], [30, -12], [98, 4], [30, 18]]);
      g.lineStyle(20, c.dark, 1);
      g.strokeEllipse(-20, 2, 48, 88);
      g.lineStyle(12, c.metal, 1);
      g.strokeEllipse(-20, 2, 48, 88);
      poly(g, c, c.glass, [[34, -8], [62, -2], [58, 4], [32, 2]]);
      disc(g, c, c.accent, -86, 4, 8);
    },
  },
};

/** Plain box with wheels in a loud color, so a missing entry is noticed. */
export const LINE_ART_DEFAULT: LineArt = {
  paint: 0xff00ff,
  draw: (g, c) => {
    box(g, c, c.paint, -60, -20, 120, 50, 8);
    wheel(g, c, -36, 16);
    wheel(g, c, 36, 16);
  },
};

export function linePaint(lineId: string): number {
  return (LINE_ART[lineId] ?? LINE_ART_DEFAULT).paint;
}

/** Draws a line's vehicle; `silhouette` for locked lines. */
export function drawVehicle(g: G, lineId: string, silhouette = false): void {
  const art = LINE_ART[lineId] ?? LINE_ART_DEFAULT;
  const s = SILHOUETTE;
  art.draw(
    g,
    silhouette
      ? { paint: s, dark: s, glass: s, metal: s, accent: s, second: () => s }
      : { paint: art.paint, dark: OUTLINE, glass: GLASS, metal: METAL, accent: ACCENT, second: (paint) => paint },
  );
}
