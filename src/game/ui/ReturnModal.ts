/**
 * "Welcome back" return modal (docs/ui/deposit-and-return.md §3; with raid news docs/ui/defending.md §2; the M8 ad button is not
 * drawn). Shown after 30 minutes or more away with money in the deposit, and for raid news even with an empty deposit (then "OK").
 * With news the box grows upward: a compact deposit block, then the theft card, the blocked row and the rest line, each with its
 * button (Fix, Revenge, rest), which collects first. The M10 animations of the raider (§2.6) are not here yet.
 * There is no close button: every way out collects (M2.md §7 decision 3). A return while it is open
 * rebuilds it with the new data, so the amount shown always equals what Collect pays; it then counts on
 * from the amount on screen, without the opening pop and sound (§11.1 #6).
 */
import * as Phaser from "phaser";
import { NOTHING_IN_DEPOSIT, RESTED_LINE, TOO_LATE_FOR_REVENGE, awayLine, type FixButtonTexts, type RaidNewsTexts, type RevengeButtonTexts } from "../defenseTexts";
import { formatHours, formatMoney, formatTimeMinutes } from "../format";
import { playSfx } from "../sound";
import { Button } from "./Button";
import { drawFace } from "./raidFace";
import { drawShield } from "./ShieldChip";
import { COLOR, CSS, DEPTH, FONT, H, JAR_MIN_FILL, MEANING, T, W, addText, drawCoin, drawJar, fitWidth, getLook, styleText, type ColorPair } from "./theme";

const BOX = { x: 60, y: 300, w: 600, h: 700 };
/** Where everything of the deposit goes: the M2 layout, or the compact block of the news layout (layout()). */
interface Layout {
  box: { y: number; h: number };
  titleY: number;
  awayY: number;
  jar: { cx: number; cy: number; w: number; h: number };
  amountX: number;
  amountY: number;
  subY: number;
  bar: { x: number; y: number; w: number; h: number };
  /** The "Deposit full" note; null in the news layout (no room, the bar says FULL). */
  noteY: number | null;
  /** News layout: where the blocks go (screen y of their tops). */
  theftY: number | null;
  blockedY: number | null;
  restY: number | null;
  /** The deposit is empty: one line instead of the jar, amount and bar. */
  emptyY: number | null;
}
const CLASSIC: Layout = {
  box: { y: BOX.y, h: BOX.h },
  titleY: 340,
  awayY: 384,
  jar: { cx: 360, cy: 490, w: 160, h: 140 },
  amountX: W / 2 + 32,
  amountY: 600,
  subY: 650,
  bar: { x: 120, y: 680, w: 480, h: 32 },
  noteY: 744,
  theftY: null,
  blockedY: null,
  restY: null,
  emptyY: null,
};
/** The news layout's blocks (defending.md §2.4), stacked upward from here with a gap. */
const STACK_BOTTOM = 776;
const GAP = 16;
const HEADER_H = 104;
const DEPOSIT_H = 168;
const EMPTY_H = 48;
const THEFT = { x: 84, w: 552, h: 232 };
const BLOCKED_H = 72;
const REST_H = 56;
const CARD_BUTTON = { y: 120, w: 252, h: 96 };
const COLLECT = { x: 96, y: 800, w: 528, h: 96 };
const NUDGE = { x: 128, y: 920, w: 464, h: 64 };
const COUNT_START_MS = 250;
const DETAILS_MS = 1050;
const TICK_MS = 60;
/** Shorter losses aren't mentioned: "4 s not stored" reads like a complaint about nothing. */
const NOT_STORED_MIN_S = 60;
const PULSE_EVERY_MS = 1200;
/** The box's children are positioned relative to its center: screen x + OX, screen y + oy (per layout). */
const OX = -W / 2;

/** The raid news part of "Welcome back"; the screen texts come from defenseTexts.ts. */
export interface ReturnNews {
  texts: RaidNewsTexts;
  /** The Fix button on the theft card (coins and deposit counted), or null without damage. */
  fix: FixButtonTexts | null;
  /** The Revenge button on the theft card, or null when revenge on it is over. */
  revenge: RevengeButtonTexts | null;
  /** Revenge on the theft ran out: TOO_LATE_FOR_REVENGE in the button's place. */
  revengeLate: boolean;
  /** "Rested! Time for a raid". */
  rested: boolean;
}

/** Where the blocks of the news layout go: from the bottom up, so the buttons stay near the thumb. */
export function newsLayout(news: ReturnNews, emptyDeposit: boolean): Layout {
  let y = STACK_BOTTOM;
  const place = (h: number) => {
    y -= h;
    const top = y;
    y -= GAP;
    return top;
  };
  const restY = news.rested ? place(REST_H) : null;
  const blockedY = news.texts.blocked ? place(BLOCKED_H) : null;
  const theftY = news.texts.theft ? place(THEFT.h) : null;
  const depositY = place(emptyDeposit ? EMPTY_H : DEPOSIT_H);
  const headerY = place(HEADER_H);
  const boxY = headerY - 8;
  return {
    box: { y: boxY, h: 1000 - boxY },
    titleY: headerY + 36,
    awayY: headerY + 80,
    jar: { cx: 140, cy: depositY + 36, w: 64, h: 72 },
    amountX: W / 2 + 40,
    amountY: depositY + 36,
    subY: depositY + 96,
    bar: { x: 120, y: depositY + 120, w: 480, h: 32 },
    noteY: null,
    theftY,
    blockedY,
    restY,
    emptyY: emptyDeposit ? depositY + EMPTY_H / 2 : null,
  };
}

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
  /** Raids while away, not seen yet (defending.md §2); null: the M2 layout. */
  news: ReturnNews | null;
}

export interface ReturnModalCallbacks {
  /** Collect; `from` is where the coin burst starts (the amount). */
  onCollect(from: { x: number; y: number }): void;
  /** Collect, then open the Deposit sheet. */
  onBiggerDeposit(from: { x: number; y: number }): void;
  /** Collect, then fix the damaged line. */
  onFix(from: { x: number; y: number }): void;
  /** Fix was tapped without the coins (the modal stays). */
  onFixRefused(): void;
  /** Collect, then open the revenge sheet for this raid log entry. */
  onRevenge(from: { x: number; y: number }, entryId: number): void;
  /** Revenge was tapped but can't start (the modal stays). */
  onRevengeRefused(entryId: number): void;
  /** Collect, then open the raid sheet ("Rested! Time for a raid"). */
  onRested(from: { x: number; y: number }): void;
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
  private layout: Layout = CLASSIC;
  /** Screen y + oy = box-local y. */
  private oy = 0;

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
    this.layout = data.news === null ? CLASSIC : newsLayout(data.news, data.amount <= 0);
    const L = this.layout;
    this.oy = -(L.box.y + L.box.h / 2);
    this.counting = false;
    this.finished = false;
    this.counter.v = 0;
    const s = this.scene;
    const root = s.add.container(0, 0).setDepth(DEPTH.modal);
    this.root = root;

    const dim = s.add.rectangle(0, 0, W, H, COLOR.shadow, 0.6).setOrigin(0).setInteractive();
    dim.on("pointerup", () => this.onBackgroundTap());
    const boxH = L.box.h;
    const box = s.add.container(W / 2, L.box.y + boxH / 2);
    const panel = s.add.graphics();
    panel.fillStyle(COLOR.shadow, 0.35);
    panel.fillRoundedRect(-BOX.w / 2, -boxH / 2 + 6, BOX.w, boxH, 20);
    panel.fillStyle(getLook().panel, 1);
    panel.fillRoundedRect(-BOX.w / 2, -boxH / 2, BOX.w, boxH, 20);
    panel.lineStyle(4, COLOR.outline, 1);
    panel.strokeRoundedRect(-BOX.w / 2, -boxH / 2, BOX.w, boxH, 20);
    // Taps on the box behave like backdrop taps (skip the count-up, then collect).
    const boxZone = s.add.zone(-BOX.w / 2, -boxH / 2, BOX.w, boxH).setOrigin(0).setInteractive();
    boxZone.on("pointerup", () => this.onBackgroundTap());
    box.add([panel, boxZone]);

    const ox = OX;
    const oy = this.oy;
    const title = addText(s, W / 2 + ox, L.titleY + oy, "WELCOME BACK!", FONT.title, CSS.white, true).setOrigin(0.5);
    // No time-away line for a reload (QA M6 §2.3).
    const away = addText(s, W / 2 + ox, L.awayY + oy, awayLine(data.awaySeconds) ?? "", FONT.body, CSS.lightMuted).setOrigin(0.5);
    this.jar = s.add.graphics().setPosition(ox, oy);
    const news = data.news !== null;
    this.stamp = s.add.container(L.jar.cx + 96 + ox, L.jar.cy - 40 + oy).setAngle(-8).setVisible(this.wasFull && !news);
    const stampBg = s.add.graphics();
    stampBg.fillStyle(MEANING.goal.fill, 1);
    stampBg.fillRoundedRect(-60, -26, 120, 52, 10);
    stampBg.lineStyle(4, COLOR.outline, 1);
    stampBg.strokeRoundedRect(-60, -26, 120, 52, 10);
    this.stamp.add([stampBg, addText(s, 0, 0, "FULL", FONT.button, CSS.white, true).setOrigin(0.5)]);

    this.amountText = addText(s, L.amountX + ox, L.amountY + oy, "$0", FONT.hero, CSS.coin, true).setOrigin(0.5);
    this.amountCoin = s.add.graphics();
    const earnedByText = data.news?.texts.leftAfterRaid ? data.news.texts.leftAfterRaid : data.byMechanics ? "earned by your mechanics" : "earned while you were away";
    const earnedBy = addText(s, W / 2 + ox, L.subY + oy, earnedByText, FONT.small, CSS.lightMuted).setOrigin(0.5);
    this.bar = s.add.graphics().setPosition(ox, oy);
    this.barLabel = addText(s, L.bar.x + L.bar.w / 2 + ox, L.bar.y + L.bar.h / 2 + oy, "", FONT.small, CSS.white, true).setOrigin(0.5);
    const deposit = [this.jar, this.stamp, this.amountCoin, this.amountText, earnedBy, this.bar, this.barLabel];
    if (L.emptyY !== null) {
      // Nothing in the deposit: one line instead.
      for (const part of deposit) part.setVisible(false);
      deposit.push(addText(s, W / 2 + ox, L.emptyY + oy, NOTHING_IN_DEPOSIT, FONT.body, CSS.lightMuted).setOrigin(0.5));
    }

    // Shown after the count-up: the note line (full only) and the upgrade row.
    this.details = s.add.container(0, 0).setAlpha(0);
    if (data.full && L.noteY !== null) {
      const note =
        data.notStoredSeconds >= NOT_STORED_MIN_S
          ? `Deposit full after ${formatHours(data.capSeconds)} · ${formatTimeMinutes(data.notStoredSeconds)} not stored`
          : `Deposit full after ${formatHours(data.capSeconds)}`;
      this.details.add(addText(s, W / 2 + ox, L.noteY + oy, note, FONT.small, CSS.white, true).setOrigin(0.5));
    }
    if (L.emptyY === null) this.details.add(this.upgradeRow(data, ox, oy));

    this.collect = new Button(s, COLLECT.x + ox, COLLECT.y + oy, COLLECT.w, COLLECT.h, { onPress: () => this.doCollect(false) });
    this.collect.setLook({ colors: MEANING.buy, progress: null });
    if (L.emptyY !== null) {
      this.collect.face.add(addText(s, COLLECT.w / 2, COLLECT.h / 2, "OK", FONT.button, CSS.white, true).setOrigin(0.5));
    } else {
      const label = addText(s, COLLECT.w / 2 - 20, COLLECT.h / 2, "COLLECT", FONT.button, CSS.white, true).setOrigin(1, 0.5);
      const coinG = s.add.graphics();
      drawCoin(coinG, COLLECT.w / 2 + 20, COLLECT.h / 2, 36);
      const price = addText(s, COLLECT.w / 2 + 44, COLLECT.h / 2, formatMoney(data.amount, "down"), FONT.button, CSS.white, true).setOrigin(0, 0.5);
      this.collect.face.add([label, coinG, price]);
    }
    const newsParts = data.news === null ? [] : this.newsParts(data.news, ox, oy);

    box.add([title, away, ...deposit, ...newsParts, this.details, this.collect]);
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

  /** "Too late for revenge" in the REVENGE button's place (UI check, finding 2): muted, outlined, not tappable. */
  private lateChip(x: number): Phaser.GameObjects.Container {
    const s = this.scene;
    const chip = s.add.container(x, CARD_BUTTON.y);
    const g = s.add.graphics();
    g.fillStyle(COLOR.cardDim, 1);
    g.fillRoundedRect(0, 0, CARD_BUTTON.w, CARD_BUTTON.h, 16);
    g.lineStyle(3, COLOR.outline, 0.5);
    g.strokeRoundedRect(0, 0, CARD_BUTTON.w, CARD_BUTTON.h, 16);
    const text = addText(s, CARD_BUTTON.w / 2, CARD_BUTTON.h / 2, TOO_LATE_FOR_REVENGE, FONT.small, CSS.textMuted).setOrigin(0.5);
    fitWidth(text, CARD_BUTTON.w - 24);
    chip.add([g, text]);
    return chip;
  }

  /** The theft card, the blocked row and the rest line (defending.md §2.5). Their buttons act at once and collect first. */
  private newsParts(news: ReturnNews, ox: number, oy: number): Phaser.GameObjects.GameObject[] {
    const s = this.scene;
    const L = this.layout;
    const parts: Phaser.GameObjects.GameObject[] = [];
    const x0 = THEFT.x + ox;
    const theft = news.texts.theft;
    if (theft && L.theftY !== null) {
      const y0 = L.theftY + oy;
      const card = s.add.container(x0, y0);
      const g = s.add.graphics();
      g.fillStyle(COLOR.card, 1);
      g.fillRoundedRect(0, 0, THEFT.w, THEFT.h, 20);
      g.fillStyle(MEANING.danger.fill, 1);
      g.fillRoundedRect(0, 0, 12, THEFT.h, { tl: 20, bl: 20, tr: 0, br: 0 });
      g.lineStyle(4, COLOR.outline, 1);
      g.strokeRoundedRect(0, 0, THEFT.w, THEFT.h, 20);
      const face = s.add.graphics({ x: 28 + 48, y: 16 + 48 }).setScale(96 / 112);
      drawFace(face, theft.raiderId, "found");
      const lines = [
        addText(s, 140, 32, theft.line1, FONT.body, CSS.textDark).setOrigin(0, 0.5),
        addText(s, 140, 66, theft.line2, FONT.body, CSS.textDark).setOrigin(0, 0.5),
        addText(s, 140, 98, theft.line3, FONT.small, CSS.textMuted).setOrigin(0, 0.5),
      ];
      for (const line of lines) fitWidth(line, 396);
      card.add([g, face, ...lines]);
      const buttons: { kind: "fix" | "revenge"; x: number; look: { line1: string; line2: string; on: boolean; progress: number; colors: ColorPair }; press: () => void }[] = [];
      if (news.fix) {
        const fix = news.fix;
        buttons.push({
          kind: "fix",
          x: 16,
          look: { line1: fix.line1, line2: fix.price, on: fix.canPay, progress: fix.progress, colors: MEANING.buy },
          press: () => {
            if (fix.canPay) this.doAfterCollect((from) => this.cb.onFix(from));
            else {
              playSfx("sfx.nope", s.time.now);
              fixButton?.nope();
              this.cb.onFixRefused();
            }
          },
        });
      }
      if (news.revenge) {
        const revenge = news.revenge;
        buttons.push({
          kind: "revenge",
          x: 284,
          look: { line1: revenge.line1, line2: revenge.line2, on: revenge.canStart, progress: revenge.progress, colors: MEANING.revenge },
          press: () => {
            if (revenge.canStart) this.doAfterCollect((from) => this.cb.onRevenge(from, theft.entryId));
            else {
              playSfx("sfx.nope", s.time.now);
              revengeButton?.nope();
              this.cb.onRevengeRefused(theft.entryId);
            }
          },
        });
      }
      if (news.revengeLate && !news.revenge) card.add(this.lateChip(284));
      let fixButton: Button | null = null;
      let revengeButton: Button | null = null;
      for (const b of buttons) {
        const button = new Button(s, b.x, CARD_BUTTON.y, CARD_BUTTON.w, CARD_BUTTON.h, { onPress: b.press });
        button.setLook({ colors: b.look.on ? b.look.colors : MEANING.disabled, progress: b.look.on ? null : b.look.progress });
        const t1 = addText(s, CARD_BUTTON.w / 2, 30, b.look.line1, FONT.button, CSS.white, true).setOrigin(0.5);
        const t2 = addText(s, CARD_BUTTON.w / 2, 68, b.look.line2, FONT.small, CSS.white, true).setOrigin(0.5);
        for (const t of [t1, t2]) {
          styleText(t, b.look.on ? CSS.white : CSS.textDark, b.look.on ? FONT.small.stroke : 0);
          fitWidth(t, CARD_BUTTON.w - 24);
        }
        button.face.add([t1, t2]);
        card.add(button);
        if (b.kind === "fix") fixButton = button;
        else revengeButton = button;
      }
      parts.push(card);
    }
    const blocked = news.texts.blocked;
    if (blocked && L.blockedY !== null) {
      const y0 = L.blockedY + oy;
      const g = s.add.graphics();
      g.fillStyle(MEANING.shield.fill, 1);
      g.fillRoundedRect(x0, y0, THEFT.w, BLOCKED_H, 20);
      g.lineStyle(4, COLOR.outline, 1);
      g.strokeRoundedRect(x0, y0, THEFT.w, BLOCKED_H, 20);
      drawShield(g, x0 + 40, y0 + BLOCKED_H / 2, 40, 46, true);
      const text = addText(s, x0 + 80, y0 + BLOCKED_H / 2, blocked.text, FONT.body, CSS.white, true).setOrigin(0, 0.5);
      fitWidth(text, THEFT.w - 80 - 120);
      const pips = s.add.graphics();
      for (let i = 0; i < blocked.maxShields; i++) {
        const cx = x0 + THEFT.w - 28 - (blocked.maxShields - 1 - i) * 32;
        drawShield(pips, cx, y0 + BLOCKED_H / 2, 24, 28, i < blocked.shieldsLeft);
      }
      parts.push(g, text, pips);
    }
    if (news.rested && L.restY !== null) {
      const y0 = L.restY + oy;
      const g = s.add.graphics();
      g.lineStyle(3, MEANING.energy.fill, 1);
      g.strokeRoundedRect(x0, y0, THEFT.w, REST_H, REST_H / 2);
      g.fillStyle(MEANING.energy.fill, 1);
      g.fillCircle(x0 + 36, y0 + REST_H / 2, 20);
      const zz = addText(s, x0 + 36, y0 + REST_H / 2, "Zz", FONT.tiny, CSS.textDark).setOrigin(0.5);
      const text = addText(s, x0 + 72, y0 + REST_H / 2, RESTED_LINE, FONT.body, CSS.white, true).setOrigin(0, 0.5);
      const chevron = addText(s, x0 + THEFT.w - 28, y0 + REST_H / 2, "›", FONT.title, CSS.white, true).setOrigin(0.5);
      const zone = s.add.zone(x0, y0 - 8, THEFT.w, REST_H + 16).setOrigin(0).setInteractive();
      zone.on("pointerup", () => this.doAfterCollect((from) => this.cb.onRested(from)));
      parts.push(g, zz, text, chevron, zone);
    }
    return parts;
  }

  /** A news button: the modal closes and collects (every way out collects), then the button's action. */
  private doAfterCollect(action: (from: { x: number; y: number }) => void): void {
    if (!this.root) return;
    const from = { x: this.amountText.x - OX, y: this.layout.amountY };
    this.close();
    action(from);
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
    const L = this.layout;
    const BAR = L.bar;
    this.amountText.setText(formatMoney(amount, "down"));
    // The news layout's amount shares its row with the jar.
    if (this.data!.news !== null) fitWidth(this.amountText, 300);
    this.amountCoin.clear();
    drawCoin(this.amountCoin, this.amountText.x - this.amountText.displayWidth / 2 - 40, L.amountY + this.oy, this.data!.news !== null ? 44 : 56);
    this.jar.clear();
    // Any deposit > 0 shows at least JAR_MIN_FILL once the count-up starts (deposit-and-return.md §11 #6).
    drawJar(this.jar, L.jar.cx, L.jar.cy, L.jar.w, L.jar.h, amount > 0 ? Math.max(JAR_MIN_FILL, fill) : fill, full);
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
    if (this.data!.full && !this.wasFull && this.data!.news === null) {
      this.stamp.setVisible(true);
      s.tweens.add({ targets: this.stamp, scale: { from: 1.6, to: 1 }, duration: T.pop, ease: "Back.out" });
      playSfx("sfx.depositFull", s.time.now);
      const { bar } = this.layout;
      const flash = s.add.rectangle(bar.x + OX, bar.y + this.oy, bar.w, bar.h, COLOR.white, 0.8).setOrigin(0);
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
    const from = { x: this.amountText.x - OX, y: this.layout.amountY };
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
