/**
 * The choice of Turbo cards (docs/ui/era-change.md §11.3): a low sheet with the cards on offer, face up. The vehicles above stay
 * visible. One tap picks; closing costs nothing, the full meter waits.
 */
import * as Phaser from "phaser";
import type { TurboCard } from "../../core/turbo";
import type { TurboCardTexts } from "../turboTexts";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { COLOR, CSS, FONT, MEANING, W, addText, drawCoin, fitWidth, styleText } from "./theme";
import { drawBattery } from "./raidArt";
import { drawBolt } from "./TurboButton";

const TOP = 720;
const CARD = { w: 208, h: 296, y: 112, xs: [24, 256, 488] };
/** A fast tapper must not pick by accident: the cards ignore taps this long after they are dealt. */
export const DEAL_MS = 500;
const PICKED_MS = 350;

interface Card {
  id: TurboCard;
  button: Button;
  title: Phaser.GameObjects.Text;
  value: Phaser.GameObjects.Text;
  note: Phaser.GameObjects.Text;
}

const ICONS: Record<TurboCard, (g: Phaser.GameObjects.Graphics) => void> = {
  boost: (g) => drawBolt(g, 62, MEANING.coin.fill),
  energy: (g) => drawBattery(g, 0, 0, 1.6),
  bag: (g) => {
    g.fillStyle(MEANING.coin.edge, 1);
    g.lineStyle(4, COLOR.outline, 1);
    g.fillEllipse(0, 8, 62, 52);
    g.strokeEllipse(0, 8, 62, 52);
    g.fillTriangle(-18, -34, 18, -34, 0, -10);
    g.strokeTriangle(-18, -34, 18, -34, 0, -10);
    drawCoin(g, 0, 9, 32);
  },
  sale: (g) => {
    // A price tag.
    const points = [-34, 0, -14, -24, 34, -24, 34, 24, -14, 24];
    const shape: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < points.length; i += 2) shape.push(new Phaser.Math.Vector2(points[i]!, points[i + 1]!));
    g.fillStyle(MEANING.buy.fill, 1);
    g.fillPoints(shape, true);
    g.lineStyle(4, COLOR.outline, 1);
    g.strokePoints(shape, true, true);
    g.fillStyle(COLOR.white, 1);
    g.fillCircle(-14, 0, 6);
    g.strokeCircle(-14, 0, 6);
    g.lineStyle(5, COLOR.white, 1);
    g.lineBetween(4, 12, 22, -12);
    g.fillStyle(COLOR.white, 1);
    g.fillCircle(4, -9, 5);
    g.fillCircle(22, 9, 5);
  },
};

export class TurboSheet {
  private readonly sheet: BottomSheet;
  private readonly cards: Card[];
  private openedAt = 0;
  private picked = false;

  constructor(
    private readonly scene: Phaser.Scene,
    cards: TurboCard[],
    private readonly cb: {
      /** Returns whether the card was taken. (x, y): the middle of the card. */
      onPick(card: TurboCard, x: number, y: number): boolean;
      onClose(): void;
    },
  ) {
    this.sheet = new BottomSheet(scene, TOP, "Pick a card", () => this.cb.onClose());
    this.cards = cards.map((id) => this.buildCard(id));
    const hint = addText(scene, W / 2, 1180 - TOP, "No hurry: a full Turbo waits for you.", FONT.small, CSS.textMuted).setOrigin(0.5);
    this.sheet.content.add([...this.cards.map((c) => c.button), hint]);
  }

  private buildCard(id: TurboCard): Card {
    const s = this.scene;
    const button = new Button(s, CARD.xs[0]!, CARD.y, CARD.w, CARD.h, { onPress: () => this.onPress(id) });
    const mid = CARD.w / 2;
    const icon = s.add.graphics({ x: mid, y: 64 });
    ICONS[id](icon);
    const title = addText(s, mid, 136, "", FONT.button, CSS.white, true).setOrigin(0.5);
    const value = addText(s, mid, 182, "", FONT.button, CSS.coin, true).setOrigin(0.5);
    const note = addText(s, mid, 244, "", FONT.tiny, CSS.white, true).setOrigin(0.5).setAlign("center");
    button.face.add([icon, title, value, note]);
    return { id, button, title, value, note };
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  show(texts: TurboCardTexts[]): void {
    if (this.isOpen) return;
    this.openedAt = this.scene.time.now;
    this.picked = false;
    this.sheet.show();
    this.update(texts);
    for (const { button } of this.cards) button.setVisible(false);
    texts.forEach(({ card }, i) => {
      const { button } = this.cards.find((c) => c.id === card)!;
      this.scene.tweens.killTweensOf(button);
      button.setVisible(true).setAlpha(1).setX(CARD.xs[i]!);
      this.scene.tweens.add({ targets: button, y: { from: CARD.y + 120, to: CARD.y }, delay: i * 70, duration: 300, ease: "Back.out" });
    });
  }

  close(): void {
    this.sheet.close();
  }

  update(texts: TurboCardTexts[]): void {
    // After a pick the cards keep what they showed.
    if (!this.isOpen || this.picked) return;
    for (const t of texts) {
      const card = this.cards.find((c) => c.id === t.card)!;
      card.button.setLook({ colors: t.available ? MEANING.turbo : MEANING.disabled, progress: null });
      const color = t.available ? CSS.white : CSS.textDark;
      card.title.setText(t.title);
      card.value.setText(t.value);
      card.note.setText(t.note);
      styleText(card.title, color, t.available ? FONT.button.stroke : 0);
      styleText(card.value, t.available ? CSS.coin : color, t.available ? FONT.button.stroke : 0);
      styleText(card.note, color, t.available ? FONT.tiny.stroke : 0);
      for (const text of [card.title, card.value, card.note]) fitWidth(text, CARD.w - 16);
    }
  }

  private onPress(id: TurboCard): void {
    if (!this.isOpen || this.picked || this.scene.time.now - this.openedAt < DEAL_MS) return;
    const { button } = this.cards.find((c) => c.id === id)!;
    if (!this.cb.onPick(id, button.x + CARD.w / 2, TOP + CARD.y + CARD.h / 2)) {
      button.nope();
      return;
    }
    this.picked = true;
    button.pulse();
    const others = this.cards.filter((c) => c.id !== id).map((c) => c.button);
    this.scene.tweens.add({ targets: others, y: CARD.y + 160, alpha: 0, duration: 220, ease: "Quad.in" });
    this.scene.time.delayedCall(PICKED_MS, () => this.close());
  }
}
