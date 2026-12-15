/**
 * DAILY in the bottom bar (docs/ui/daily.md §2.2; BottomNav.ts places it last, after the open ones). Open once the first day has started.
 * The `!` badge: today's gift isn't claimed. The unlit flame tag: a broken streak can be won back today.
 */
import * as Phaser from "phaser";
import { navSlot } from "./BottomNav";
import { drawCalendar, drawFlame } from "./dailyArt";
import { COLOR, CSS, FONT, MEANING, T, addText } from "./theme";

export class DailyButton {
  readonly root: Phaser.GameObjects.Container;
  private readonly icon: Phaser.GameObjects.Container;
  private readonly badge: Phaser.GameObjects.Container;
  private readonly flame: Phaser.GameObjects.Container;

  constructor(private readonly scene: Phaser.Scene, onTap: () => void) {
    const slot = navSlot(scene, 4, onTap);
    this.root = slot.root.setVisible(false);
    this.icon = slot.icon;
    const g = scene.add.graphics();
    drawCalendar(g);
    this.badge = scene.add.container(28, -30).setVisible(false);
    const bg = scene.add.graphics();
    bg.fillStyle(MEANING.buy.fill, 1);
    bg.fillCircle(0, 0, 18);
    bg.lineStyle(3, COLOR.outline, 1);
    bg.strokeCircle(0, 0, 18);
    this.badge.add([bg, addText(scene, 0, 0, "!", FONT.tiny, CSS.white, true).setOrigin(0.5)]);
    this.flame = scene.add.container(-30, -30).setVisible(false);
    const f = scene.add.graphics();
    f.fillStyle(COLOR.card, 1);
    f.fillCircle(0, 0, 14);
    f.lineStyle(3, MEANING.goal.fill, 1);
    f.strokeCircle(0, 0, 14);
    drawFlame(f, 0, 0, 20, false);
    this.flame.add(f);
    slot.icon.add([g, this.badge, this.flame]);
    slot.root.add(addText(scene, 0, 40, "DAILY", FONT.tiny, CSS.white, true).setOrigin(0.5));
  }

  /** null: before the first day (hidden). */
  update(state: { badge: boolean; winBack: boolean } | null): void {
    this.root.setVisible(state !== null);
    if (state === null) return;
    if (state.badge !== this.badge.visible) {
      this.badge.setVisible(state.badge);
      if (state.badge) this.scene.tweens.add({ targets: this.badge, scale: { from: 1.4, to: 1 }, duration: T.pop, ease: "Back.out" });
    }
    this.flame.setVisible(state.winBack);
  }

  /** One bounce when something happens (a new day, a mission done). */
  bounce(): void {
    this.scene.tweens.add({ targets: this.icon, scale: { from: 1.25, to: 1 }, duration: T.pop, ease: "Back.out" });
  }

  /** Where stamp cards come out of. */
  center(): { x: number; y: number } {
    return { x: this.root.x, y: this.root.y - 14 };
  }
}
