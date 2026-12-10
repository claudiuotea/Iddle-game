/**
 * Bottom nav (docs/ui/garage-screen.md §7). M1 draws only the Shop slot (slot 1) and the
 * level-up buy amount toggle (×1 / ×10 / Max), placed in slot 5 for M1 (see report: placement
 * to be confirmed by the ui-designer). Other slots are added by later milestones.
 */
import * as Phaser from "phaser";
import type { BuyAmount } from "../../core/view";
import { COLOR, CSS, DEPTH, FONT, H, HIT_PAD, MEANING, T, W, addText } from "./theme";

const TOP = 1152;
const SLOT_W = 128;
const SLOT_H = 112;
const SLOT_X = [88, 224, 360, 496, 632];

function slot(scene: Phaser.Scene, index: number, onTap: () => void): { root: Phaser.GameObjects.Container; icon: Phaser.GameObjects.Container } {
  const root = scene.add.container(SLOT_X[index]!, TOP + 8 + SLOT_H / 2).setDepth(DEPTH.hud);
  const icon = scene.add.container(0, -14);
  root.add(icon);
  const zone = scene.add.zone(0, 0, SLOT_W, SLOT_H + HIT_PAD).setInteractive();
  root.add(zone);
  zone.on("pointerdown", () => scene.tweens.add({ targets: icon, y: -10, duration: T.press }));
  zone.on("pointerup", () => {
    scene.tweens.add({ targets: icon, y: -14, duration: T.press });
    onTap();
  });
  zone.on("pointerout", () => scene.tweens.add({ targets: icon, y: -14, duration: T.press }));
  return { root, icon };
}

export class BottomNav {
  private readonly badge: Phaser.GameObjects.Container;
  private readonly badgeText: Phaser.GameObjects.Text;
  private readonly amountText: Phaser.GameObjects.Text;
  private badgeCount = -1;

  constructor(private readonly scene: Phaser.Scene, onShop: () => void, onToggleAmount: () => void) {
    const bar = scene.add.graphics().setDepth(DEPTH.hud);
    bar.fillStyle(COLOR.bgSlate, 1);
    bar.fillRect(0, TOP, W, H - TOP);
    bar.fillStyle(COLOR.outline, 1);
    bar.fillRect(0, TOP, W, 4);

    // Slot 1: Shop.
    const shop = slot(scene, 0, onShop);
    const g = scene.add.graphics();
    // Placeholder icon: a shop awning over a counter.
    g.fillStyle(COLOR.card, 1);
    g.fillRoundedRect(-24, -4, 48, 30, 6);
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(-24, -4, 48, 30, 6);
    for (let i = 0; i < 4; i++) {
      g.fillStyle(i % 2 === 0 ? MEANING.goal.fill : COLOR.white, 1);
      g.fillRect(-28 + i * 14, -26, 14, 20);
    }
    g.strokeRect(-28, -26, 56, 20);
    shop.icon.add(g);
    shop.root.add(addText(scene, 0, 40, "SHOP", FONT.tiny, CSS.white, true).setOrigin(0.5));

    this.badge = scene.add.container(30, -40);
    const bg = scene.add.graphics();
    bg.fillStyle(MEANING.buy.fill, 1);
    bg.fillCircle(0, 0, 18);
    bg.lineStyle(3, COLOR.outline, 1);
    bg.strokeCircle(0, 0, 18);
    this.badgeText = addText(scene, 0, 0, "", FONT.tiny, CSS.white, true).setOrigin(0.5);
    this.badge.add([bg, this.badgeText]);
    shop.icon.add(this.badge);

    // Slot 5 (M1 only): buy amount toggle.
    const amount = slot(scene, 4, onToggleAmount);
    const chip = scene.add.graphics();
    chip.fillStyle(COLOR.card, 1);
    chip.fillRoundedRect(-44, -24, 88, 48, 24);
    chip.lineStyle(3, COLOR.outline, 1);
    chip.strokeRoundedRect(-44, -24, 88, 48, 24);
    this.amountText = addText(scene, 0, 0, "×1", FONT.button, CSS.textDark).setOrigin(0.5);
    amount.icon.add([chip, this.amountText]);
    amount.root.add(addText(scene, 0, 40, "BUY", FONT.tiny, CSS.white, true).setOrigin(0.5));
  }

  update(affordableShopItems: number, buyAmount: BuyAmount): void {
    if (affordableShopItems !== this.badgeCount) {
      if (affordableShopItems > this.badgeCount && this.badgeCount >= 0) {
        this.scene.tweens.add({ targets: this.badge, scale: { from: 1.4, to: 1 }, duration: T.pop, ease: "Back.out" });
      }
      this.badgeCount = affordableShopItems;
      this.badge.setVisible(affordableShopItems > 0);
      this.badgeText.setText(String(affordableShopItems));
    }
    this.amountText.setText(buyAmount === "max" ? "MAX" : `×${buyAmount}`);
  }
}
