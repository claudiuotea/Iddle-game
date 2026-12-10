/**
 * Deposit sheet (docs/ui/deposit-and-return.md §5): the only place to buy a bigger deposit cap.
 * Half-height bottom sheet (y 600–1280); the HUD stays visible above it.
 */
import * as Phaser from "phaser";
import type { DepositView } from "../../core/view";
import { formatMoney } from "../format";
import { Button } from "./Button";
import { COLOR, CSS, DEPTH, FONT, H, MEANING, T, W, addText, drawCoin, styleText } from "./theme";

const SHEET_TOP = 600;
const NODE_XS = [80, 192, 304, 416, 528, 640];
const NODE_Y = 744 - SHEET_TOP;
const NODE_R = 32;
const HOLDS_Y = 840 - SHEET_TOP;
const INCOME_Y = 896 - SHEET_TOP;
const BTN = { x: 64, y: 1024 - SHEET_TOP, w: 592, h: 96 };
const HINT_Y = 1160 - SHEET_TOP;
const VALUE_X = 300;

export interface DepositSheetCallbacks {
  onUpgrade(): void;
  onClose(): void;
}

export class DepositSheet {
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly closeZone: Phaser.GameObjects.Zone;
  private readonly sheet: Phaser.GameObjects.Container;
  private readonly ladder: Phaser.GameObjects.Graphics;
  private readonly ladderLabels: Phaser.GameObjects.Container;
  private readonly holds: Phaser.GameObjects.Text;
  private readonly incomeLabel: Phaser.GameObjects.Text;
  private readonly income: Phaser.GameObjects.Text;
  private readonly button: Button;
  private readonly btnTitle: Phaser.GameObjects.Text;
  private readonly btnPrice: Phaser.GameObjects.Text;
  private readonly btnCoin: Phaser.GameObjects.Graphics;
  private readonly maxChip: Phaser.GameObjects.Container;
  private readonly maxText: Phaser.GameObjects.Text;
  private open = false;
  private ladderKey = "";
  private wasAffordable = false;

  constructor(private readonly scene: Phaser.Scene, private readonly cb: DepositSheetCallbacks) {
    this.dim = scene.add.rectangle(0, 168, W, H - 168, COLOR.shadow, 0.5).setOrigin(0).setDepth(DEPTH.sheet - 1).setVisible(false);
    this.closeZone = scene.add.zone(0, 0, W, SHEET_TOP).setOrigin(0).setDepth(DEPTH.sheet).setInteractive();
    this.closeZone.on("pointerup", () => this.close());
    this.closeZone.input!.enabled = false;

    this.sheet = scene.add.container(0, H).setDepth(DEPTH.sheet).setVisible(false);
    const body = scene.add.graphics();
    body.fillStyle(COLOR.card, 1);
    body.fillRoundedRect(0, 0, W, H - SHEET_TOP + 40, { tl: 32, tr: 32, bl: 0, br: 0 });
    body.lineStyle(4, COLOR.outline, 1);
    body.strokeRoundedRect(0, 0, W, H - SHEET_TOP + 40, { tl: 32, tr: 32, bl: 0, br: 0 });
    const blocker = scene.add.zone(0, 0, W, H - SHEET_TOP).setOrigin(0).setInteractive();
    const title = addText(scene, 40, 20, "Deposit", FONT.title, CSS.textDark);
    const subtitle = addText(scene, 40, 68, "Mechanics earn into it while you're away.", FONT.small, CSS.textMuted);
    const close = new Button(scene, 616, 12, 80, 80, { onPress: () => this.close() });
    close.setLook({ colors: MEANING.disabled, progress: null });
    const x = scene.add.graphics();
    x.lineStyle(7, COLOR.outline, 1);
    x.lineBetween(24, 24, 56, 56);
    x.lineBetween(56, 24, 24, 56);
    close.face.add(x);

    this.ladder = scene.add.graphics();
    this.ladderLabels = scene.add.container(0, 0);
    const holdsLabel = addText(scene, 64, HOLDS_Y, "Holds", FONT.body, CSS.textMuted).setOrigin(0, 0.5);
    this.holds = addText(scene, VALUE_X, HOLDS_Y, "", FONT.title, CSS.textDark).setOrigin(0, 0.5);
    this.incomeLabel = addText(scene, 64, INCOME_Y, "At your income", FONT.body, CSS.textMuted).setOrigin(0, 0.5);
    this.income = addText(scene, VALUE_X, INCOME_Y, "", FONT.body, CSS.textDark).setOrigin(0, 0.5);

    this.button = new Button(scene, BTN.x, BTN.y, BTN.w, BTN.h, { onPress: () => this.cb.onUpgrade() });
    this.btnTitle = addText(scene, 32, BTN.h / 2, "", FONT.button, CSS.white, true).setOrigin(0, 0.5);
    this.btnCoin = scene.add.graphics();
    this.btnPrice = addText(scene, BTN.w - 32, BTN.h / 2, "", FONT.button, CSS.white, true).setOrigin(1, 0.5);
    this.button.face.add([this.btnTitle, this.btnCoin, this.btnPrice]);

    this.maxChip = scene.add.container(BTN.x, BTN.y).setVisible(false);
    const chipBg = scene.add.graphics();
    chipBg.fillStyle(COLOR.white, 1);
    chipBg.fillRoundedRect(0, 0, BTN.w, BTN.h, 16);
    chipBg.lineStyle(4, MEANING.coin.fill, 1);
    chipBg.strokeRoundedRect(0, 0, BTN.w, BTN.h, 16);
    this.maxText = addText(scene, BTN.w / 2, BTN.h / 2, "", FONT.button, CSS.textDark).setOrigin(0.5);
    this.maxChip.add([chipBg, this.maxText]);

    const hint = addText(scene, W / 2, HINT_Y, "Only lines with a mechanic earn while you're away.", FONT.small, CSS.textMuted).setOrigin(0.5);

    this.sheet.add([body, blocker, title, subtitle, close, this.ladder, this.ladderLabels, holdsLabel, this.holds, this.incomeLabel, this.income, this.button, this.maxChip, hint]);
  }

  get isOpen(): boolean {
    return this.open;
  }

  show(view: DepositView, coins: number): void {
    if (this.open) return;
    this.open = true;
    this.ladderKey = "";
    this.wasAffordable = view.canUpgrade;
    this.update(view, coins);
    this.dim.setVisible(true).setAlpha(0);
    this.closeZone.input!.enabled = true;
    this.sheet.setVisible(true).setY(H);
    this.scene.tweens.add({ targets: this.dim, alpha: 1, duration: T.sheetIn });
    this.scene.tweens.add({ targets: this.sheet, y: SHEET_TOP, duration: T.sheetIn, ease: "Cubic.out" });
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.closeZone.input!.enabled = false;
    this.scene.tweens.add({ targets: this.dim, alpha: 0, duration: T.sheetOut, onComplete: () => this.dim.setVisible(false) });
    this.scene.tweens.add({ targets: this.sheet, y: H, duration: T.sheetOut, ease: "Cubic.in", onComplete: () => this.sheet.setVisible(false) });
    this.cb.onClose();
  }

  update(view: DepositView, coins: number): void {
    if (!this.open) return;
    const key = `${view.capLevel}|${view.canUpgrade}`;
    if (key !== this.ladderKey) {
      this.ladderKey = key;
      this.drawLadder(view);
    }
    const now = `${view.capHours[view.capLevel]}h`;
    this.holds.setText(view.nextCapCost === null ? now : `${now}  →  ${view.nextCapHours}h`);
    const earning = view.fillRatePerSecond > 0;
    this.incomeLabel.setVisible(earning);
    if (earning) {
      const next = view.nextCapAmount === null || view.nextCapCost === null ? "" : `  →  ${formatMoney(view.nextCapAmount, "down")}`;
      this.income.setText(`${formatMoney(view.capAmount, "down")}${next}`).setX(VALUE_X);
      styleText(this.income, CSS.textDark, 0);
    } else {
      this.income.setText("Hire a mechanic to start filling it").setX(64);
      styleText(this.income, CSS.goal, 0);
    }

    // Nothing to buy: the top level, or the next one belongs to a later era.
    const none = view.nextCapCost === null;
    this.button.setVisible(!none);
    this.maxChip.setVisible(none);
    if (none) {
      const opens = view.nextCapOpensIn === null ? null : `${view.nextCapHours}h opens ${view.nextCapOpensIn}`;
      this.maxText.setText(opens ?? `Max deposit: ${view.capHours[view.capLevel]}h ✓`);
      return;
    }
    const cost = view.nextCapCost!;
    const affordable = view.canUpgrade;
    this.button.setLook({ colors: affordable ? MEANING.buy : MEANING.disabled, progress: affordable ? null : coins / cost });
    this.btnTitle.setText(`Upgrade to ${view.nextCapHours}h`);
    styleText(this.btnTitle, affordable ? CSS.white : CSS.textDark, affordable ? FONT.button.stroke : 0);
    this.btnPrice.setText(formatMoney(cost, "up"));
    styleText(this.btnPrice, affordable ? CSS.white : CSS.textDark, affordable ? FONT.button.stroke : 0);
    this.btnCoin.clear();
    drawCoin(this.btnCoin, BTN.w - 32 - this.btnPrice.displayWidth - 24, BTN.h / 2, 32);
    if (affordable && !this.wasAffordable) this.button.pulse();
    this.wasAffordable = affordable;
  }

  private drawLadder(view: DepositView): void {
    const g = this.ladder;
    g.clear();
    for (const label of this.ladderLabels.list) this.scene.tweens.killTweensOf(label);
    this.ladderLabels.removeAll(true);
    const xs = NODE_XS.slice(0, view.capHours.length);
    for (let i = 0; i < xs.length - 1; i++) {
      g.fillStyle(i < view.capLevel ? MEANING.coin.fill : MEANING.disabled.fill, 1);
      g.fillRect(xs[i]!, NODE_Y - 4, xs[i + 1]! - xs[i]!, 8);
    }
    xs.forEach((x, i) => {
      const owned = i <= view.capLevel;
      const next = i === view.capLevel + 1 && view.nextCapCost !== null;
      g.fillStyle(owned ? MEANING.coin.fill : next ? COLOR.white : MEANING.disabled.fill, 1);
      g.fillCircle(x, NODE_Y, NODE_R);
      g.lineStyle(next ? 5 : 3, next ? MEANING.goal.fill : COLOR.outline, 1);
      g.strokeCircle(x, NODE_Y, NODE_R);
      const label = addText(this.scene, x, NODE_Y, `${view.capHours[i]}h`, FONT.small, CSS.textDark).setOrigin(0.5);
      this.ladderLabels.add(label);
      if (owned) {
        const tick = addText(this.scene, x + NODE_R - 6, NODE_Y - NODE_R + 6, "✓", FONT.tiny, CSS.white, true).setOrigin(0.5);
        this.ladderLabels.add(tick);
      }
      if (i === view.capLevel || next) {
        this.ladderLabels.add(addText(this.scene, x, NODE_Y + NODE_R + 16, i === view.capLevel ? "now" : "next", FONT.tiny, CSS.textMuted).setOrigin(0.5));
      }
      if (next && view.canUpgrade) {
        this.scene.tweens.add({ targets: label, scale: { from: 1.15, to: 1 }, duration: 600, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      }
    });
  }

  /** After an upgrade: the new node pops. */
  upgraded(capLevel: number): void {
    const x = NODE_XS[capLevel];
    if (x === undefined) return;
    const star = this.scene.add.star(x, NODE_Y, 8, 16, 44, MEANING.coin.fill).setStrokeStyle(3, COLOR.outline);
    this.sheet.add(star);
    this.scene.tweens.add({ targets: star, scale: { from: 0.4, to: 1.4 }, alpha: { from: 1, to: 0 }, duration: T.celebrate / 2, onComplete: () => star.destroy() });
    this.scene.tweens.add({ targets: this.holds, x: { from: VALUE_X + 40, to: VALUE_X }, alpha: { from: 0, to: 1 }, duration: 300, ease: "Cubic.out" });
  }

  nope(): void {
    this.button.nope();
    this.btnPrice.setColor(CSS.goal);
    this.scene.time.delayedCall(300, () => styleText(this.btnPrice, CSS.textDark, 0));
  }

  /** Where the "−$X" text starts for the upgrade (the button's top edge). */
  spendAnchor(): { x: number; y: number } {
    return this.button.topEdgeAt(BTN.w - 32 - this.btnPrice.displayWidth / 2);
  }
}
