/**
 * Buy-amount toggle ×1 / ×10 / MAX (docs/ui/garage-screen.md §6.1): right of the goal strip,
 * x 584–704, y 176–256. A UI preference only; the scene decides what each amount buys.
 */
import * as Phaser from "phaser";
import type { BuyAmount } from "../../core/view";
import { COLOR, CSS, DEPTH, FONT, HIT_PAD, T, addText, styleText, getLook } from "./theme";

const BOX = { x: 584, y: 176, w: 120, h: 80 };
/** The hit area grows 8 gu on every side; toward the goal strip that leaves 8 gu of dead space. */
const HIT = { x: BOX.x - HIT_PAD, y: BOX.y - HIT_PAD, w: BOX.w + HIT_PAD * 2, h: BOX.h + HIT_PAD * 2 };
const PRESS_SCALE = 0.94;

export class BuyToggle {
  private readonly root: Phaser.GameObjects.Container;
  private readonly box: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly amount: Phaser.GameObjects.Text;
  private shown: BuyAmount | null = null;

  constructor(private readonly scene: Phaser.Scene, onTap: () => void) {
    // Root at the box center, so press and pop scale around the center.
    this.root = scene.add.container(BOX.x + BOX.w / 2, BOX.y + BOX.h / 2).setDepth(DEPTH.hud);
    this.box = scene.add.graphics();
    this.title = addText(scene, 0, -18, "BUY", FONT.tiny, CSS.white).setOrigin(0.5).setLetterSpacing(4);
    this.amount = addText(scene, 0, 14, "", FONT.button, CSS.white, true).setOrigin(0.5);
    this.root.add([this.box, this.title, this.amount]);

    const zone = scene.add.zone(HIT.x + HIT.w / 2, HIT.y + HIT.h / 2, HIT.w, HIT.h).setInteractive().setDepth(DEPTH.hud);
    const press = (down: boolean) => {
      scene.tweens.killTweensOf(this.root);
      scene.tweens.add({ targets: this.root, scale: down ? PRESS_SCALE : 1, duration: T.press, ease: "Quad.out" });
    };
    let pressed = false;
    zone.on("pointerdown", () => {
      pressed = true;
      press(true);
    });
    zone.on("pointerout", () => {
      if (pressed) press(false);
      pressed = false;
    });
    zone.on("pointerup", () => {
      if (!pressed) return;
      pressed = false;
      press(false);
      onTap();
    });
  }

  /** Shows the amount; a changed label pops (t.pop). */
  update(amount: BuyAmount): void {
    if (amount === this.shown) return;
    const first = this.shown === null;
    this.shown = amount;
    const isDefault = amount === 1;
    // ×1 (default): slate with white stroked text. ×10 / MAX: cream with dark text, visible at a glance.
    this.box.clear();
    this.box.fillStyle(isDefault ? getLook().panel : COLOR.card, 1);
    this.box.fillRoundedRect(-BOX.w / 2, -BOX.h / 2, BOX.w, BOX.h, 20);
    this.box.lineStyle(4, COLOR.outline, 1);
    this.box.strokeRoundedRect(-BOX.w / 2, -BOX.h / 2, BOX.w, BOX.h, 20);
    const color = isDefault ? CSS.white : CSS.textDark;
    styleText(this.title, isDefault ? CSS.white : CSS.textDark, isDefault ? FONT.tiny.stroke : 0);
    styleText(this.amount, color, isDefault ? FONT.button.stroke : 0);
    this.amount.setText(amount === "max" ? "MAX" : `×${amount}`);
    if (!first) this.scene.tweens.add({ targets: this.amount, scale: { from: 1.35, to: 1 }, duration: T.pop, ease: "Back.out" });
  }
}
