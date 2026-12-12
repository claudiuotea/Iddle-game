/** The raided character with a speech bubble, the alarm lamp and the pile of loot (docs/milestones/M5b.md §1). */
import * as Phaser from "phaser";
import { speech, type RaidMoment } from "../raidCast";
import { drawFace } from "./raidFace";
import { COLOR, CSS, FONT, MEANING, T, addText, drawCoin } from "./theme";

const BOX = { x: 24, y: 104, w: 672, h: 124 };
const FACE = { x: 72, y: 62 };
const BUBBLE = { x: 148, y: 18, w: 396, h: 88 };
const LAMP = { x: 608, y: 78 };
/** The panel lights up red twice. At most 3 flashes a second, and never the whole screen (photosensitive players). */
const FLASH = { ms: 220, times: 2, alpha: 0.55 };
const BLINK_MS = 900;
const PILE_COINS = 12;

export class RaidStage {
  readonly root: Phaser.GameObjects.Container;
  readonly pile: Phaser.GameObjects.Container;
  private readonly face: Phaser.GameObjects.Graphics;
  private readonly words: Phaser.GameObjects.Text;
  private readonly lamp: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly flash: Phaser.GameObjects.Graphics;
  private readonly coins: Phaser.GameObjects.Graphics[];
  private key = "";
  private risk = 0;

  /** (pileX, pileY): the middle of the pile's bottom. */
  constructor(private readonly scene: Phaser.Scene, pileX: number, private readonly pileY: number) {
    const panel = scene.add.graphics();
    panel.fillStyle(COLOR.white, 1);
    panel.fillRoundedRect(0, 0, BOX.w, BOX.h, 20);
    this.flash = scene.add.graphics().setAlpha(0);
    this.flash.fillStyle(MEANING.danger.fill, 1);
    this.flash.fillRoundedRect(0, 0, BOX.w, BOX.h, 20);
    const front = scene.add.graphics();
    front.lineStyle(3, COLOR.outline, 1);
    front.strokeRoundedRect(0, 0, BOX.w, BOX.h, 20);
    front.fillStyle(COLOR.card, 1);
    front.fillTriangle(BUBBLE.x - 18, 62, BUBBLE.x + 2, 50, BUBBLE.x + 2, 74);
    front.fillRoundedRect(BUBBLE.x, BUBBLE.y, BUBBLE.w, BUBBLE.h, 18);
    this.face = scene.add.graphics({ x: FACE.x, y: FACE.y });
    this.words = addText(scene, BUBBLE.x + BUBBLE.w / 2, BUBBLE.y + BUBBLE.h / 2, "", FONT.body, CSS.textDark)
      .setOrigin(0.5)
      .setAlign("center")
      .setWordWrapWidth(BUBBLE.w - 24);
    this.glow = scene.add.graphics({ x: LAMP.x, y: LAMP.y });
    this.glow.fillStyle(MEANING.danger.fill, 0.3);
    this.glow.fillCircle(0, -14, 40);
    this.lamp = scene.add.graphics({ x: LAMP.x, y: LAMP.y });
    this.root = scene.add.container(BOX.x, BOX.y, [panel, this.flash, front, this.face, this.words, this.glow, this.lamp]);

    this.pile = scene.add.container(pileX, pileY);
    // Rows of 5, 4 and 3 coins.
    this.coins = Array.from({ length: PILE_COINS }, (_, i) => {
      const row = i < 5 ? 0 : i < 9 ? 1 : 2;
      const place = i - [0, 5, 9][row]!;
      const coin = scene.add.graphics({ x: (place - (4 - row) / 2) * 20, y: -row * 14 }).setVisible(false);
      drawCoin(coin, 0, 0, 24);
      return coin;
    });
    this.pile.add(this.coins);
  }

  setVisible(visible: boolean): void {
    this.root.setVisible(visible);
    this.pile.setVisible(visible);
  }

  /** `risk`: the chance that the next safe is an alarm; null when the raid is over. `coins`: size of the pile, 0..1. */
  update(targetId: string, moment: RaidMoment, risk: number | null, coins: number): void {
    const key = `${targetId}|${moment}|${risk ?? "over"}|${coins.toFixed(2)}`;
    if (key === this.key) return;
    const words = speech(targetId, moment);
    if (words !== this.words.text) {
      this.words.setText(words);
      this.scene.tweens.add({ targets: this.words, scale: { from: 0.8, to: 1 }, duration: T.pop, ease: "Back.out" });
    }
    this.key = key;
    this.risk = risk ?? 0;
    drawFace(this.face, targetId, moment);
    this.drawLamp();
    const shown = coins <= 0 ? 0 : Math.max(1, Math.round(coins * PILE_COINS));
    this.coins.forEach((c, i) => c.setVisible(i < shown));
    this.scene.tweens.killTweensOf(this.pile);
    this.pile.setAlpha(1).setY(this.pileY);
  }

  private drawLamp(): void {
    const g = this.lamp;
    const on = this.risk > 0;
    g.clear();
    g.lineStyle(4, COLOR.outline, 1);
    g.fillStyle(on ? MEANING.danger.fill : MEANING.disabled.fill, 1);
    g.fillRoundedRect(-18, -38, 36, 42, { tl: 18, tr: 18, bl: 0, br: 0 });
    g.strokeRoundedRect(-18, -38, 36, 42, { tl: 18, tr: 18, bl: 0, br: 0 });
    g.fillStyle(COLOR.track, 1);
    g.fillRoundedRect(-28, 2, 56, 14, 4);
    g.strokeRoundedRect(-28, 2, 56, 14, 4);
  }

  /** The lamp glows more, the higher the real chance of an alarm. */
  tick(timeMs: number): void {
    const wave = 0.5 + 0.5 * Math.sin((timeMs / BLINK_MS) * Math.PI * 2);
    this.glow.setAlpha(this.risk === 0 ? 0 : 1).setScale(1 + Math.min(1, this.risk * 2) * wave);
  }

  /** Red light and the loot falls down. */
  alarm(): void {
    this.scene.tweens.add({ targets: this.flash, alpha: { from: 0, to: FLASH.alpha }, duration: FLASH.ms, yoyo: true, repeat: FLASH.times - 1 });
    this.scene.tweens.add({ targets: this.pile, y: this.pileY + 60, alpha: 0, duration: 400, ease: "Quad.in" });
  }
}
