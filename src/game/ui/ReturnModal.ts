/**
 * "Welcome back" return modal (docs/ui/deposit-and-return.md §3, M2 parts only; the M6 raid rows and
 * the M8 ad button are not drawn). Shown after 30 minutes or more away with money in the deposit.
 * There is no close button: every way out collects (M2.md §7 decision 3). A return while it is open
 * rebuilds it with the new data, so the amount shown always equals what Collect pays; it then counts on
 * from the amount on screen, without the opening pop and sound (§11.1 #6).
 */
import * as Phaser from "phaser";
import { formatHours, formatMoney, formatTimeMinutes } from "../format";
import { playSfx } from "../sound";
import { Button } from "./Button";
import { COLOR, CSS, DEPTH, FONT, H, JAR_MIN_FILL, MEANING, T, W, addText, drawCoin, drawJar, getLook } from "./theme";

const BOX = { x: 60, y: 300, w: 600, h: 700 };
const JAR = { cx: 360, cy: 490, w: 160, h: 140 };
const AMOUNT_Y = 600;
const BAR = { x: 120, y: 680, w: 480, h: 32 };
const NOTE_Y = 744;
const COLLECT = { x: 96, y: 800, w: 528, h: 96 };
const NUDGE = { x: 128, y: 920, w: 464, h: 64 };
const COUNT_START_MS = 250;
const DETAILS_MS = 1050;
const TICK_MS = 60;
/** Shorter losses aren't mentioned: "4 s not stored" reads like a complaint about nothing. */
const NOT_STORED_MIN_S = 60;
const PULSE_EVERY_MS = 1200;
/** The box's children are positioned relative to its center: screen x + OX, screen y + OY. */
const OX = -W / 2;
const OY = -(BOX.y + BOX.h / 2);

export interface ReturnModalData {
  amount: number;
  /** Accepted time away (the "You were away" line). */
  awaySeconds: number;
  /** Away time that was not stored because the deposit was full. */
  notStoredSeconds: number;
  filledSeconds: number;
  capSeconds: number;
  full: boolean;
  nextCapHours: number | null;
  nextCapCost: number | null;
  /** The next level belongs to a later era ("in the Workshop"). */
  nextCapOpensIn: string | null;
  /** Some line has a mechanic: "earned by your mechanics", else "earned while you were away". */
  byMechanics: boolean;
}

export interface ReturnModalCallbacks {
  /** Collect; `from` is where the coin burst starts (the amount). */
  onCollect(from: { x: number; y: number }): void;
  /** Collect, then open the Deposit sheet. */
  onBiggerDeposit(from: { x: number; y: number }): void;
}

export class ReturnModal {
  private root: Phaser.GameObjects.Container | null = null;
  private counting = false;
  private finished = false;
  private readonly counter = { v: 0 };
  /** Where the count-up starts: zero, or what was on screen before a refresh. */
  private from = { amount: 0, filledSeconds: 0 };
  /** What is on screen now. */
  private now = { amount: 0, filledSeconds: 0 };
  /** A refresh of a modal that already showed FULL: keep the full look, don't replay it. */
  private wasFull = false;
  private timers: Phaser.Time.TimerEvent[] = [];
  private data: ReturnModalData | null = null;
  private amountText!: Phaser.GameObjects.Text;
  private amountCoin!: Phaser.GameObjects.Graphics;
  private jar!: Phaser.GameObjects.Graphics;
  private bar!: Phaser.GameObjects.Graphics;
  private barLabel!: Phaser.GameObjects.Text;
  private stamp!: Phaser.GameObjects.Container;
  private details!: Phaser.GameObjects.Container;
  private collect!: Button;

  constructor(private readonly scene: Phaser.Scene, private readonly cb: ReturnModalCallbacks) {}

  get isOpen(): boolean {
    return this.root !== null;
  }

  /** The data on screen while open, else null. */
  get shown(): ReturnModalData | null {
    return this.root ? this.data : null;
  }

  /** Opens the modal; if it is already open, rebuilds it with the new data (no collect, no fade). */
  show(data: ReturnModalData): void {
    const refresh = this.root !== null;
    this.from = refresh ? { ...this.now } : { amount: 0, filledSeconds: 0 };
    this.wasFull = refresh && this.finished && this.data!.full;
    if (refresh) this.destroyNow();
    this.data = data;
    this.counting = false;
    this.finished = false;
    this.counter.v = 0;
    const s = this.scene;
    const root = s.add.container(0, 0).setDepth(DEPTH.modal);
    this.root = root;

    const dim = s.add.rectangle(0, 0, W, H, COLOR.shadow, 0.6).setOrigin(0).setInteractive();
    dim.on("pointerup", () => this.onBackgroundTap());
    const box = s.add.container(W / 2, BOX.y + BOX.h / 2);
    const panel = s.add.graphics();
    panel.fillStyle(COLOR.shadow, 0.35);
    panel.fillRoundedRect(-BOX.w / 2, -BOX.h / 2 + 6, BOX.w, BOX.h, 20);
    panel.fillStyle(getLook().panel, 1);
    panel.fillRoundedRect(-BOX.w / 2, -BOX.h / 2, BOX.w, BOX.h, 20);
    panel.lineStyle(4, COLOR.outline, 1);
    panel.strokeRoundedRect(-BOX.w / 2, -BOX.h / 2, BOX.w, BOX.h, 20);
    // Taps on the box behave like backdrop taps (skip the count-up, then collect).
    const boxZone = s.add.zone(-BOX.w / 2, -BOX.h / 2, BOX.w, BOX.h).setOrigin(0).setInteractive();
    boxZone.on("pointerup", () => this.onBackgroundTap());
    box.add([panel, boxZone]);

    const ox = OX;
    const oy = OY;
    const title = addText(s, W / 2 + ox, 340 + oy, "WELCOME BACK!", FONT.title, CSS.white, true).setOrigin(0.5);
    const away = addText(s, W / 2 + ox, 384 + oy, `You were away ${formatTimeMinutes(data.awaySeconds)}`, FONT.body, CSS.lightMuted).setOrigin(0.5);
    this.jar = s.add.graphics().setPosition(ox, oy);
    this.stamp = s.add.container(JAR.cx + 96 + ox, JAR.cy - 40 + oy).setAngle(-8).setVisible(this.wasFull);
    const stampBg = s.add.graphics();
    stampBg.fillStyle(MEANING.goal.fill, 1);
    stampBg.fillRoundedRect(-60, -26, 120, 52, 10);
    stampBg.lineStyle(4, COLOR.outline, 1);
    stampBg.strokeRoundedRect(-60, -26, 120, 52, 10);
    this.stamp.add([stampBg, addText(s, 0, 0, "FULL", FONT.button, CSS.white, true).setOrigin(0.5)]);

    this.amountText = addText(s, W / 2 + 32 + ox, AMOUNT_Y + oy, "$0", FONT.hero, CSS.coin, true).setOrigin(0.5);
    this.amountCoin = s.add.graphics();
    const earnedByText = data.byMechanics ? "earned by your mechanics" : "earned while you were away";
    const earnedBy = addText(s, W / 2 + ox, 650 + oy, earnedByText, FONT.small, CSS.lightMuted).setOrigin(0.5);
    this.bar = s.add.graphics().setPosition(ox, oy);
    this.barLabel = addText(s, BAR.x + BAR.w / 2 + ox, BAR.y + BAR.h / 2 + oy, "", FONT.small, CSS.white, true).setOrigin(0.5);

    // Shown after the count-up: the note line (full only) and the upgrade row.
    this.details = s.add.container(0, 0).setAlpha(0);
    if (data.full) {
      const note =
        data.notStoredSeconds >= NOT_STORED_MIN_S
          ? `Deposit full after ${formatHours(data.capSeconds)} · ${formatTimeMinutes(data.notStoredSeconds)} not stored`
          : `Deposit full after ${formatHours(data.capSeconds)}`;
      this.details.add(addText(s, W / 2 + ox, NOTE_Y + oy, note, FONT.small, CSS.white, true).setOrigin(0.5));
    }
    this.details.add(this.upgradeRow(data, ox, oy));

    this.collect = new Button(s, COLLECT.x + ox, COLLECT.y + oy, COLLECT.w, COLLECT.h, { onPress: () => this.doCollect(false) });
    this.collect.setLook({ colors: MEANING.buy, progress: null });
    const label = addText(s, COLLECT.w / 2 - 20, COLLECT.h / 2, "COLLECT", FONT.button, CSS.white, true).setOrigin(1, 0.5);
    const coinG = s.add.graphics();
    drawCoin(coinG, COLLECT.w / 2 + 20, COLLECT.h / 2, 36);
    const price = addText(s, COLLECT.w / 2 + 44, COLLECT.h / 2, formatMoney(data.amount, "down"), FONT.button, CSS.white, true).setOrigin(0, 0.5);
    this.collect.face.add([label, coinG, price]);

    box.add([title, away, this.jar, this.stamp, this.amountCoin, this.amountText, earnedBy, this.bar, this.barLabel, this.details, this.collect]);
    root.add([dim, box]);
    this.drawProgress(0);

    // Opening sequence (§3.4); input is live from the start.
    if (!refresh) {
      playSfx("sfx.welcome", s.time.now);
      dim.setAlpha(0);
      s.tweens.add({ targets: dim, alpha: 1, duration: 150 });
      s.tweens.add({ targets: box, scale: { from: 0.8, to: 1 }, duration: T.pop, ease: "Back.out" });
      s.tweens.add({ targets: this.jar, y: { from: oy + 20, to: oy }, delay: 150, duration: T.pop, ease: "Back.out" });
    } else if (this.from.amount === data.amount && this.from.filledSeconds === data.filledSeconds) {
      // Nothing new was stored (already full): only the texts changed, so there is nothing to count.
      this.finishCount();
      return;
    }
    this.counting = true;
    s.tweens.add({
      targets: this.counter,
      v: 1,
      delay: COUNT_START_MS,
      duration: T.depositCount,
      ease: "Cubic.out",
      onUpdate: () => this.drawProgress(this.counter.v),
      onComplete: () => this.finishCount(),
    });
    let pitch = 0;
    this.timers.push(
      s.time.addEvent({
        delay: TICK_MS,
        loop: true,
        callback: () => {
          if (this.counting && this.counter.v > 0) playSfx("sfx.coinTick", s.time.now, pitch++ / 4);
        },
      }),
    );
  }

  /** The upgrade row: "Bigger deposit ›" (not full), the upgrade nudge (full), or the max note. */
  private upgradeRow(data: ReturnModalData, ox: number, oy: number): Phaser.GameObjects.GameObject {
    const s = this.scene;
    const cx = W / 2 + ox;
    const cy = NUDGE.y + NUDGE.h / 2 + oy;
    if (data.nextCapHours === null) {
      // The largest deposit: nothing to offer, so nothing to tap.
      if (!data.full) return s.add.container(0, 0);
      return addText(s, cx, cy, `Deposit at max (${formatHours(data.capSeconds)})`, FONT.body, CSS.lightMuted).setOrigin(0.5);
    }
    const row = s.add.container(0, 0);
    if (data.nextCapOpensIn !== null) {
      // Nothing to buy in this era: a note when the deposit was full, otherwise nothing.
      if (data.full) row.add(addText(s, cx, cy, `A bigger deposit opens ${data.nextCapOpensIn}`, FONT.small, CSS.lightMuted).setOrigin(0.5));
      return row;
    }
    if (data.full) {
      const g = s.add.graphics();
      g.lineStyle(4, MEANING.goal.fill, 1);
      g.strokeRoundedRect(NUDGE.x + ox, NUDGE.y + oy, NUDGE.w, NUDGE.h, 20);
      const text = addText(s, NUDGE.x + 24 + ox, cy, `▲ Hold up to ${data.nextCapHours}h`, FONT.body, CSS.white, true).setOrigin(0, 0.5);
      const coin = s.add.graphics();
      drawCoin(coin, NUDGE.x + 300 + ox, cy, 28);
      const price = addText(s, NUDGE.x + 320 + ox, cy, formatMoney(data.nextCapCost ?? 0, "up"), FONT.body, CSS.white, true).setOrigin(0, 0.5);
      const chevron = addText(s, NUDGE.x + NUDGE.w - 24 + ox, cy, "›", FONT.title, CSS.white, true).setOrigin(0.5);
      row.add([g, text, coin, price, chevron]);
    } else {
      row.add(addText(s, cx, cy, "Bigger deposit  ›", FONT.body, CSS.lightMuted).setOrigin(0.5));
    }
    const zone = s.add.zone(NUDGE.x + ox, NUDGE.y + oy, NUDGE.w, NUDGE.h).setOrigin(0).setInteractive();
    zone.on("pointerup", () => this.doCollect(true));
    row.add(zone);
    return row;
  }

  private drawProgress(k: number): void {
    const d = this.data!;
    // Exact at the end, so rounding down never shows less than Collect pays.
    const between = (a: number, b: number) => (k >= 1 ? b : a + (b - a) * k);
    const amount = between(this.from.amount, d.amount);
    const filledSeconds = between(this.from.filledSeconds, d.filledSeconds);
    this.now = { amount, filledSeconds };
    const full = d.full && (k >= 1 || this.wasFull);
    const fill = Math.min(1, filledSeconds / d.capSeconds);
    this.amountText.setText(formatMoney(amount, "down"));
    this.amountCoin.clear();
    drawCoin(this.amountCoin, this.amountText.x - this.amountText.displayWidth / 2 - 40, AMOUNT_Y + OY, 56);
    this.jar.clear();
    // Any deposit > 0 shows at least JAR_MIN_FILL once the count-up starts (deposit-and-return.md §11 #6).
    drawJar(this.jar, JAR.cx, JAR.cy, JAR.w, JAR.h, amount > 0 ? Math.max(JAR_MIN_FILL, fill) : fill, full);
    const g = this.bar;
    g.clear();
    g.fillStyle(COLOR.track, 0.6);
    g.fillRoundedRect(BAR.x, BAR.y, BAR.w, BAR.h, BAR.h / 2);
    const w = BAR.w * fill;
    if (w >= 2) {
      g.fillStyle(full ? MEANING.goal.fill : MEANING.progress.fill, 1);
      g.fillRoundedRect(BAR.x, BAR.y, w, BAR.h, Math.min(BAR.h / 2, w / 2));
    }
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(BAR.x, BAR.y, BAR.w, BAR.h, BAR.h / 2);
    this.barLabel.setText(full ? `FULL · ${formatHours(d.capSeconds)}` : `${formatTimeMinutes(filledSeconds)} / ${formatHours(d.capSeconds)}`);
  }

  /** Ends the count-up (naturally or skipped by a tap): final values, FULL stamp, details, Collect pulse. */
  private finishCount(): void {
    if (this.finished || !this.root) return;
    this.finished = true;
    this.counting = false;
    const s = this.scene;
    s.tweens.killTweensOf(this.counter);
    this.counter.v = 1;
    this.drawProgress(1);
    if (this.data!.full && !this.wasFull) {
      this.stamp.setVisible(true);
      s.tweens.add({ targets: this.stamp, scale: { from: 1.6, to: 1 }, duration: T.pop, ease: "Back.out" });
      playSfx("sfx.depositFull", s.time.now);
      const flash = s.add.rectangle(BAR.x + OX, BAR.y + OY, BAR.w, BAR.h, COLOR.white, 0.8).setOrigin(0);
      (this.bar.parentContainer as Phaser.GameObjects.Container).add(flash);
      s.tweens.add({ targets: flash, alpha: 0, duration: T.flash, onComplete: () => flash.destroy() });
    }
    s.tweens.add({ targets: this.details, alpha: 1, delay: Math.max(0, DETAILS_MS - COUNT_START_MS - T.depositCount), duration: 200 });
    this.collect.pulse();
    this.timers.push(s.time.addEvent({ delay: PULSE_EVERY_MS, loop: true, callback: () => this.collect.pulse(1.04, 400) }));
  }

  private onBackgroundTap(): void {
    // The first tap only skips the count-up, so the player sees the number before collecting.
    if (!this.finished) this.finishCount();
    else this.doCollect(false);
  }

  private doCollect(thenUpgrade: boolean): void {
    if (!this.root) return;
    // The upgrade row is still hidden during the count-up: a tap there only skips, like the backdrop.
    if (thenUpgrade && !this.finished) {
      this.finishCount();
      return;
    }
    const from = { x: this.amountText.x - OX, y: AMOUNT_Y };
    this.close();
    if (thenUpgrade) this.cb.onBiggerDeposit(from);
    else this.cb.onCollect(from);
  }

  /** Stops the count-up and the timers (shared by close and the rebuild in show). */
  private stop(): void {
    this.root = null;
    this.counting = false;
    for (const t of this.timers) t.remove(false);
    this.timers = [];
    this.scene.tweens.killTweensOf(this.counter);
  }

  /** Removes the open modal at once, without collecting (show() rebuilds it right after). */
  private destroyNow(): void {
    const root = this.root;
    if (!root) return;
    this.stop();
    const box = root.list[1] as Phaser.GameObjects.Container;
    this.scene.tweens.killTweensOf([root, box, ...root.list, this.jar, this.stamp, this.details]);
    root.destroy();
  }

  private close(): void {
    const root = this.root;
    if (!root) return;
    this.stop();
    // The box shrinks and fades (200 ms); taps during the fade do nothing (root is already null).
    this.scene.tweens.add({ targets: root, alpha: 0, duration: 200, onComplete: () => root.destroy() });
    const box = root.list[1] as Phaser.GameObjects.Container;
    this.scene.tweens.add({ targets: box, scale: 0.9, duration: 200 });
  }
}
