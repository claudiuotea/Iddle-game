/**
 * Era name in the HUD (docs/ui/era-change.md §5.1). Once there is something to see it is a small button with the number
 * of Blueprints that opens "Your journey". The hit area (y 8–72, at least 240 wide) is larger than the button.
 */
import * as Phaser from "phaser";
import type { EraButtonTexts } from "../screenTexts";
import { COLOR, CSS, DEPTH, FONT, MEANING, T, addText, drawBlueprint, getLook } from "./theme";
import { cssColor } from "./eraLook";

const CENTER = { x: 360, y: 44 };
const H = 40;
const MAX_W = 304;
const HIT = { minW: 240, h: 64 };
const PAD = 20;
const GAP = 12;
const ICON = 26;

export class EraButton {
  private readonly root: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly zone: Phaser.GameObjects.Zone;
  private parts: Phaser.GameObjects.GameObject[] = [];
  private key = "";

  constructor(private readonly scene: Phaser.Scene, onTap: () => void) {
    this.root = scene.add.container(CENTER.x, CENTER.y).setDepth(DEPTH.hud);
    this.bg = scene.add.graphics();
    this.zone = scene.add.zone(0, 8 + HIT.h / 2 - CENTER.y, HIT.minW, HIT.h).setInteractive();
    let pressed = false;
    const press = (down: boolean) => {
      pressed = down;
      this.root.setScale(down ? 0.95 : 1);
    };
    this.zone.on("pointerdown", () => press(true));
    this.zone.on("pointerout", () => press(false));
    this.zone.on("pointerup", () => {
      if (!pressed) return;
      press(false);
      onTap();
    });
    this.root.add([this.bg, this.zone]);
  }

  update(texts: EraButtonTexts): void {
    const key = `${texts.name}|${texts.count}|${texts.active}`;
    if (key === this.key) return;
    const becameButton = this.key !== "" && texts.active;
    this.key = key;
    for (const part of this.parts) part.destroy();
    const s = this.scene;
    const light = cssColor(getLook().light);
    const name = addText(s, 0, 0, texts.name, FONT.tiny, light).setOrigin(0, 0.5).setLetterSpacing(texts.active ? 3 : 6);
    this.parts = [name];
    this.bg.clear();
    this.zone.input!.enabled = texts.active;
    if (!texts.active) {
      name.setX(-name.width / 2);
      this.root.add(this.parts);
      return;
    }
    let x = PAD;
    name.setX(x);
    x += name.width + GAP;
    if (texts.count !== null) {
      const icon = s.add.graphics();
      drawBlueprint(icon, x + ICON / 2, 0, ICON, false);
      const count = addText(s, x + ICON + 6, 0, texts.count, FONT.small, CSS.white).setOrigin(0, 0.5);
      this.parts.push(icon, count);
      x += ICON + 6 + count.width + GAP;
    }
    const chevron = addText(s, x, -2, "›", FONT.button, light).setOrigin(0, 0.5);
    this.parts.push(chevron);
    x += chevron.width + PAD - 4;
    // Everything was placed from 0; center it, and shrink it if it ever gets too wide.
    const scale = Math.min(1, MAX_W / x);
    for (const part of this.parts as Phaser.GameObjects.Text[]) part.setX((part.x - x / 2) * scale).setScale(scale);
    const w = x * scale;
    this.bg.fillStyle(getLook().panel, 1);
    this.bg.fillRoundedRect(-w / 2, -H / 2, w, H, H / 2);
    this.bg.lineStyle(3, MEANING.era.fill, 1);
    this.bg.strokeRoundedRect(-w / 2, -H / 2, w, H, H / 2);
    this.zone.setSize(Math.max(HIT.minW, w), HIT.h);
    this.root.add(this.parts);
    if (becameButton) this.pop();
  }

  /** The Blueprints arrived, or the name just became a button. */
  pop(): void {
    this.scene.tweens.add({ targets: this.root, scale: { from: 1.25, to: 1 }, duration: T.pop, ease: "Back.out" });
    const ring = this.scene.add.circle(CENTER.x, CENTER.y, 30).setStrokeStyle(5, COLOR.white, 0.8).setDepth(DEPTH.hud);
    this.scene.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 400, ease: "Quad.out", onComplete: () => ring.destroy() });
  }

  center(): { x: number; y: number } {
    return { ...CENTER };
  }
}
