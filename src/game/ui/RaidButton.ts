/** RAID in the third place of the bottom bar. Invisible and not tappable before the raids' era. */
import * as Phaser from "phaser";
import { navSlot } from "./BottomNav";
import { drawWheel } from "./raidArt";
import { COLOR, CSS, FONT, MEANING, T, addText } from "./theme";

export class RaidButton {
  private readonly root: Phaser.GameObjects.Container;
  private readonly badge: Phaser.GameObjects.Container;

  constructor(private readonly scene: Phaser.Scene, onTap: () => void) {
    const slot = navSlot(scene, 2, onTap);
    this.root = slot.root.setVisible(false);
    const g = scene.add.graphics();
    g.fillStyle(MEANING.safe.edge, 1);
    g.fillRect(-20, 20, 10, 8);
    g.fillRect(10, 20, 10, 8);
    g.fillStyle(MEANING.safe.fill, 1);
    g.fillRoundedRect(-30, -30, 60, 52, 8);
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(-30, -30, 60, 52, 8);
    drawWheel(g, 0, -4, 12);
    this.badge = scene.add.container(28, -30).setVisible(false);
    const bg = scene.add.graphics();
    bg.fillStyle(MEANING.buy.fill, 1);
    bg.fillCircle(0, 0, 16);
    bg.lineStyle(3, COLOR.outline, 1);
    bg.strokeCircle(0, 0, 16);
    this.badge.add([bg, addText(scene, 0, 0, "!", FONT.tiny, CSS.white, true).setOrigin(0.5)]);
    slot.icon.add([g, this.badge]);
    slot.root.add(addText(scene, 0, 40, "RAID", FONT.tiny, CSS.white, true).setOrigin(0.5));
  }

  update(open: boolean, badge: boolean): void {
    this.root.setVisible(open);
    if (badge === this.badge.visible) return;
    this.badge.setVisible(badge);
    if (badge) this.scene.tweens.add({ targets: this.badge, scale: { from: 1.4, to: 1 }, duration: T.pop, ease: "Back.out" });
  }
}
