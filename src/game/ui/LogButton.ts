/**
 * LOG in the bottom bar (docs/ui/defending.md §6.1): the raids on the player. Invisible before the era of defending. The badge counts the
 * revenges that can still be taken.
 */
import * as Phaser from "phaser";
import { navSlot } from "./BottomNav";
import { drawShield } from "./ShieldChip";
import { COLOR, CSS, FONT, MEANING, T, addText } from "./theme";

export class LogButton {
  readonly root: Phaser.GameObjects.Container;
  private readonly badge: Phaser.GameObjects.Container;
  private readonly badgeText: Phaser.GameObjects.Text;
  private count = -1;

  constructor(private readonly scene: Phaser.Scene, onTap: () => void) {
    const slot = navSlot(scene, 4, onTap);
    this.root = slot.root.setVisible(false);
    // Placeholder icon until M10: a clipboard with three lines and a small shield.
    const g = scene.add.graphics();
    g.fillStyle(COLOR.card, 1);
    g.fillRoundedRect(-24, -28, 48, 56, 6);
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(-24, -28, 48, 56, 6);
    g.fillStyle(MEANING.disabled.edge, 1);
    g.fillRoundedRect(-12, -34, 24, 12, 4);
    g.strokeRoundedRect(-12, -34, 24, 12, 4);
    for (const y of [-10, 2, 14]) g.lineBetween(-14, y, 6, y);
    drawShield(g, 16, 18, 20, 24, true);
    this.badge = scene.add.container(30, -36).setVisible(false);
    const bg = scene.add.graphics();
    bg.fillStyle(MEANING.goal.fill, 1);
    bg.fillCircle(0, 0, 18);
    bg.lineStyle(3, COLOR.outline, 1);
    bg.strokeCircle(0, 0, 18);
    this.badgeText = addText(scene, 0, 0, "", FONT.tiny, CSS.white, true).setOrigin(0.5);
    this.badge.add([bg, this.badgeText]);
    slot.icon.add([g, this.badge]);
    slot.root.add(addText(scene, 0, 40, "LOG", FONT.tiny, CSS.white, true).setOrigin(0.5));
  }

  /** `revenges`: null before the era of defending (hidden). */
  update(revenges: number | null): void {
    this.root.setVisible(revenges !== null);
    if (revenges === null || revenges === this.count) return;
    if (revenges > this.count && this.count >= 0) this.scene.tweens.add({ targets: this.badge, scale: { from: 1.4, to: 1 }, duration: T.pop, ease: "Back.out" });
    this.count = revenges;
    this.badge.setVisible(revenges > 0);
    this.badgeText.setText(String(revenges));
  }
}
