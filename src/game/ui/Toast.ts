/**
 * Toast (docs/ui/style-guide.md §6.4): one short message above the bottom nav; a new one replaces the old.
 */
import * as Phaser from "phaser";
import { COLOR, CSS, DEPTH, FONT, addText, getLook } from "./theme";

const CENTER_Y = 1100;
const SHOW_MS = 1800;
const MAX_W = 680;
const PAD_X = 28;
const PAD_Y = 12;
const MIN_H = 56;

export class Toast {
  private readonly root: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private message = "";
  private hideTimer: Phaser.Time.TimerEvent | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    this.root = scene.add.container(360, CENTER_Y).setDepth(DEPTH.toast).setVisible(false);
    this.bg = scene.add.graphics();
    this.text = addText(scene, 0, 0, "", FONT.body, CSS.white).setOrigin(0.5).setAlign("center").setWordWrapWidth(MAX_W - PAD_X * 2);
    this.root.add([this.bg, this.text]);
  }

  /** Shows a message (long ones wrap onto more lines) for `durationMs`. */
  show(message: string, durationMs = SHOW_MS, centerY = CENTER_Y): void {
    this.message = message;
    this.text.setText(message);
    const w = Math.min(MAX_W, this.text.width + PAD_X * 2);
    const h = Math.max(MIN_H, this.text.height + PAD_Y * 2);
    this.bg.clear();
    this.bg.fillStyle(getLook().panel, 0.96);
    this.bg.fillRoundedRect(-w / 2, -h / 2, w, h, MIN_H / 2);
    this.bg.lineStyle(3, COLOR.outline, 1);
    this.bg.strokeRoundedRect(-w / 2, -h / 2, w, h, MIN_H / 2);
    this.scene.tweens.killTweensOf(this.root);
    this.hideTimer?.remove(false);
    this.root.setVisible(true).setAlpha(0).setY(centerY + 12);
    this.scene.tweens.add({ targets: this.root, y: centerY, alpha: 1, duration: 150, ease: "Quad.out" });
    this.hideTimer = this.scene.time.delayedCall(durationMs, () => this.fadeOut());
  }

  /** Hides `message` early; does nothing if another message has replaced it. Without an argument: hides any message. */
  hide(message = this.message): void {
    if (!this.root.visible || this.message !== message) return;
    this.hideTimer?.remove(false);
    this.scene.tweens.killTweensOf(this.root);
    this.fadeOut();
  }

  private fadeOut(): void {
    this.scene.tweens.add({ targets: this.root, alpha: 0, duration: 200, onComplete: () => this.root.setVisible(false) });
  }
}
