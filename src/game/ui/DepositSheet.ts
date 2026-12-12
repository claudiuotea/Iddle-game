/**
 * Deposit sheet (docs/ui/deposit-and-return.md §5): the only place to buy a bigger deposit cap. Levels of a later era
 * show a padlock and where they open (docs/ui/era-change.md §6).
 * Half-height bottom sheet (y 600–1280); the HUD stays visible above it.
 */
import * as Phaser from "phaser";
import type { DepositView } from "../../core/view";
import { depositLocks } from "../eraTexts";
import { formatMoney } from "../format";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { COLOR, CSS, FONT, MEANING, T, W, addText, drawCoin, drawPadlock, fitWidth, styleText } from "./theme";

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
  /** The next level belongs to a later era: "Move to the Workshop to get the 4h deposit". */
  onLockedTap(message: string): void;
  onClose(): void;
}

export class DepositSheet {
  private readonly sheet: BottomSheet;
  private readonly ladder: Phaser.GameObjects.Graphics;
  private readonly ladderLabels: Phaser.GameObjects.Container;
  private readonly holds: Phaser.GameObjects.Text;
  private readonly incomeLabel: Phaser.GameObjects.Text;
  private readonly income: Phaser.GameObjects.Text;
  private readonly button: Button;
  private readonly btnTitle: Phaser.GameObjects.Text;
  private readonly btnPrice: Phaser.GameObjects.Text;
  private readonly btnIcon: Phaser.GameObjects.Graphics;
  private readonly maxChip: Phaser.GameObjects.Container;
  private readonly maxText: Phaser.GameObjects.Text;
  private ladderKey = "";
  private wasAffordable = false;
  private lockedMessage: string | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly eraIndex: number,
    private readonly cb: DepositSheetCallbacks,
  ) {
    this.sheet = new BottomSheet(scene, SHEET_TOP, "Deposit", () => this.cb.onClose());
    this.sheet.subtitle.setText("Mechanics earn into it while you're away.");

    this.ladder = scene.add.graphics();
    this.ladderLabels = scene.add.container(0, 0);
    const holdsLabel = addText(scene, 64, HOLDS_Y, "Holds", FONT.body, CSS.textMuted).setOrigin(0, 0.5);
    this.holds = addText(scene, VALUE_X, HOLDS_Y, "", FONT.title, CSS.textDark).setOrigin(0, 0.5);
    this.incomeLabel = addText(scene, 64, INCOME_Y, "At your income", FONT.body, CSS.textMuted).setOrigin(0, 0.5);
    this.income = addText(scene, VALUE_X, INCOME_Y, "", FONT.body, CSS.textDark).setOrigin(0, 0.5);

    this.button = new Button(scene, BTN.x, BTN.y, BTN.w, BTN.h, { onPress: () => this.onPress() });
    this.btnTitle = addText(scene, 32, BTN.h / 2, "", FONT.button, CSS.white, true).setOrigin(0, 0.5);
    this.btnIcon = scene.add.graphics();
    this.btnPrice = addText(scene, BTN.w - 32, BTN.h / 2, "", FONT.button, CSS.white, true).setOrigin(1, 0.5);
    this.button.face.add([this.btnTitle, this.btnIcon, this.btnPrice]);

    this.maxChip = scene.add.container(BTN.x, BTN.y).setVisible(false);
    const chipBg = scene.add.graphics();
    chipBg.fillStyle(COLOR.white, 1);
    chipBg.fillRoundedRect(0, 0, BTN.w, BTN.h, 16);
    chipBg.lineStyle(4, MEANING.coin.fill, 1);
    chipBg.strokeRoundedRect(0, 0, BTN.w, BTN.h, 16);
    this.maxText = addText(scene, BTN.w / 2, BTN.h / 2, "", FONT.button, CSS.textDark).setOrigin(0.5);
    this.maxChip.add([chipBg, this.maxText]);

    const hint = addText(scene, W / 2, HINT_Y, "Only lines with a mechanic earn while you're away.", FONT.small, CSS.textMuted).setOrigin(0.5);

    this.sheet.content.add([this.ladder, this.ladderLabels, holdsLabel, this.holds, this.incomeLabel, this.income, this.button, this.maxChip, hint]);
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  show(view: DepositView, coins: number): void {
    if (this.isOpen) return;
    this.sheet.show();
    this.ladderKey = "";
    this.wasAffordable = view.canUpgrade;
    this.update(view, coins);
  }

  close(): void {
    this.sheet.close();
  }

  private onPress(): void {
    if (this.lockedMessage === null) this.cb.onUpgrade();
    else this.cb.onLockedTap(this.lockedMessage);
  }

  update(view: DepositView, coins: number): void {
    if (!this.isOpen) return;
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

    const top = view.nextCapHours === null;
    this.button.setVisible(!top);
    this.maxChip.setVisible(top);
    this.lockedMessage = null;
    if (top) {
      this.maxText.setText(`Max deposit: ${view.capHours[view.capLevel]}h ✓`);
      return;
    }
    if (view.nextCapCost === null) {
      this.showLocked(view);
      return;
    }
    const affordable = view.canUpgrade;
    this.button.setLook({ colors: affordable ? MEANING.buy : MEANING.disabled, progress: affordable ? null : coins / view.nextCapCost });
    this.btnTitle.setText(`Upgrade to ${view.nextCapHours}h`).setX(32).setScale(1);
    styleText(this.btnTitle, affordable ? CSS.white : CSS.textDark, affordable ? FONT.button.stroke : 0);
    this.btnPrice.setVisible(true).setText(formatMoney(view.nextCapCost, "up"));
    styleText(this.btnPrice, affordable ? CSS.white : CSS.textDark, affordable ? FONT.button.stroke : 0);
    this.btnIcon.clear();
    drawCoin(this.btnIcon, BTN.w - 32 - this.btnPrice.displayWidth - 24, BTN.h / 2, 32);
    if (affordable && !this.wasAffordable) this.button.pulse();
    this.wasAffordable = affordable;
  }

  /** The next level belongs to a later era: a padlock and where it opens. No price, which would invite saving for it. */
  private showLocked(view: DepositView): void {
    const opens = depositLocks(this.eraIndex, view.capLevel)[view.capLevel + 1];
    if (!opens) return;
    this.lockedMessage = `Move to ${opens.the} to get the ${view.nextCapHours}h deposit`;
    this.button.setLook({ colors: MEANING.disabled, progress: null });
    this.btnTitle.setText(`${view.nextCapHours}h opens ${opens.in}`);
    fitWidth(this.btnTitle, BTN.w - 144);
    styleText(this.btnTitle, CSS.textDark, 0);
    this.btnPrice.setVisible(false);
    // Padlock and text centered as one group.
    const left = (BTN.w - 56 - this.btnTitle.displayWidth) / 2;
    this.btnTitle.setX(left + 56);
    this.btnIcon.clear();
    drawPadlock(this.btnIcon, left + 20, BTN.h / 2, 40, COLOR.textDark);
    this.wasAffordable = false;
  }

  private drawLadder(view: DepositView): void {
    const g = this.ladder;
    g.clear();
    for (const label of this.ladderLabels.list) this.scene.tweens.killTweensOf(label);
    this.ladderLabels.removeAll(true);
    const locks = depositLocks(this.eraIndex, view.capLevel);
    const firstLocked = locks.findIndex((l) => l !== null);
    const xs = NODE_XS.slice(0, view.capHours.length);
    for (let i = 0; i < xs.length - 1; i++) {
      g.fillStyle(i < view.capLevel ? MEANING.coin.fill : MEANING.disabled.fill, 1);
      g.fillRect(xs[i]!, NODE_Y - 4, xs[i + 1]! - xs[i]!, 8);
    }
    xs.forEach((x, i) => {
      const owned = i <= view.capLevel;
      const next = i === view.capLevel + 1 && view.nextCapCost !== null;
      const lock = locks[i] ?? null;
      g.fillStyle(owned ? MEANING.coin.fill : next ? COLOR.white : MEANING.disabled.fill, 1);
      g.fillCircle(x, NODE_Y, NODE_R);
      g.lineStyle(next ? 5 : 3, next ? MEANING.goal.fill : COLOR.outline, 1);
      g.strokeCircle(x, NODE_Y, NODE_R);
      if (lock) drawPadlock(g, x, NODE_Y - 13, 22, COLOR.textDark);
      const label = addText(this.scene, x, NODE_Y + (lock ? 12 : 0), `${view.capHours[i]}h`, FONT.small, CSS.textDark).setOrigin(0.5);
      this.ladderLabels.add(label);
      if (owned) {
        const tick = addText(this.scene, x + NODE_R - 6, NODE_Y - NODE_R + 6, "✓", FONT.tiny, CSS.white, true).setOrigin(0.5);
        this.ladderLabels.add(tick);
      }
      // Only the first locked level says where it opens; more names would be a wall of text.
      const under = i === view.capLevel ? "now" : next ? "next" : i === firstLocked ? lock!.name : null;
      if (under !== null) {
        this.ladderLabels.add(addText(this.scene, x, NODE_Y + NODE_R + 16, under, FONT.tiny, CSS.textMuted).setOrigin(0.5));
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
    this.sheet.content.add(star);
    this.scene.tweens.add({ targets: star, scale: { from: 0.4, to: 1.4 }, alpha: { from: 1, to: 0 }, duration: T.celebrate / 2, onComplete: () => star.destroy() });
    this.scene.tweens.add({ targets: this.holds, x: { from: VALUE_X + 40, to: VALUE_X }, alpha: { from: 0, to: 1 }, duration: 300, ease: "Cubic.out" });
  }

  nope(): void {
    this.button.nope();
    if (this.lockedMessage !== null) return;
    this.btnPrice.setColor(CSS.goal);
    this.scene.time.delayedCall(300, () => styleText(this.btnPrice, CSS.textDark, 0));
  }

  /** Where the "−$X" text starts for the upgrade (the button's top edge). */
  spendAnchor(): { x: number; y: number } {
    return this.button.topEdgeAt(BTN.w - 32 - this.btnPrice.displayWidth / 2);
  }
}
