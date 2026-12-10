/**
 * Era background with placeholder shapes (docs/ui/era-change.md §4.2): the mood color, a soft glow behind the coins and at
 * most three flat shapes in the corners of y 0–304. The cards cover everything below.
 */
import * as Phaser from "phaser";
import { DEPTH, getLook, lighten } from "./theme";

const GLOW = { x: 360, y: 92, r: 260, strength: 0.18, rings: 14 };

type G = Phaser.GameObjects.Graphics;

const SHAPES: Record<string, (g: G) => void> = {
  // A hanging lamp and a shelf.
  garage: (g) => {
    g.fillRect(636, 0, 6, 40);
    g.fillTriangle(600, 72, 678, 72, 639, 36);
    g.fillRect(0, 280, 150, 10);
    g.fillRect(24, 262, 30, 18);
    g.fillRect(70, 264, 46, 16);
  },
  // A window with the morning sun.
  workshop: (g) => {
    g.fillRect(588, 28, 112, 100);
    g.fillStyle(getLook().mood, 1);
    g.fillRect(598, 38, 92, 80);
    g.fillStyle(lighten(getLook().mood, 0.22), 1);
    g.fillCircle(660, 84, 24);
    g.fillRect(641, 38, 6, 80);
  },
  // Chimneys.
  factory: (g) => {
    g.fillRect(608, 60, 34, 244);
    g.fillRect(660, 24, 38, 280);
    g.fillCircle(640, 34, 18);
    g.fillCircle(612, 20, 12);
  },
  // A launch tower.
  launchPad: (g) => {
    g.fillRect(640, 24, 12, 280);
    g.fillRect(684, 24, 12, 280);
    for (let y = 40; y < 300; y += 44) g.fillRect(640, y, 56, 8);
  },
  // A planet with a ring.
  orbit: (g) => {
    g.fillCircle(640, 96, 46);
    g.fillEllipse(640, 96, 152, 22);
    stars(g);
  },
  galaxy: (g) => stars(g),
};

function stars(g: G): void {
  g.fillStyle(getLook().light, 0.55);
  const spots: [number, number, number][] = [[206, 20, 4], [262, 168, 3], [548, 30, 5], [604, 150, 4], [690, 40, 6], [668, 166, 3], [108, 22, 5]];
  for (const [x, y, r] of spots) {
    g.fillTriangle(x - r, y, x + r, y, x, y - r * 2.4);
    g.fillTriangle(x - r, y, x + r, y, x, y + r * 2.4);
  }
}

export function drawBackdrop(scene: Phaser.Scene, eraId: string): void {
  const { mood, light } = getLook();
  const g = scene.add.graphics().setDepth(DEPTH.backdrop);
  g.fillStyle(lighten(mood, 0.1), 1);
  SHAPES[eraId]?.(g);
  // Rings on top of each other: each adds a little, the center is the brightest.
  for (let i = GLOW.rings; i > 0; i--) {
    g.fillStyle(light, GLOW.strength / GLOW.rings);
    g.fillCircle(GLOW.x, GLOW.y, (GLOW.r * i) / GLOW.rings);
  }
}
