/**
 * RAID in the third place of the bottom bar (docs/ui/raid-stake-and-rest.md §7). Invisible and not tappable before the raids' era.
 * While resting or low on energy it is faded and its label is the time to wait; the badge says why.
 */
import * as Phaser from "phaser";
import type { RaidButtonTexts } from "../raidTexts";
import { navSlot } from "./BottomNav";
import { drawBattery, drawWheel } from "./raidArt";
import { COLOR, CSS, FONT, MEANING, T, addText } from "./theme";

const FADED_ALPHA = 0.45;
const FADE_MS = 200;

export class RaidButton {
  private readonly root: Phaser.GameObjects.Container;
  private readonly safe: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly badges: Record<NonNullable<RaidButtonTexts["badge"]>, Phaser.GameObjects.Container>;
  private key = "";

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
    this.safe = g;
    this.badges = {
      go: this.badge(MEANING.buy.fill, (c) => c.add(addText(scene, 0, 0, "!", FONT.tiny, CSS.white, true).setOrigin(0.5))),
      rest: this.badge(MEANING.energy.fill, (c) => c.add(addText(scene, 0, 0, "Zz", FONT.tiny, CSS.textDark).setOrigin(0.5))),
      low: this.badge(MEANING.disabled.fill, (c) => {
        const b = scene.add.graphics();
        drawBattery(b, 0, 0, 0.5);
        c.add(b);
      }),
    };
    slot.icon.add([g, ...Object.values(this.badges)]);
    this.label = addText(scene, 0, 40, "RAID", FONT.tiny, CSS.white, true).setOrigin(0.5);
    slot.root.add(this.label);
  }

  private badge(fill: number, content: (c: Phaser.GameObjects.Container) => void): Phaser.GameObjects.Container {
    const c = this.scene.add.container(28, -30).setVisible(false);
    const bg = this.scene.add.graphics();
    bg.fillStyle(fill, 1);
    bg.fillCircle(0, 0, 16);
    bg.lineStyle(3, COLOR.outline, 1);
    bg.strokeCircle(0, 0, 16);
    c.add(bg);
    content(c);
    return c;
  }

  update(texts: RaidButtonTexts | null): void {
    this.root.setVisible(texts !== null);
    if (texts === null) return;
    const key = `${texts.kind}|${texts.label}|${texts.badge}|${texts.faded}`;
    if (key === this.key) return;
    const before = this.key.split("|");
    this.key = key;
    this.label.setText(texts.label);
    const wasFaded = before[3] === "true";
    if (texts.faded !== wasFaded) this.scene.tweens.add({ targets: this.safe, alpha: texts.faded ? FADED_ALPHA : 1, duration: FADE_MS });
    for (const [name, badge] of Object.entries(this.badges)) {
      const show = name === texts.badge;
      if (show === badge.visible) continue;
      badge.setVisible(show);
      if (show) this.scene.tweens.add({ targets: badge, scale: { from: 1.4, to: 1 }, duration: T.pop, ease: "Back.out" });
    }
  }
}
