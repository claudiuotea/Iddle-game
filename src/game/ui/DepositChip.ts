/**
 * HUD deposit chip (docs/ui/deposit-and-return.md §4): x 16–176, y 96–160 under the settings gear.
 * Empty: shows the cap and opens the Deposit sheet. With money: shows the amount and collects on tap.
 */
import * as Phaser from "phaser";
import type { DepositView } from "../../core/view";
import { formatHours, formatMoney } from "../format";
import { COLOR, CSS, DEPTH, FONT, HIT_PAD, JAR_MIN_FILL, MEANING, T, addText, drawJar, styleText, getLook } from "./theme";

const BOX = { x: 16, y: 96, w: 160, h: 64 };
const EDGE = 4;
const RADIUS = 32;
const JAR = { cx: 44 - BOX.x, cy: 128 - BOX.y, w: 40, h: 48 };
const TEXT_X = 76 - BOX.x;
/** Text keeps 12 gu clear of the chip's right edge (§11 #3); longer text is scaled down to fit. */
const TEXT_MAX_W = BOX.w - 12 - TEXT_X;
/** Fill bar in the money and full states (§11 #3); ends before the chip's rounded corner (§11.1 #5). */
const BAR = { x: 72 - BOX.x, y: 52, w: 88, h: 6 };
/** Chip-local text rows: [line1 y, line2 y] when empty, and with money (§11 #3: amount y 4, "COLLECT" y 30). */
const ROWS_EMPTY = [12, 32] as const;
const ROWS_MONEY = [4, 30] as const;
/** The jar's dark glass on the cream chip (§11.1 #3). */
const GLASS_ALPHA_ON_CREAM = 0.85;
/** Floats start with their bottom on the chip's top edge, clear of the amount, and rise (§11.1 #4). */
const FLOAT_Y = BOX.y;
const FLOAT_RISE = 32;
/** Jar fill catches up with the real fill in about this time (rise on return, "slurp" on collect). */
const FILL_MS = 400;
const GLINT_EVERY_MS = 3000;
/** Shine: a slanted band, drawn in rows so it can be cut to the chip's rounded shape (§11.1 #1). */
const SHINE = { w: 24, slant: 0.36, rowH: 2, ms: 450 };

type ChipState = "empty" | "money" | "full";

export class DepositChip {
  private readonly root: Phaser.GameObjects.Container;
  private readonly edge: Phaser.GameObjects.Graphics;
  private readonly face: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly jar: Phaser.GameObjects.Graphics;
  private readonly line1: Phaser.GameObjects.Text;
  private readonly line2: Phaser.GameObjects.Text;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly shine: Phaser.GameObjects.Graphics;
  private readonly shinePos = { x: 0 };
  private readonly badge: Phaser.GameObjects.Container;
  private readonly fullTab: Phaser.GameObjects.Container;
  private state: ChipState | null = null;
  private pressed = false;
  private fill = 0;
  private drawnKey = "";
  private badgeShown = false;
  private lastGlint = 0;

  constructor(private readonly scene: Phaser.Scene, onTap: () => void) {
    this.root = scene.add.container(BOX.x, BOX.y).setDepth(DEPTH.hud);
    this.edge = scene.add.graphics();
    this.face = scene.add.container(0, 0);
    this.bg = scene.add.graphics();
    this.jar = scene.add.graphics();
    this.line1 = addText(scene, TEXT_X, 10, "", FONT.small, CSS.white);
    this.line2 = addText(scene, TEXT_X, 34, "", FONT.tiny, CSS.lightMuted).setLetterSpacing(2);
    this.bar = scene.add.graphics();
    this.shine = scene.add.graphics();
    this.face.add([this.bg, this.jar, this.line1, this.line2, this.bar, this.shine]);

    // "FULL" tab over the jar (§11 #4): 56×24, centered at (28, −6).
    this.fullTab = scene.add.container(28, -6).setVisible(false);
    const tabBg = scene.add.graphics();
    tabBg.fillStyle(MEANING.goal.fill, 1);
    tabBg.fillRoundedRect(-28, -12, 56, 24, 10);
    tabBg.lineStyle(3, COLOR.outline, 1);
    tabBg.strokeRoundedRect(-28, -12, 56, 24, 10);
    this.fullTab.add([tabBg, addText(scene, 0, 0, "FULL", FONT.tiny, CSS.white, true).setOrigin(0.5)]);

    // Green "+" badge: the next cap is affordable. On the top-right corner, half outside, like the Shop badge (§11 #5).
    this.badge = scene.add.container(BOX.w, 0).setVisible(false);
    const badgeBg = scene.add.graphics();
    badgeBg.fillStyle(MEANING.buy.fill, 1);
    badgeBg.fillCircle(0, 0, 14);
    badgeBg.lineStyle(3, COLOR.outline, 1);
    badgeBg.strokeCircle(0, 0, 14);
    badgeBg.lineStyle(4, COLOR.white, 1);
    badgeBg.lineBetween(-6, 0, 6, 0);
    badgeBg.lineBetween(0, -6, 0, 6);
    this.badge.add(badgeBg);

    // Hit area: the chip plus 8 gu left, right and below, only 4 gu up (the gear sits above).
    const zone = scene.add.zone(-HIT_PAD, -4, BOX.w + HIT_PAD * 2, BOX.h + EDGE + 4 + HIT_PAD).setOrigin(0).setInteractive();
    zone.on("pointerdown", () => this.setPressed(true));
    zone.on("pointerout", () => this.setPressed(false));
    zone.on("pointerup", () => {
      if (!this.pressed) return;
      this.setPressed(false);
      onTap();
    });
    this.root.add([this.edge, this.face, this.fullTab, this.badge, zone]);
  }

  update(view: DepositView, dtMs: number, timeMs: number): void {
    const state: ChipState = view.amount <= 0 ? "empty" : view.full ? "full" : "money";
    // Any deposit > 0 shows at least JAR_MIN_FILL (§11 #6).
    const target = state === "empty" ? 0 : Math.max(JAR_MIN_FILL, Math.min(1, view.filledSeconds / view.capSeconds));
    this.fill += (target - this.fill) * Math.min(1, dtMs / (FILL_MS / 3));
    if (Math.abs(target - this.fill) < 0.002) this.fill = target;

    if (state !== this.state) {
      if (this.state === "empty" && state !== "empty") this.shineSweep();
      this.state = state;
      this.fullTab.setVisible(state === "full");
      this.drawnKey = "";
      this.styleLines(state);
    }
    const key = `${state}|${this.fill.toFixed(3)}|${this.pressed ? 1 : 0}`;
    if (key !== this.drawnKey) {
      this.drawnKey = key;
      this.draw(state);
    }
    // Empty: "DEPOSIT" over the cap ("2h"). With money: the amount (rounded down) over "COLLECT".
    this.setLine(this.line1, state === "empty" ? "DEPOSIT" : formatMoney(view.amount, "down"));
    this.setLine(this.line2, state === "empty" ? formatHours(view.capSeconds) : "COLLECT");

    const showBadge = state === "empty" && view.canUpgrade;
    if (showBadge !== this.badgeShown) {
      this.badgeShown = showBadge;
      this.badge.setVisible(showBadge);
      if (showBadge) this.scene.tweens.add({ targets: this.badge, scale: { from: 0, to: 1 }, duration: T.pop, ease: "Back.out" });
    }
    // Full: a slow glint every 3 s (it asks for an action).
    if (state === "full" && timeMs - this.lastGlint >= GLINT_EVERY_MS) {
      this.lastGlint = timeMs;
      this.shineSweep();
    }
  }

  private styleLines(state: ChipState): void {
    const empty = state === "empty";
    const top = empty ? FONT.tiny : FONT.small;
    const bottom = empty ? FONT.small : FONT.tiny;
    const rows = empty ? ROWS_EMPTY : ROWS_MONEY;
    this.line1.setFontSize(top.size).setLetterSpacing(empty ? 2 : 0).setY(rows[0]);
    this.line2.setFontSize(bottom.size).setLetterSpacing(empty ? 0 : 1).setY(rows[1]);
    styleText(this.line1, empty ? CSS.lightMuted : CSS.textDark, 0);
    styleText(this.line2, empty ? CSS.white : CSS.textDark, empty ? FONT.small.stroke : 0);
    fitText(this.line1);
    fitText(this.line2);
  }

  /** Sets a text line, scaled down to fit when it changes (not every frame: capUp pops line2's scale). */
  private setLine(t: Phaser.GameObjects.Text, text: string): void {
    if (t.text === text) return;
    t.setText(text);
    fitText(t);
  }

  private draw(state: ChipState): void {
    const down = this.pressed ? EDGE : 0;
    this.face.y = down;
    const empty = state === "empty";
    const fill = empty ? getLook().panel : COLOR.card;
    const edgeColor = empty ? getLook().edge : MEANING.coin.edge;
    const g = this.edge;
    g.clear();
    g.fillStyle(COLOR.outline, 1);
    g.fillRoundedRect(-2, -2 + down, BOX.w + 4, BOX.h + EDGE - down + 4, RADIUS + 2);
    g.fillStyle(edgeColor, 1);
    g.fillRoundedRect(0, down, BOX.w, BOX.h + EDGE - down, RADIUS);
    this.bg.clear();
    this.bg.fillStyle(fill, 1);
    this.bg.fillRoundedRect(0, 0, BOX.w, BOX.h, RADIUS);
    if (!empty) {
      this.bg.lineStyle(3, MEANING.coin.fill, 1);
      this.bg.strokeRoundedRect(3, 3, BOX.w - 6, BOX.h - 6, RADIUS - 3);
    }
    this.jar.clear();
    drawJar(this.jar, JAR.cx, JAR.cy, JAR.w, JAR.h, this.fill, state === "full", empty ? undefined : GLASS_ALPHA_ON_CREAM);
    this.bar.clear();
    if (!empty) {
      this.bar.fillStyle(COLOR.track, 0.35);
      this.bar.fillRoundedRect(BAR.x, BAR.y, BAR.w, BAR.h, BAR.h / 2);
      const w = BAR.w * this.fill;
      if (w >= 2) {
        this.bar.fillStyle(state === "full" ? MEANING.goal.fill : MEANING.progress.edge, 1);
        this.bar.fillRoundedRect(BAR.x, BAR.y, w, BAR.h, Math.min(BAR.h / 2, w / 2));
      }
    }
  }

  private setPressed(on: boolean): void {
    if (this.pressed === on) return;
    this.pressed = on;
    this.drawnKey = "";
  }

  private shineSweep(): void {
    this.scene.tweens.killTweensOf(this.shinePos);
    this.shinePos.x = -30;
    this.scene.tweens.add({
      targets: this.shinePos,
      x: BOX.w + 30,
      duration: SHINE.ms,
      ease: "Quad.inOut",
      onUpdate: () => this.drawShine(this.shinePos.x),
      onComplete: () => this.shine.clear(),
    });
  }

  /** Draws the shine band centered at `x`, each row cut to the chip's rounded outline. */
  private drawShine(x: number): void {
    const g = this.shine;
    g.clear();
    g.fillStyle(COLOR.white, 0.45);
    for (let y = 0; y < BOX.h; y += SHINE.rowH) {
      const dy = y + SHINE.rowH / 2 - BOX.h / 2;
      // The chip's ends are half circles (RADIUS = half the height).
      const inset = RADIUS - Math.sqrt(Math.max(0, RADIUS * RADIUS - dy * dy));
      const center = x - dy * SHINE.slant;
      const left = Math.max(inset, center - SHINE.w / 2);
      const right = Math.min(BOX.w - inset, center + SHINE.w / 2);
      if (right > left) g.fillRect(left, y, right - left, SHINE.rowH);
    }
  }

  /** A short absence filled the deposit (§4.4): pop and a "+$X" float rising from the chip. */
  filled(amount: number): void {
    this.pop();
    this.float(`+${formatMoney(amount, "down")}`, CSS.coin);
  }

  /** Scale pop 1.08 → 1 around the chip's center (the root's origin is its top-left corner). */
  private pop(): void {
    const k = { s: 1.08 };
    this.scene.tweens.killTweensOf(k);
    this.scene.tweens.add({
      targets: k,
      s: 1,
      duration: T.pop,
      ease: "Back.out",
      onUpdate: () => this.root.setScale(k.s).setPosition(BOX.x + (BOX.w / 2) * (1 - k.s), BOX.y + (BOX.h / 2) * (1 - k.s)),
      onComplete: () => this.root.setScale(1).setPosition(BOX.x, BOX.y),
    });
  }

  /** The cap went up: "+1h" float. */
  capUp(extraHours: number): void {
    this.scene.tweens.add({ targets: this.line2, scale: { from: 1.3, to: 1 }, duration: T.pop, ease: "Back.out" });
    this.float(`+${extraHours}h`, CSS.income);
  }

  private float(text: string, color: string): void {
    // Above the HUD (§11 #1): a depth under DEPTH.hud hides it behind the chip and the goal strip.
    const x = BOX.x + BOX.w / 2;
    const t = addText(this.scene, x, FLOAT_Y, text, FONT.small, color, true).setOrigin(0.5, 1).setDepth(DEPTH.hud + 1);
    this.scene.tweens.add({ targets: t, y: FLOAT_Y - FLOAT_RISE, duration: T.float, ease: "Cubic.out" });
    this.scene.tweens.add({ targets: t, alpha: 0, delay: T.float - 300, duration: 300, onComplete: () => t.destroy() });
  }

  /** Where coins fly from when collecting from the chip. */
  jarCenter(): { x: number; y: number } {
    return { x: BOX.x + JAR.cx, y: BOX.y + JAR.cy };
  }
}

/** Scales a chip text down so it ends at least 12 gu before the chip's right edge. */
function fitText(t: Phaser.GameObjects.Text): void {
  t.setScale(Math.min(1, TEXT_MAX_W / Math.max(1, t.width)));
}
