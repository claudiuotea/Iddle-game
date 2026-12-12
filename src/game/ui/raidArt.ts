/** Simple drawings for the raids: a battery (energy) and a safe. The lightning bolt is the Turbo's. */
import type * as Phaser from "phaser";
import { COLOR, MEANING } from "./theme";

/** A battery, 40 × 24 at scale 1, centered on (x, y). */
export function drawBattery(g: Phaser.GameObjects.Graphics, x: number, y: number, scale = 1): void {
  const s = scale;
  g.lineStyle(3, COLOR.outline, 1);
  g.fillStyle(COLOR.white, 1);
  g.fillRoundedRect(x - 20 * s, y - 12 * s, 36 * s, 24 * s, 5 * s);
  g.fillStyle(MEANING.energy.fill, 1);
  for (let i = 0; i < 3; i++) g.fillRect(x + (-16 + i * 10) * s, y - 8 * s, 8 * s, 16 * s);
  g.strokeRoundedRect(x - 20 * s, y - 12 * s, 36 * s, 24 * s, 5 * s);
  g.fillStyle(COLOR.outline, 1);
  g.fillRect(x + 16 * s, y - 5 * s, 5 * s, 10 * s);
}

/** A safe's wheel, centered on (x, y). */
export function drawWheel(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
  g.fillStyle(COLOR.card, 1);
  g.fillCircle(x, y, r);
  g.lineStyle(4, COLOR.outline, 1);
  g.strokeCircle(x, y, r);
  for (let i = 0; i < 3; i++) {
    const a = (Math.PI * i) / 3 + Math.PI / 6;
    const [dx, dy] = [Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35];
    g.lineBetween(x - dx, y - dy, x + dx, y + dy);
  }
  g.fillStyle(COLOR.outline, 1);
  g.fillCircle(x, y, r * 0.3);
}
