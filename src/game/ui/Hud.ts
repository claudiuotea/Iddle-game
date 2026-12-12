/**
 * HUD (docs/ui/garage-screen.md §4): era button, coins, income per second (mechanics and by hand), settings gear.
 * The coin counter rolls toward the real value and never shows more than the player has.
 */
import * as Phaser from "phaser";
import type { GarageView } from "../../core/view";
import { formatMoney } from "../format";
import { eraButtonTexts, incomeTexts } from "../screenTexts";
import { Button } from "./Button";
import { EraButton } from "./EraButton";
import { COLOR, CSS, DEPTH, FONT, T, addText, drawCoin, getLook, styleText } from "./theme";

const COINS_Y = 92;
const COINS_X = 384;
const INCOME = { x: 360, y: 140, gap: 12, right: 552 };
const LOAD_COUNT_MS = 600;
const MAX_BOUNCES_PER_SECOND = 4;
/** Spend ghost: rise and the linear fade at the end of t.float. */
const SPENT_RISE = 32;
const FADE_MS = 300;
/** Collect "+$X": gap after the coin amount, and rise. */
const GAINED_GAP = 16;
const GAINED_RISE = 24;

export class Hud {
  readonly eraButton: EraButton;
  private readonly coinsText: Phaser.GameObjects.Text;
  private readonly coinIcon: Phaser.GameObjects.Container;
  private readonly incomeText: Phaser.GameObjects.Text;
  private readonly handText: Phaser.GameObjects.Text;
  private readonly hintText: Phaser.GameObjects.Text;
  private readonly incomeArrow: Phaser.GameObjects.Text;
  private boosted = false;
  private shown = 0;
  private countUpStart = -1;
  private countUpFrom = 0;
  private countUpMs = LOAD_COUNT_MS;
  private lastBounce = 0;
  private arrowMs = 0;
  readonly gear: Button;

  constructor(private readonly scene: Phaser.Scene, onSettings: () => void, onEra: () => void) {
    this.eraButton = new EraButton(scene, onEra);
    this.coinsText = addText(scene, COINS_X, COINS_Y, "$0", FONT.coins, CSS.white, true).setOrigin(0.5).setDepth(DEPTH.hud);
    this.coinIcon = scene.add.container(0, COINS_Y).setDepth(DEPTH.hud);
    const g = scene.add.graphics();
    drawCoin(g, 0, 0, 48);
    this.coinIcon.add(g);
    this.incomeText = addText(scene, INCOME.x, INCOME.y, "", FONT.income, CSS.income, true).setOrigin(0.5).setDepth(DEPTH.hud);
    this.handText = addText(scene, INCOME.x, INCOME.y, "", FONT.small, CSS.lightMuted, true).setOrigin(0.5).setDepth(DEPTH.hud);
    this.hintText = addText(scene, INCOME.x, INCOME.y, "", FONT.income, CSS.lightMuted, true).setOrigin(0.5).setDepth(DEPTH.hud);
    this.incomeArrow = addText(scene, 0, INCOME.y, "▲", FONT.small, CSS.income, true).setOrigin(0, 0.5).setDepth(DEPTH.hud).setVisible(false);

    // Settings gear: rare action, top-left, 64×64.
    this.gear = new Button(scene, 16, 24, 64, 64, { onPress: onSettings });
    this.gear.setLook({ colors: { fill: getLook().panel, edge: getLook().edge }, progress: null }).setDepth(DEPTH.hud);
    const gg = scene.add.graphics();
    gg.lineStyle(6, COLOR.white, 1);
    gg.strokeCircle(32, 32, 12);
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      gg.lineBetween(32 + Math.cos(a) * 15, 32 + Math.sin(a) * 15, 32 + Math.cos(a) * 21, 32 + Math.sin(a) * 21);
    }
    this.gear.face.add(gg);
  }

  /** Coins count up from 0 on game load (small "welcome back"). */
  countUpOnLoad(timeMs: number): void {
    this.countUpStart = timeMs;
    this.countUpFrom = 0;
    this.countUpMs = LOAD_COUNT_MS;
    this.shown = 0;
  }

  /** Shows the real amount at once (the era change was skipped). */
  showExact(coins: number): void {
    this.countUpStart = -1;
    this.shown = coins;
  }

  /**
   * After collecting the deposit: the counter rolls from what it shows now to the real value over
   * t.collect, starting after `delayMs` (never above the real value).
   */
  rollUpAfterCollect(timeMs: number, delayMs: number): void {
    this.countUpStart = timeMs + delayMs;
    this.countUpFrom = this.shown;
    this.countUpMs = T.collect;
  }

  /**
   * A "+$X" float right of the coin amount (deposit collected), rising 24 gu. Never under the coins:
   * rising from there it covers the number (deposit-and-return.md §11 #2).
   */
  gained(amount: number): void {
    const x = this.coinsText.x + this.coinsText.displayWidth / 2 + GAINED_GAP;
    const t = addText(this.scene, x, COINS_Y, `+${formatMoney(amount, "down")}`, FONT.pop, CSS.coin, true).setOrigin(0, 0.5).setDepth(DEPTH.hud);
    this.scene.tweens.add({ targets: t, y: COINS_Y - GAINED_RISE, duration: T.float, ease: "Cubic.out" });
    this.scene.tweens.add({ targets: t, alpha: 0, delay: T.float - FADE_MS, duration: FADE_MS, onComplete: () => t.destroy() });
  }

  /** One bounce of the coin icon (a flying coin landed). */
  bounceCoin(): void {
    this.scene.tweens.add({ targets: this.coinIcon, scale: { from: 1.15, to: 1 }, duration: 120 });
  }

  update(view: GarageView, dtMs: number, timeMs: number): void {
    const { coins } = view;
    this.eraButton.update(eraButtonTexts(view));
    const before = this.shown;
    if (this.countUpStart >= 0) {
      const t = Math.max(0, Math.min(1, (timeMs - this.countUpStart) / this.countUpMs));
      this.shown = Math.min(coins, this.countUpFrom + (coins - this.countUpFrom) * (1 - (1 - t) ** 3));
      if (t >= 1) this.countUpStart = -1;
    } else if (coins > this.shown) {
      // Roll up (t.count), never above the real value.
      const k = Math.min(1, dtMs / (T.count / 3));
      this.shown = Math.min(coins, this.shown + (coins - this.shown) * k + 0.01);
    } else if (coins < this.shown) {
      // Roll down quickly (150 ms).
      const k = Math.min(1, dtMs / 50);
      this.shown = Math.max(coins, this.shown - (this.shown - coins) * k - 0.01);
    }
    if (Math.floor(this.shown) > Math.floor(before) && this.shown > before && timeMs - this.lastBounce > 1000 / MAX_BOUNCES_PER_SECOND) {
      this.lastBounce = timeMs;
      this.scene.tweens.add({ targets: this.coinIcon, scale: { from: 1.15, to: 1 }, duration: 120 });
    }
    this.coinsText.setText(formatMoney(this.shown, "down"));
    this.coinIcon.x = this.coinsText.x - this.coinsText.displayWidth / 2 - 8 - 24;

    this.arrowMs = Math.max(0, this.arrowMs - dtMs);
    this.updateIncome(view);
  }

  /** "+$45.6/s  by hand +$2.5/s", centered together; only one of them, or the hint, is centered alone. */
  private updateIncome(view: GarageView): void {
    const { auto, hand, hint } = incomeTexts(view);
    styleText(this.incomeText, this.boosted ? CSS.turboLight : CSS.income, FONT.income.stroke);
    this.hintText.setVisible(hint !== null).setText(hint ?? "");
    this.incomeText.setVisible(auto !== null).setText(auto ?? "");
    this.handText.setVisible(hand !== null).setText(hand ?? "");
    const autoW = auto === null ? 0 : this.incomeText.width;
    const handW = hand === null ? 0 : this.handText.width;
    const total = autoW + handW + (auto !== null && hand !== null ? INCOME.gap : 0);
    this.incomeText.x = INCOME.x - total / 2 + autoW / 2;
    this.handText.x = INCOME.x + total / 2 - handW / 2;
    const arrowX = INCOME.x + total / 2 + 8;
    // Only if there is room before the shields' place (garage-screen.md §4).
    this.incomeArrow.setX(arrowX).setVisible(this.arrowMs > 0 && arrowX + this.incomeArrow.width <= INCOME.right);
  }

  /** The income is pink while the Turbo multiplies it (by how much: EffectRow.ts). */
  setBoosted(boosted: boolean): void {
    this.boosted = boosted;
  }

  /** Big jump (e.g. a large repair): the number pulses. */
  bigGain(): void {
    this.scene.tweens.add({ targets: this.coinsText, scale: { from: 1.08, to: 1 }, duration: 200, ease: "Quad.out" });
  }

  /**
   * Coins spent: a "−$1.2K" ghost starts at the pressed button, just above its price (x, y in game
   * units: the price's center x and the button's top edge), rises 32 gu and fades (t.float).
   * White with the dark outline (readable on any card or button), never red, and never over the
   * HUD's income line (garage-screen.md §9 #5, v0.2.1).
   * `depth` lets Shop purchases draw above the sheet.
   */
  spent(amount: number, x: number, y: number, depth: number = DEPTH.feedback): void {
    const t = addText(this.scene, x, y, `−${formatMoney(amount, "up")}`, FONT.small, CSS.white, true).setOrigin(0.5, 1).setDepth(depth);
    this.scene.tweens.add({ targets: t, y: y - SPENT_RISE, duration: T.float, ease: "Cubic.out" });
    this.scene.tweens.add({ targets: t, alpha: 0, delay: T.float - FADE_MS, duration: FADE_MS, onComplete: () => t.destroy() });
  }

  /** Income per second went up: brighter flash and a "▲" for 1 s. */
  incomeUp(): void {
    this.arrowMs = 1000;
    this.scene.tweens.add({ targets: [this.incomeText, this.handText], scale: { from: 1.12, to: 1 }, duration: 250, ease: "Back.out" });
  }

  /** Where flying coins go. */
  coinTarget(): { x: number; y: number } {
    return { x: this.coinIcon.x, y: COINS_Y };
  }
}
