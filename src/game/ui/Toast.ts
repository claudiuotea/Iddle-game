/**
 * Toast (docs/ui/style-guide.md §6.4): one short message above the bottom nav; a new one replaces the old.
 */
import * as Phaser from "phaser";
import { COLOR, CSS, DEPTH, FONT, addText } from "./theme";

const CENTER_Y = 1100;
const SHOW_MS = 1800;

export class Toast {
  private readonly root: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private hideTimer: Phaser.Time.TimerEvent | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    this.root = scene.add.container(360, CENTER_Y).setDepth(DEPTH.toast).setVisible(false);
    this.bg = scene.add.graphics();
    this.text = addText(scene, 0, 0, "", FONT.body, CSS.white).setOrigin(0.5);
    this.root.add([this.bg, this.text]);
  }

  show(message: string): void {
    this.text.setText(message);
    const w = Math.min(680, this.text.width + 56);
    const h = 56;
    this.bg.clear();
    this.bg.fillStyle(COLOR.bgSlate, 0.96);
    this.bg.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    this.bg.lineStyle(3, COLOR.outline, 1);
    this.bg.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    this.scene.tweens.killTweensOf(this.root);
    this.hideTimer?.remove(false);
    this.root.setVisible(true).setAlpha(0).setY(CENTER_Y + 12);
    this.scene.tweens.add({ targets: this.root, y: CENTER_Y, alpha: 1, duration: 150, ease: "Quad.out" });
    this.hideTimer = this.scene.time.delayedCall(SHOW_MS, () => {
      this.scene.tweens.add({ targets: this.root, alpha: 0, duration: 200, onComplete: () => this.root.setVisible(false) });
    });
  }
}
