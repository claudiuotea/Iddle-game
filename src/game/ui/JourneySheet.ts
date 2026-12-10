/**
 * "Your journey" (docs/ui/era-change.md §5.2): the Blueprints and what they do, the six eras, and the next stop, which
 * opens the moving screen. Bottom sheet, y 520–1280.
 */
import * as Phaser from "phaser";
import type { GarageView } from "../../core/view";
import { journeyTexts } from "../eraTexts";
import { formatMoney } from "../format";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { COLOR, CSS, FONT, MEANING, W, addText, drawBlueprint, drawCoin, fitWidth, styleText } from "./theme";

const TOP = 520;
const CARD = { x: 64, y: 632 - TOP, w: 592, h: 144 };
const NODE_XS = [80, 192, 304, 416, 528, 640];
const NODE_Y = 840 - TOP;
const NODE_R = 32;
const NEXT = { x: 64, y: 984 - TOP, w: 592, h: 96 };

export interface JourneySheetCallbacks {
  /** "Next stop" was tapped. */
  onNextStop(): void;
  onClose(): void;
}

export class JourneySheet {
  private readonly sheet: BottomSheet;
  private readonly blueprints: Phaser.GameObjects.Text;
  private readonly bonus: Phaser.GameObjects.Text;
  private readonly each: Phaser.GameObjects.Text;
  private readonly next: Button;
  private readonly nextTitle: Phaser.GameObjects.Text;
  private readonly nextPrice: Phaser.GameObjects.Text;
  private readonly nextCoin: Phaser.GameObjects.Graphics;
  private readonly nodes: Phaser.GameObjects.Container;

  constructor(
    private readonly scene: Phaser.Scene,
    cb: JourneySheetCallbacks,
  ) {
    this.sheet = new BottomSheet(scene, TOP, "Your journey", () => cb.onClose());
    const card = scene.add.graphics();
    card.fillStyle(COLOR.white, 1);
    card.fillRoundedRect(CARD.x, CARD.y, CARD.w, CARD.h, 20);
    card.lineStyle(4, MEANING.era.fill, 1);
    card.strokeRoundedRect(CARD.x, CARD.y, CARD.w, CARD.h, 20);
    drawBlueprint(card, CARD.x + 60, CARD.y + 52, 76);
    this.blueprints = addText(scene, CARD.x + 116, CARD.y + 34, "", FONT.cardTitle, CSS.eraDark).setOrigin(0, 0.5);
    this.bonus = addText(scene, CARD.x + 116, CARD.y + 72, "", FONT.body, CSS.textDark).setOrigin(0, 0.5);
    this.each = addText(scene, CARD.x + CARD.w / 2, CARD.y + 118, "", FONT.small, CSS.textMuted).setOrigin(0.5);
    this.nodes = scene.add.container(0, 0);

    this.next = new Button(scene, NEXT.x, NEXT.y, NEXT.w, NEXT.h, { onPress: () => cb.onNextStop() });
    this.nextTitle = addText(scene, 24, NEXT.h / 2, "", FONT.button, CSS.white, true).setOrigin(0, 0.5);
    this.nextPrice = addText(scene, NEXT.w - 56, NEXT.h / 2, "", FONT.button, CSS.white, true).setOrigin(1, 0.5);
    this.nextCoin = scene.add.graphics();
    const chevron = addText(scene, NEXT.w - 28, NEXT.h / 2, "›", FONT.title, CSS.white, true).setOrigin(0.5);
    this.next.face.add([this.nextTitle, this.nextCoin, this.nextPrice, chevron]);

    this.sheet.content.add([
      card,
      this.blueprints,
      this.bonus,
      this.each,
      this.nodes,
      addText(scene, 64, 952 - TOP, "Next stop", FONT.body, CSS.textMuted).setOrigin(0, 0.5),
      this.next,
      addText(scene, W / 2, 1128 - TOP, "You get new Blueprints every time you move.", FONT.small, CSS.textMuted).setOrigin(0.5),
    ]);
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  show(view: GarageView, goal: JourneyGoal): void {
    if (this.isOpen) return;
    const texts = journeyTexts(view);
    this.sheet.subtitle.setText(texts.subtitle);
    this.blueprints.setText(texts.blueprints);
    this.bonus.setText(texts.bonus);
    this.each.setText(texts.each);
    this.drawNodes(texts.nodes);
    this.sheet.show();
    this.update(goal);
  }

  close(): void {
    this.sheet.close();
  }

  /** The next stop's price, while open. */
  update(goal: JourneyGoal): void {
    const can = goal.canPay;
    this.next.setLook({ colors: can ? MEANING.era : MEANING.disabled, progress: can ? null : goal.progress });
    this.nextTitle.setText(goal.name);
    this.nextPrice.setText(formatMoney(goal.cost, "up"));
    for (const t of [this.nextTitle, this.nextPrice]) styleText(t, can ? CSS.white : CSS.textDark, can ? FONT.button.stroke : 0);
    this.nextCoin.clear();
    const coinX = NEXT.w - 56 - this.nextPrice.width - 24;
    drawCoin(this.nextCoin, coinX, NEXT.h / 2, 32);
    fitWidth(this.nextTitle, coinX - 16 - 24 - 12);
  }

  private drawNodes(nodes: ReturnType<typeof journeyTexts>["nodes"]): void {
    for (const part of this.nodes.list) this.scene.tweens.killTweensOf(part);
    this.nodes.removeAll(true);
    const g = this.scene.add.graphics();
    this.nodes.add(g);
    const era = MEANING.era.fill;
    nodes.forEach((node, i) => {
      const x = NODE_XS[i]!;
      if (i > 0) {
        g.fillStyle(node.state === "later" ? MEANING.disabled.fill : era, 1);
        g.fillRect(NODE_XS[i - 1]! + NODE_R, NODE_Y - 4, x - NODE_XS[i - 1]! - NODE_R * 2, 8);
      }
      const now = node.state === "now";
      g.fillStyle(node.state === "done" ? era : now ? COLOR.white : MEANING.disabled.fill, 1);
      g.fillCircle(x, NODE_Y, NODE_R);
      g.lineStyle(now ? 7 : 3, now ? era : COLOR.outline, 1);
      g.strokeCircle(x, NODE_Y, NODE_R);
      const done = node.state === "done";
      const mark = addText(this.scene, x, NODE_Y, node.mark, FONT.button, done ? CSS.white : now ? CSS.eraDark : CSS.textDark, done).setOrigin(0.5);
      const name = addText(this.scene, x, NODE_Y + NODE_R + 24, node.name, FONT.tiny, now ? CSS.eraDark : CSS.textMuted).setOrigin(0.5);
      fitWidth(name, 108);
      this.nodes.add([mark, name]);
      // The road fills up to the current era.
      if (node.state !== "later") this.scene.tweens.add({ targets: mark, scale: { from: 0, to: 1 }, delay: 200 + i * 80, duration: 250, ease: "Back.out" });
    });
  }
}

export interface JourneyGoal {
  name: string;
  cost: number;
  canPay: boolean;
  /** 0..1: the share of the price the player has. */
  progress: number;
}
