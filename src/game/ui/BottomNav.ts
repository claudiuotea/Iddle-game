/**
 * Bottom nav (docs/ui/garage-screen.md §7). Draws the bar and the Shop (always the first place). The others follow in the order the user
 * chose (2026-12-15), only those already open, with no gaps: RAID (RaidButton.ts), Turbo (TurboButton.ts), CAPSULE (CapsuleButton.ts) and
 * DAILY (DailyButton.ts); `arrangeNav` places them. The raid log has no place (user decision 2026-12-15: revenges are reached from the
 * raid sheet and "Welcome back"). The buy-amount toggle sits beside the goal strip (BuyToggle.ts).
 */
import * as Phaser from "phaser";
import { navPlaces } from "../screenTexts";
import { COLOR, CSS, DEPTH, FONT, H, HIT_PAD, MEANING, T, W, addText, getLook } from "./theme";

const TOP = 1152;
const SLOT_W = 128;
const SLOT_H = 112;
const SLOT_X = [88, 224, 360, 496, 632];

/** Moves the shown buttons (in priority order) to their places. */
export function arrangeNav(roots: readonly Phaser.GameObjects.Container[]): void {
  navPlaces(roots.map((r) => r.visible)).forEach((place, i) => {
    if (place !== null) roots[i]!.x = SLOT_X[place]!;
  });
}

/** One place of the bar: an icon that dips when pressed, and a large touch area. */
export function navSlot(scene: Phaser.Scene, index: number, onTap: () => void): { root: Phaser.GameObjects.Container; icon: Phaser.GameObjects.Container } {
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
  private badgeCount = -1;

  constructor(private readonly scene: Phaser.Scene, onShop: () => void) {
    const bar = scene.add.graphics().setDepth(DEPTH.hud);
    bar.fillStyle(getLook().panel, 1);
    bar.fillRect(0, TOP, W, H - TOP);
    bar.fillStyle(COLOR.outline, 1);
    bar.fillRect(0, TOP, W, 4);

    // Slot 1: Shop.
    const shop = navSlot(scene, 0, onShop);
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
  }

  update(affordableShopItems: number): void {
    if (affordableShopItems !== this.badgeCount) {
      if (affordableShopItems > this.badgeCount && this.badgeCount >= 0) {
        this.scene.tweens.add({ targets: this.badge, scale: { from: 1.4, to: 1 }, duration: T.pop, ease: "Back.out" });
      }
      this.badgeCount = affordableShopItems;
      this.badge.setVisible(affordableShopItems > 0);
      this.badgeText.setText(String(affordableShopItems));
    }
  }
}
