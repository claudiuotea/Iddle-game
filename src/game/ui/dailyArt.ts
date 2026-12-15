/** Placeholder drawings for the daily screens until M10 (docs/ui/daily.md): reward icons, the flame, the calendar page. */
import type * as Phaser from "phaser";
import type { RewardIcon } from "../dailyTexts";
import { drawBattery } from "./raidArt";
import { drawShield } from "./ShieldChip";
import { COLOR, MEANING, drawCoin } from "./theme";

/** A reward's icon, `size` across, centered on (x, y). */
export function drawRewardIcon(g: Phaser.GameObjects.Graphics, icon: RewardIcon, x: number, y: number, size: number): void {
  switch (icon) {
    case "coin":
      drawCoin(g, x, y, size);
      return;
    case "energy":
      drawBattery(g, x, y, size / 44);
      return;
    case "shield":
      drawShield(g, x, y, size * 0.75, size * 0.9, true);
      return;
    case "turbo": {
      g.fillStyle(MEANING.turbo.fill, 1);
      g.fillCircle(x, y, size / 2);
      g.lineStyle(3, COLOR.outline, 1);
      g.strokeCircle(x, y, size / 2);
      // A lightning bolt (as the Turbo button's), drawn at (x, y).
      const k = (size * 0.6) / 40;
      const bolt = [4, -20, -12, 3, -1, 3, -4, 20, 12, -4, 1, -4];
      g.fillStyle(COLOR.white, 1);
      g.beginPath();
      g.moveTo(x + bolt[0]! * k, y + bolt[1]! * k);
      for (let i = 2; i < bolt.length; i += 2) g.lineTo(x + bolt[i]! * k, y + bolt[i + 1]! * k);
      g.closePath();
      g.fillPath();
      g.strokePath();
      return;
    }
  }
}

/** The streak flame, `size` high, centered on (x, y): lit (coin gold and orange) or unlit (outline only, a win-back day). */
export function drawFlame(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number, lit = true): void {
  const s = size / 2;
  const outer = [0, -1, 0.55, -0.1, 0.5, 0.45, 0, 0.8, -0.5, 0.45, -0.55, -0.1].map((v) => v * s);
  g.fillStyle(lit ? MEANING.goal.fill : COLOR.card, lit ? 1 : 0.4);
  g.beginPath();
  g.moveTo(x + outer[0]!, y + outer[1]!);
  for (let i = 2; i < outer.length; i += 2) g.lineTo(x + outer[i]!, y + outer[i + 1]!);
  g.closePath();
  g.fillPath();
  if (lit) {
    g.fillStyle(MEANING.coin.fill, 1);
    g.fillCircle(x, y + 0.35 * s, 0.28 * s);
  }
  g.lineStyle(3, COLOR.outline, 1);
  g.strokePath();
}

/** The DAILY icon: a cream calendar page with an orange top band, two rings and a check. */
export function drawCalendar(g: Phaser.GameObjects.Graphics): void {
  g.fillStyle(COLOR.card, 1);
  g.fillRoundedRect(-26, -26, 52, 52, 8);
  g.fillStyle(MEANING.goal.fill, 1);
  g.fillRect(-26, -26, 52, 14);
  g.lineStyle(4, COLOR.outline, 1);
  g.strokeRoundedRect(-26, -26, 52, 52, 8);
  g.lineStyle(3, COLOR.outline, 1);
  g.lineBetween(-12, -32, -12, -20);
  g.lineBetween(12, -32, 12, -20);
  g.lineStyle(5, MEANING.buy.edge, 1);
  g.lineBetween(-12, 6, -3, 15);
  g.lineBetween(-3, 15, 14, -4);
}
