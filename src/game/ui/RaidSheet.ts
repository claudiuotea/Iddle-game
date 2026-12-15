/**
 * The raid sheet (docs/milestones/M5a.md §5, docs/ui/raid-stake-and-rest.md), with three pages: the levels (with the bag size
 * choice, or the rest panel while resting), the nine safes of a running raid, and its end with everything that was in the safes.
 * Closing it never ends a raid: the RAID button goes on with it. An opening safe is only a show: its content is already decided,
 * paid and saved, and the show takes equally long for every content.
 */
import * as Phaser from "phaser";
import type { RaidLevelTexts, RunningRaidTexts, RaidEndTexts, RestTexts, SafeText, StakeTexts } from "../raidTexts";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import type { RaidMoment } from "../raidCast";
import { RaidStage } from "./RaidStage";
import { drawBattery, drawWheel } from "./raidArt";
import { COLOR, CSS, FONT, H, MEANING, T, W, addText, fitWidth, styleText, type ColorPair } from "./theme";

const TOP = 264;
const ROW = { x: 24, y: 296, w: 672, h: 216, gap: 20 };
const GO = { x: 472, y: 52, w: 176, h: 112 };
/** The bag sizes (raid-stake-and-rest.md §2.2). */
const STAKE = { x: 24, y: 136, w: 208, h: 96, gap: 24, labelY: 108, noteY: 248 };
/** The rest panel takes the place of the bag sizes and their note. */
const REST = { x: 24, y: 108, w: 672, h: 168, barX: 128, barY: 100, barW: 520, barH: 24 };
/** The Revenge button in the title row while a revenge is open (the raid log screen is dropped, M7 §9; docs/ui/daily.md §3.1 place). */
const REVENGE = { x: 376, y: 12, w: 224, h: 80, titleW: 320 };
/** Rows behind the rest panel are visible but faded. */
const RESTING_ALPHA = 0.6;
/** Energy-colored text on cream. */
const ENERGY_TEXT = "#16919A";
const SAFE = { x: 36, y: 248, w: 200, h: 140, gap: 20 };
const COLUMNS = 3;
const LOOT_Y = 752;
const NOTE_Y = 806;
const REST_LINE_Y = 846;
const PILE_X = 96;
const MAIN = { x: 72, y: 852, w: 576, h: 96 };
/** On the end page the OK button moves down to make room for the rest line. */
const END_MAIN_Y = 884;
/** The pages have their buttons in the same places: a quick second tap must not press on the next page. A player who taps on and on must pause this long. */
const PAGE_GUARD_MS = 500;
/** After an opening: a tap that was meant to skip it must not open the next safe. */
const SKIP_GUARD_MS = 200;
/** An opening: the wheel turns, the door closes to a line and opens again as its content. */
export const OPENING_MS = 900;
const WHEEL_SHARE = 0.65;
const DOOR_SHARE = 0.17;
const WHEEL_TURNS = 1.5;
const POP = { find: 1.06, jackpot: 1.2 };
const NOT_TAKEN_ALPHA = 0.5;

const SAFE_LOOK: Record<SafeText["kind"], { colors: ColorPair; dark: boolean }> = {
  coins: { colors: MEANING.coin, dark: true },
  energy: { colors: MEANING.energy, dark: true },
  shield: { colors: MEANING.shield, dark: true },
  empty: { colors: MEANING.disabled, dark: true },
  alarm: { colors: MEANING.danger, dark: false },
};

type Page = "levels" | "running" | "end";

interface LevelRow {
  root: Phaser.GameObjects.Container;
  name: Phaser.GameObjects.Text;
  alarms: Phaser.GameObjects.Text;
  money: Phaser.GameObjects.Text;
  others: Phaser.GameObjects.Text;
  go: Button;
  goText: Phaser.GameObjects.Text;
  battery: Phaser.GameObjects.Graphics;
  energy: Phaser.GameObjects.Text;
}

interface StakeBox {
  button: Button;
  name: Phaser.GameObjects.Text;
  energy: Phaser.GameObjects.Text;
  check: Phaser.GameObjects.Text;
  key: string;
}

interface RestPanel {
  root: Phaser.GameObjects.Container;
  title: Phaser.GameObjects.Text;
  left: Phaser.GameObjects.Text;
  bar: Phaser.GameObjects.Graphics;
  energy: Phaser.GameObjects.Text;
  /** The lower part of the panel, a link to an open revenge (defending.md §5.4). */
  link: Phaser.GameObjects.Zone;
}

/** What the levels page shows. */
export interface LevelsPage {
  note: string;
  levels: RaidLevelTexts[];
  stakes: StakeTexts[];
  chosen: number | null;
  stakeNote: { text: string; danger: boolean };
  /** null: no rest, the bag sizes show. */
  rest: RestTexts | null;
  /** In place of the rest panel's energy line: a link to an open revenge, or null. */
  restLink: string | null;
  /** The Revenge button in the title row: the open revenges, or null when none is open (or in revenge mode). */
  revenges: number | null;
}

interface SafeBox {
  button: Button;
  wheel: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  key: string;
}

interface Opening {
  tween: Phaser.Tweens.Tween;
  finish: () => void;
}

export class RaidSheet {
  private readonly sheet: BottomSheet;
  private readonly rows: LevelRow[];
  private readonly safes: SafeBox[];
  private readonly stakes: StakeBox[];
  private readonly stakeLabel: Phaser.GameObjects.Text;
  private readonly stakeNote: Phaser.GameObjects.Text;
  private readonly restPanel: RestPanel;
  private resting = false;
  /** The sheet is in revenge mode: other title look, revenge-red buttons. */
  private revenge = false;
  private readonly restLine: Phaser.GameObjects.Text;
  private readonly loot: Phaser.GameObjects.Text;
  private readonly note: Phaser.GameObjects.Text;
  private readonly main: Button;
  private readonly mainText: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private page: Page | null = null;
  private guardUntil = 0;
  private guardMs = PAGE_GUARD_MS;
  private opening: Opening | null = null;
  private readonly skipZone: Phaser.GameObjects.Zone;
  private readonly stage: RaidStage;
  private readonly revengeButton: Button;
  private readonly revengeCount: Phaser.GameObjects.Text;

  constructor(
    private readonly scene: Phaser.Scene,
    size: { levels: number; safes: number; stakes: number },
    private readonly cb: {
      onStart(level: number): void;
      /** A bag size was tapped (by its index). */
      onStake(index: number): void;
      onSafe(position: number): void;
      onStop(): void;
      /** The player has seen the end. */
      onDone(): void;
      onClose(): void;
      /** The revenge link in the rest panel, or the Revenge button, was tapped. */
      onRestLink(): void;
    },
  ) {
    const onClose = () => {
      // Closed in the middle of an opening: its end must not be lost.
      this.finishOpening();
      this.cb.onClose();
    };
    // A tap outside skips an opening like a tap on the sheet, otherwise the player would never see how the raid ended.
    this.sheet = new BottomSheet(scene, TOP, "", onClose, () => {
      const skipped = this.opening !== null;
      this.finishOpening();
      return !skipped;
    });
    this.stage = new RaidStage(scene, PILE_X, LOOT_Y + 14);
    this.rows = Array.from({ length: size.levels }, (_, i) => this.buildRow(i));
    this.safes = Array.from({ length: size.safes }, (_, i) => this.buildSafe(i));
    this.stakes = Array.from({ length: size.stakes }, (_, i) => this.buildStake(i));
    this.stakeLabel = addText(scene, STAKE.x, STAKE.labelY, "Bag size", FONT.small, CSS.textMuted).setOrigin(0, 0.5);
    this.stakeNote = addText(scene, STAKE.x, STAKE.noteY, "", FONT.body, CSS.textMuted);
    this.restPanel = this.buildRestPanel();
    this.loot = addText(scene, W / 2, LOOT_Y, "", FONT.cardTitle, CSS.textDark).setOrigin(0.5);
    this.note = addText(scene, W / 2, NOTE_Y, "", FONT.body, CSS.textMuted).setOrigin(0.5);
    this.restLine = addText(scene, W / 2, REST_LINE_Y, "", FONT.small, CSS.textMuted).setOrigin(0.5);
    this.main = new Button(scene, MAIN.x, MAIN.y, MAIN.w, MAIN.h, {
      onPress: () => {
        if (this.ignoresTaps()) return;
        if (this.page === "end") this.cb.onDone();
        else this.cb.onStop();
      },
    });
    this.main.setLook({ colors: MEANING.buy, progress: null });
    this.mainText = addText(scene, MAIN.w / 2, MAIN.h / 2, "", FONT.button, CSS.white, true).setOrigin(0.5);
    this.main.face.add(this.mainText);
    this.hint = addText(scene, W / 2, MAIN.y + MAIN.h / 2, "Pick a safe!", FONT.cardTitle, CSS.textDark).setOrigin(0.5);
    this.revengeButton = new Button(scene, REVENGE.x, REVENGE.y, REVENGE.w, REVENGE.h, {
      onPress: () => {
        if (this.page === "levels" && !this.ignoresTaps()) this.cb.onRestLink();
      },
    });
    this.revengeButton.setLook({ colors: MEANING.revenge, progress: null });
    const revengeText = addText(scene, REVENGE.w / 2 - 12, REVENGE.h / 2, "REVENGE", FONT.button, CSS.white, true).setOrigin(0.5);
    fitWidth(revengeText, REVENGE.w - 64);
    this.revengeCount = addText(scene, REVENGE.w - 26, REVENGE.h / 2, "", FONT.button, CSS.white, true).setOrigin(0.5);
    this.revengeButton.face.add([revengeText, this.revengeCount]);
    this.revengeButton.setVisible(false);
    this.skipZone = scene.add.zone(0, 0, W, H - TOP).setOrigin(0).setInteractive();
    this.skipZone.on("pointerdown", () => this.finishOpening());
    this.skipZone.input!.enabled = false;
    this.sheet.content.add([
      this.stage.root,
      this.stage.pile,
      ...this.rows.map((r) => r.root),
      ...this.stakes.map((s) => s.button),
      this.stakeLabel,
      this.stakeNote,
      this.restPanel.root,
      ...this.safes.map((s) => s.button),
      this.loot,
      this.note,
      this.restLine,
      this.main,
      this.hint,
      this.revengeButton,
      this.skipZone,
    ]);
  }

  private buildStake(i: number): StakeBox {
    const s = this.scene;
    const button = new Button(s, STAKE.x + i * (STAKE.w + STAKE.gap), STAKE.y, STAKE.w, STAKE.h, {
      onPress: () => {
        if (this.page === "levels" && !this.resting && !this.ignoresTaps()) this.cb.onStake(i);
      },
    });
    const name = addText(s, STAKE.w / 2, 30, "", FONT.button, CSS.textDark).setOrigin(0.5);
    const energy = addText(s, STAKE.w / 2 + 14, 68, "", FONT.small, CSS.textDark).setOrigin(0.5);
    const check = addText(s, STAKE.w - 18, 14, "✓", FONT.button, CSS.textDark).setOrigin(0.5).setVisible(false);
    const battery = s.add.graphics();
    drawBattery(battery, 30, 68, 0.6);
    button.face.add([name, battery, energy, check]);
    return { button, name, energy, check, key: "" };
  }

  private buildRestPanel(): RestPanel {
    const s = this.scene;
    const root = s.add.container(REST.x, REST.y);
    const bg = s.add.graphics();
    bg.fillStyle(COLOR.card, 1);
    bg.fillRoundedRect(0, 0, REST.w, REST.h, 20);
    bg.lineStyle(4, COLOR.outline, 1);
    bg.strokeRoundedRect(0, 0, REST.w, REST.h, 20);
    // The "Zz" badge: friendly, not red or grey. Placeholder art until M10.
    bg.fillStyle(MEANING.energy.fill, 1);
    bg.fillCircle(64, 66, 36);
    bg.lineStyle(3, COLOR.outline, 1);
    bg.strokeCircle(64, 66, 36);
    const zz = addText(s, 64, 66, "Zz", FONT.button, CSS.textDark).setOrigin(0.5);
    const title = addText(s, REST.barX, 16, "", FONT.body, CSS.textMuted);
    const left = addText(s, REST.barX, 48, "", FONT.cardTitle, CSS.textDark);
    const bar = s.add.graphics();
    const energy = addText(s, REST.barX, 134, "", FONT.small, ENERGY_TEXT);
    const link = s.add.zone(0, REST.h - 64, REST.w, 64).setOrigin(0).setInteractive();
    link.on("pointerup", () => {
      if (this.page === "levels" && !this.ignoresTaps()) this.cb.onRestLink();
    });
    link.input!.enabled = false;
    root.add([bg, zz, title, left, bar, energy, link]);
    return { root, title, left, bar, energy, link };
  }

  private buildRow(i: number): LevelRow {
    const s = this.scene;
    const root = s.add.container(ROW.x, ROW.y + i * (ROW.h + ROW.gap));
    const bg = s.add.graphics();
    bg.fillStyle(COLOR.white, 1);
    bg.fillRoundedRect(0, 0, ROW.w, ROW.h, 20);
    bg.lineStyle(3, COLOR.outline, 1);
    bg.strokeRoundedRect(0, 0, ROW.w, ROW.h, 20);
    const name = addText(s, 24, 16, "", FONT.title, CSS.textDark);
    const alarms = addText(s, 24, 72, "", FONT.body, CSS.textDark);
    const money = addText(s, 24, 116, "", FONT.body, CSS.textDark);
    const others = addText(s, 24, 164, "", FONT.small, CSS.textMuted);
    const go = new Button(s, GO.x, GO.y, GO.w, GO.h, {
      onPress: () => {
        if (!this.ignoresTaps()) this.cb.onStart(i);
      },
    });
    const battery = s.add.graphics();
    drawBattery(battery, GO.w / 2 - 22, 78, 0.9);
    const energy = addText(s, GO.w / 2 + 10, 78, "", FONT.button, CSS.white, true).setOrigin(0, 0.5);
    const goText = addText(s, GO.w / 2, 34, "RAID", FONT.button, CSS.white, true).setOrigin(0.5);
    go.face.add([goText, battery, energy]);
    root.add([bg, name, alarms, money, others, go]);
    return { root, name, alarms, money, others, go, goText, battery, energy };
  }

  private buildSafe(i: number): SafeBox {
    const s = this.scene;
    const x = SAFE.x + (i % COLUMNS) * (SAFE.w + SAFE.gap);
    const y = SAFE.y + Math.floor(i / COLUMNS) * (SAFE.h + SAFE.gap);
    const button = new Button(s, x, y, SAFE.w, SAFE.h, {
      onPress: () => {
        if (this.page === "running" && !this.ignoresTaps()) this.cb.onSafe(i);
      },
    });
    const wheel = s.add.graphics({ x: SAFE.w / 2, y: SAFE.h / 2 });
    drawWheel(wheel, 0, 0, 28);
    const label = addText(s, SAFE.w / 2, SAFE.h / 2, "", FONT.button, CSS.textDark).setOrigin(0.5);
    button.face.add([wheel, label]);
    return { button, wheel, label, key: "" };
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  /** An opening runs its course, and the end of a raid stays until the player has seen it: neither is drawn anew from the state. */
  get busy(): boolean {
    return this.isOpen && (this.page === "end" || this.opening !== null);
  }

  show(): void {
    if (this.isOpen) return;
    this.page = null;
    this.sheet.show();
  }

  close(): void {
    this.sheet.close();
  }

  private ignoresTaps(): boolean {
    const { now } = this.scene.time;
    const early = now < this.guardUntil;
    if (early) this.guardUntil = now + this.guardMs;
    return !this.isOpen || early;
  }

  private guard(ms: number): void {
    this.guardMs = ms;
    this.guardUntil = this.scene.time.now + ms;
  }

  private turnTo(page: Page): void {
    if (page === this.page) return;
    this.page = page;
    this.guard(PAGE_GUARD_MS);
    this.stage.setVisible(page !== "levels");
    for (const { root } of this.rows) root.setVisible(page === "levels");
    for (const { button } of this.safes) button.setVisible(page !== "levels");
    for (const text of [this.loot, this.note]) text.setVisible(page !== "levels");
    if (page !== "levels") {
      for (const { button } of this.stakes) button.setVisible(false);
      for (const x of [this.stakeLabel, this.stakeNote, this.restPanel.root]) x.setVisible(false);
    }
    this.restLine.setVisible(page === "end");
    if (page !== "levels") this.revengeButton.setVisible(false);
    this.main.setVisible(page === "end");
    this.main.setY(page === "end" ? END_MAIN_Y : MAIN.y);
    this.hint.setVisible(false);
  }

  private head(title: string, note: string, titleWidth = 560): void {
    this.sheet.title.setText(title);
    fitWidth(this.sheet.title, titleWidth);
    this.sheet.subtitle.setText(note);
    fitWidth(this.sheet.subtitle, titleWidth);
  }

  /**
   * Revenge mode (defending.md §5.2): the title in the soft revenge red with a heavy outline and a slight tilt (a bold, angry comic look;
   * user decision D7), and revenge-red start buttons. Art with flames or a fist comes in M10.
   */
  setRevenge(on: boolean): void {
    if (on === this.revenge) return;
    this.revenge = on;
    styleText(this.sheet.title, on ? CSS.revenge : CSS.textDark, on ? 8 : 0);
    this.sheet.title.setAngle(on ? -2 : 0);
  }

  /** The levels page; in revenge mode `title` is the revenge's ("Revenge on Rocket Rita"). */
  showLevels(page: LevelsPage, title = "Choose a raid"): void {
    this.turnTo("levels");
    const revenges = page.revenges !== null && page.revenges > 0 ? page.revenges : null;
    this.revengeButton.setVisible(revenges !== null);
    this.revengeCount.setText(revenges !== null && revenges > 1 ? String(revenges) : "›");
    this.head(title, page.note, revenges !== null ? REVENGE.titleW : 560);
    const resting = page.rest !== null;
    if (resting !== this.resting) {
      this.resting = resting;
      // The rest panel pops in; when the rest ends the bag sizes come back.
      const appearing = resting ? [this.restPanel.root] : this.stakes.map((s) => s.button);
      for (const x of appearing) this.scene.tweens.add({ targets: x, scale: { from: 0.94, to: 1 }, duration: T.pop, ease: "Back.out" });
    }
    for (const { button } of this.stakes) button.setVisible(!resting);
    this.stakeLabel.setVisible(!resting);
    this.stakeNote.setVisible(!resting);
    this.restPanel.root.setVisible(resting);
    if (page.rest) this.drawRest(page.rest, page.restLink);
    else {
      page.stakes.forEach((t, i) => this.drawStake(i, t, t.stake === page.chosen));
      this.stakeNote.setText(page.stakeNote.text);
      const color = page.stakeNote.danger ? CSS.danger : CSS.textMuted;
      if (this.stakeNote.style.color !== color) this.stakeNote.setColor(color);
      fitWidth(this.stakeNote, ROW.w);
    }
    page.levels.forEach((t, i) => {
      const row = this.rows[i]!;
      row.root.setAlpha(resting ? RESTING_ALPHA : 1);
      row.name.setText(t.name);
      row.alarms.setText(t.alarms);
      if (row.alarms.style.color !== (t.risky ? CSS.danger : CSS.safe)) row.alarms.setColor(t.risky ? CSS.danger : CSS.safe);
      row.money.setText(t.money);
      row.others.setText(t.others);
      for (const text of [row.money, row.others, row.alarms]) fitWidth(text, GO.x - 40);
      row.goText.setText(t.go);
      fitWidth(row.goText, GO.w - 20);
      row.energy.setText(t.energy);
      row.battery.setVisible(t.battery);
      row.energy.setX(t.battery ? GO.w / 2 + 10 : GO.w / 2).setOrigin(t.battery ? 0 : 0.5, 0.5);
      row.go.setLook({ colors: t.canStart ? (this.revenge ? MEANING.revenge : MEANING.buy) : MEANING.disabled, progress: null });
      for (const text of [row.goText, row.energy]) styleText(text, t.canStart ? CSS.white : CSS.textDark, t.canStart ? FONT.button.stroke : 0);
    });
  }

  private drawStake(i: number, t: StakeTexts, chosen: boolean): void {
    const box = this.stakes[i]!;
    const key = `${t.name}|${t.energy}|${t.affordable}|${t.progress.toFixed(3)}|${chosen}`;
    if (key === box.key) return;
    const wasChosen = box.check.visible;
    box.key = key;
    const colors = !t.affordable ? MEANING.disabled : chosen ? MEANING.coin : { fill: COLOR.card, edge: COLOR.cardDim };
    box.button.setLook({ colors, progress: t.affordable ? null : t.progress });
    box.name.setText(t.name);
    fitWidth(box.name, STAKE.w - (chosen ? 52 : 24));
    box.name.setX(chosen ? (STAKE.w - 28) / 2 : STAKE.w / 2);
    box.energy.setText(t.energy);
    fitWidth(box.energy, STAKE.w - 64);
    box.check.setVisible(chosen);
    if (chosen && !wasChosen) this.scene.tweens.add({ targets: box.check, scale: { from: 1.5, to: 1 }, duration: T.pop, ease: "Back.out" });
  }

  private drawRest(t: RestTexts, link: string | null): void {
    const p = this.restPanel;
    p.title.setText(t.title);
    p.left.setText(t.left);
    p.energy.setText(link ?? t.energy);
    p.link.input!.enabled = link !== null;
    fitWidth(p.energy, REST.w - REST.barX - 16);
    const g = p.bar;
    g.clear();
    g.fillStyle(COLOR.track, 1);
    g.fillRoundedRect(REST.barX, REST.barY, REST.barW, REST.barH, REST.barH / 2);
    if (t.fill > 0) {
      g.fillStyle(MEANING.progress.fill, 1);
      g.fillRoundedRect(REST.barX, REST.barY, Math.max(REST.barH, REST.barW * t.fill), REST.barH, REST.barH / 2);
    }
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(REST.barX, REST.barY, REST.barW, REST.barH, REST.barH / 2);
  }

  /** The rest is over while the sheet is open: the bar flashes before the bag sizes come back. */
  flashRest(): void {
    this.scene.tweens.add({ targets: this.restPanel.bar, alpha: { from: 0.3, to: 1 }, duration: T.flash });
  }

  nope(level: number): void {
    this.rows[level]!.go.nope();
  }

  nopeStake(index: number): void {
    this.stakes[index]!.button.nope();
  }

  /** The character, the lamp and the pile. */
  showStage(targetId: string, moment: RaidMoment, risk: number | null, pile: number): void {
    this.stage.update(targetId, moment, risk, pile);
  }

  /** The alarm: red light, and the pile is gone. */
  dropLoot(): void {
    this.stage.alarm();
  }

  /** A safe is opening. */
  get opens(): boolean {
    return this.opening !== null;
  }

  tick(timeMs: number): void {
    if (this.isOpen) this.stage.tick(timeMs);
  }

  showRunning(texts: RunningRaidTexts, safes: (SafeText | null)[]): void {
    this.turnTo("running");
    this.head(texts.title, texts.note);
    // A full bag: the closed safes are faded and can't be tapped, only the stop button is left.
    safes.forEach((safe, i) => {
      this.drawSafe(i, safe, safe !== null || !texts.bagFull);
      this.safes[i]!.button.enabledInput = !texts.bagFull;
    });
    this.setLines(texts.loot, texts.risk, texts.risky ? CSS.danger : CSS.safe);
    this.main.setVisible(texts.stop !== null);
    this.hint.setVisible(texts.stop === null);
    if (texts.stop !== null) this.setMain(texts.stop);
  }

  /** `taken`: the positions the player opened; the others are shown faded. `rest`: the line about the rest that starts now. */
  showEnd(texts: RaidEndTexts, title: string, safes: SafeText[], taken: number[], rest: string): void {
    this.turnTo("end");
    this.head(title, "The raid is over");
    safes.forEach((safe, i) => this.drawSafe(i, safe, taken.includes(i)));
    this.setLines(texts.headline, texts.note, CSS.textMuted);
    this.restLine.setText(rest);
    fitWidth(this.restLine, W - 64);
    this.setMain("OK");
  }

  /** The middle of a safe, or of the loot line. */
  center(position: number | null): { x: number; y: number } {
    if (position === null) return { x: W / 2, y: TOP + this.loot.y };
    const { button } = this.safes[position]!;
    return { x: button.x + SAFE.w / 2, y: TOP + button.y + SAFE.h / 2 };
  }

  /** Plays the opening of a safe, then calls `done`. A tap anywhere on the sheet skips to its end. */
  playOpening(position: number, safe: SafeText, jackpot: boolean, done: () => void): void {
    const { button, wheel } = this.safes[position]!;
    const { face } = button;
    const pivot = SAFE.w / 2;
    const door = (open: number) => face.setScale(Math.max(0.02, open), 1).setX(pivot * (1 - open));
    const progress = { at: 0 };
    const show = (at: number) => {
      wheel.setRotation(Phaser.Math.Easing.Cubic.InOut(Math.min(1, at / WHEEL_SHARE)) * WHEEL_TURNS * Math.PI * 2);
      const turned = (at - WHEEL_SHARE) / DOOR_SHARE;
      if (turned <= 0) return;
      if (turned >= 1) this.drawSafe(position, safe, true);
      door(turned < 1 ? 1 - turned : Math.min(1, turned - 1));
    };
    const finish = () => {
      this.opening = null;
      this.skipZone.input!.enabled = false;
      wheel.setRotation(0);
      door(1);
      this.drawSafe(position, safe, true);
      if (safe.kind === "alarm") button.nope();
      else if (safe.kind !== "empty") button.pulse(jackpot ? POP.jackpot : POP.find, 260);
      this.guard(SKIP_GUARD_MS);
      done();
    };
    const tween = this.scene.tweens.add({ targets: progress, at: 1, duration: OPENING_MS, onUpdate: () => show(progress.at), onComplete: () => this.finishOpening() });
    this.opening = { tween, finish };
    this.skipZone.input!.enabled = true;
  }

  private finishOpening(): void {
    const { opening } = this;
    if (!opening) return;
    opening.tween.stop();
    opening.finish();
  }

  private setLines(loot: string, note: string, noteColor: string): void {
    this.loot.setText(loot);
    this.note.setText(note);
    if (this.note.style.color !== noteColor) this.note.setColor(noteColor);
    fitWidth(this.loot, W - 2 * (PILE_X + 64));
    fitWidth(this.note, W - 64);
  }

  private setMain(text: string): void {
    this.mainText.setText(text);
    fitWidth(this.mainText, MAIN.w - 32);
  }

  private drawSafe(i: number, safe: SafeText | null, full: boolean): void {
    const box = this.safes[i]!;
    const key = safe === null ? `closed|${full}` : `${safe.kind}|${safe.text}|${full}`;
    if (key === box.key) return;
    box.key = key;
    const look = safe === null ? { colors: MEANING.safe, dark: false } : SAFE_LOOK[safe.kind];
    box.button.setLook({ colors: look.colors, progress: null });
    box.button.setAlpha(full ? 1 : NOT_TAKEN_ALPHA);
    box.wheel.setVisible(safe === null);
    box.label.setText(safe?.text ?? "");
    styleText(box.label, look.dark ? CSS.textDark : CSS.white, look.dark ? 0 : FONT.button.stroke);
    fitWidth(box.label, SAFE.w - 20);
  }
}
