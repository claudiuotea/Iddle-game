/** What is active right now, in the free row between the goal strip and the cards: "×2 INCOME 1:42", "SALE −10% 0:24" (docs/ui/era-change.md §11.1). */
import * as Phaser from "phaser";
import type { EffectChip } from "../turboTexts";
import { COLOR, CSS, DEPTH, FONT, MEANING, T, addText } from "./theme";

const Y = 280;
const W = 336;
const H = 30;
const XS = { boost: 16 + W / 2, sale: 704 - W / 2 };
const BLINK_SECONDS = 5;

export class EffectRow {
  private readonly chips = new Map<EffectChip["key"], { root: Phaser.GameObjects.Container; text: Phaser.GameObjects.Text }>();

  constructor(private readonly scene: Phaser.Scene) {
    for (const key of ["boost", "sale"] as const) {
      const root = scene.add.container(XS[key], Y).setDepth(DEPTH.hud).setVisible(false);
      const bg = scene.add.graphics();
      bg.fillStyle(MEANING.turbo.fill, 1);
      bg.fillRoundedRect(-W / 2, -H / 2, W, H, H / 2);
      bg.lineStyle(3, COLOR.outline, 1);
      bg.strokeRoundedRect(-W / 2, -H / 2, W, H, H / 2);
      const text = addText(scene, 0, 0, "", FONT.tiny, CSS.white, true).setOrigin(0.5);
      root.add([bg, text]);
      this.chips.set(key, { root, text });
    }
  }

  update(active: EffectChip[]): void {
    for (const [key, { root, text }] of this.chips) {
      const chip = active.find((c) => c.key === key);
      if (chip && !root.visible) this.scene.tweens.add({ targets: root, scale: { from: 1.15, to: 1 }, duration: T.pop, ease: "Back.out" });
      root.setVisible(chip !== undefined);
      if (!chip) continue;
      text.setText(chip.text);
      // Two soft blinks in the last seconds.
      const left = chip.secondsLeft;
      root.setAlpha(left !== null && left < BLINK_SECONDS ? 0.75 + 0.25 * Math.cos((left / BLINK_SECONDS) * 4 * Math.PI) : 1);
    }
  }
}
