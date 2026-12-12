/**
 * The raid sheet (docs/milestones/M5a.md §5), with three pages: the levels, the nine safes of a running raid, and its end
 * with everything that was in the safes. Closing it never ends a raid: the RAID button goes on with it. M5b makes it a show.
 */
import * as Phaser from "phaser";
import type { RaidLevelTexts, RunningRaidTexts, RaidEndTexts, SafeText } from "../raidTexts";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { drawBattery, drawWheel } from "./raidArt";
import { COLOR, CSS, FONT, MEANING, W, addText, fitWidth, styleText, type ColorPair } from "./theme";

const TOP = 400;
const ROW = { x: 24, y: 112, w: 672, h: 216, gap: 24 };
const GO = { x: 488, y: 56, w: 160, h: 104 };
const SAFE = { x: 36, y: 112, w: 200, h: 148, gap: 24 };
const COLUMNS = 3;
const MAIN = { x: 72, y: 732, w: 576, h: 84 };
/** The pages have their buttons in the same places: a quick second tap must not press on the next page. A player who taps on and on must pause this long. */
const PAGE_GUARD_MS = 500;
const NOT_TAKEN_ALPHA = 0.5;

const SAFE_LOOK: Record<SafeText["kind"], { colors: ColorPair; dark: boolean }> = {
  coins: { colors: MEANING.coin, dark: true },
  energy: { colors: MEANING.energy, dark: true },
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
  energy: Phaser.GameObjects.Text;
}

interface SafeBox {
  button: Button;
  wheel: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  key: string;
}

export class RaidSheet {
  private readonly sheet: BottomSheet;
  private readonly rows: LevelRow[];
  private readonly safes: SafeBox[];
  private readonly loot: Phaser.GameObjects.Text;
  private readonly note: Phaser.GameObjects.Text;
  private readonly main: Button;
  private readonly mainText: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private page: Page | null = null;
  private guardUntil = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    size: { levels: number; safes: number },
    private readonly cb: {
      onStart(level: number): void;
      onSafe(position: number): void;
      onStop(): void;
      /** The player has seen the end. */
      onDone(): void;
      onClose(): void;
    },
  ) {
    this.sheet = new BottomSheet(scene, TOP, "", () => this.cb.onClose());
    this.rows = Array.from({ length: size.levels }, (_, i) => this.buildRow(i));
    this.safes = Array.from({ length: size.safes }, (_, i) => this.buildSafe(i));
    this.loot = addText(scene, W / 2, 646, "", FONT.cardTitle, CSS.textDark).setOrigin(0.5);
    this.note = addText(scene, W / 2, 694, "", FONT.body, CSS.textMuted).setOrigin(0.5);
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
    this.hint = addText(scene, W / 2, 774, "Pick a safe!", FONT.cardTitle, CSS.textDark).setOrigin(0.5);
    this.sheet.content.add([...this.rows.map((r) => r.root), ...this.safes.map((s) => s.button), this.loot, this.note, this.main, this.hint]);
  }

  private buildRow(i: number): LevelRow {
    const s = this.scene;
    const root = s.add.container(ROW.x, ROW.y + i * (ROW.h + ROW.gap));
    const bg = s.add.graphics();
    bg.fillStyle(COLOR.white, 1);
    bg.fillRoundedRect(0, 0, ROW.w, ROW.h, 20);
    bg.lineStyle(3, COLOR.outline, 1);
    bg.strokeRoundedRect(0, 0, ROW.w, ROW.h, 20);
    const name = addText(s, 24, 18, "", FONT.title, CSS.textDark);
    const alarms = addText(s, 24, 74, "", FONT.body, CSS.textDark);
    const money = addText(s, 24, 120, "", FONT.body, CSS.textDark);
    const others = addText(s, 24, 160, "", FONT.small, CSS.textMuted);
    const go = new Button(s, GO.x, GO.y, GO.w, GO.h, {
      onPress: () => {
        if (!this.ignoresTaps()) this.cb.onStart(i);
      },
    });
    const icon = s.add.graphics();
    drawBattery(icon, GO.w / 2 - 22, 72, 0.9);
    const energy = addText(s, GO.w / 2 + 10, 72, "", FONT.button, CSS.white, true).setOrigin(0, 0.5);
    const goText = addText(s, GO.w / 2, 30, "RAID", FONT.button, CSS.white, true).setOrigin(0.5);
    go.face.add([goText, icon, energy]);
    root.add([bg, name, alarms, money, others, go]);
    return { root, name, alarms, money, others, go, goText, energy };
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
    const wheel = s.add.graphics();
    drawWheel(wheel, SAFE.w / 2, SAFE.h / 2, 28);
    const label = addText(s, SAFE.w / 2, SAFE.h / 2, "", FONT.button, CSS.textDark).setOrigin(0.5);
    button.face.add([wheel, label]);
    return { button, wheel, label, key: "" };
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  /** The end of a raid stays until the player has seen it. */
  get showsEnd(): boolean {
    return this.isOpen && this.page === "end";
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
    if (early) this.guardUntil = now + PAGE_GUARD_MS;
    return !this.isOpen || early;
  }

  private turnTo(page: Page): void {
    if (page === this.page) return;
    this.page = page;
    this.guardUntil = this.scene.time.now + PAGE_GUARD_MS;
    for (const { root } of this.rows) root.setVisible(page === "levels");
    for (const { button } of this.safes) button.setVisible(page !== "levels");
    for (const text of [this.loot, this.note]) text.setVisible(page !== "levels");
    this.main.setVisible(page === "end");
    this.hint.setVisible(false);
  }

  private head(title: string, note: string): void {
    this.sheet.title.setText(title);
    fitWidth(this.sheet.title, 560);
    this.sheet.subtitle.setText(note);
  }

  showLevels(levels: RaidLevelTexts[], note: string): void {
    this.turnTo("levels");
    this.head("Choose a raid", note);
    levels.forEach((t, i) => {
      const row = this.rows[i]!;
      row.name.setText(t.name);
      row.alarms.setText(t.alarms);
      if (row.alarms.style.color !== (t.risky ? CSS.danger : CSS.safe)) row.alarms.setColor(t.risky ? CSS.danger : CSS.safe);
      row.money.setText(t.money);
      row.others.setText(t.others);
      for (const text of [row.money, row.others, row.alarms]) fitWidth(text, GO.x - 40);
      row.energy.setText(t.energy);
      row.go.setLook({ colors: t.canStart ? MEANING.buy : MEANING.disabled, progress: null });
      for (const text of [row.goText, row.energy]) styleText(text, t.canStart ? CSS.white : CSS.textDark, t.canStart ? FONT.button.stroke : 0);
    });
  }

  nope(level: number): void {
    this.rows[level]!.go.nope();
  }

  showRunning(texts: RunningRaidTexts, safes: (SafeText | null)[]): void {
    this.turnTo("running");
    this.head(texts.title, texts.note);
    safes.forEach((safe, i) => this.drawSafe(i, safe, true));
    this.setLines(texts.loot, texts.risk, texts.risky ? CSS.danger : CSS.safe);
    this.main.setVisible(texts.stop !== null);
    this.hint.setVisible(texts.stop === null);
    if (texts.stop !== null) this.setMain(texts.stop);
  }

  /** `taken`: the positions the player opened; the others are shown faded. */
  showEnd(texts: RaidEndTexts, title: string, safes: SafeText[], taken: number[]): void {
    this.turnTo("end");
    this.head(title, "The raid is over");
    safes.forEach((safe, i) => this.drawSafe(i, safe, taken.includes(i)));
    this.setLines(texts.headline, texts.note, CSS.textMuted);
    this.setMain("OK");
  }

  /** The middle of a safe, or of the loot line. */
  center(position: number | null): { x: number; y: number } {
    if (position === null) return { x: W / 2, y: TOP + this.loot.y };
    const { button } = this.safes[position]!;
    return { x: button.x + SAFE.w / 2, y: TOP + button.y + SAFE.h / 2 };
  }

  pulse(position: number): void {
    this.safes[position]!.button.pulse(1.1, 260);
  }

  shake(position: number): void {
    this.safes[position]!.button.nope();
  }

  private setLines(loot: string, note: string, noteColor: string): void {
    this.loot.setText(loot);
    this.note.setText(note);
    if (this.note.style.color !== noteColor) this.note.setColor(noteColor);
    fitWidth(this.loot, W - 64);
    fitWidth(this.note, W - 64);
  }

  private setMain(text: string): void {
    this.mainText.setText(text);
    fitWidth(this.mainText, MAIN.w - 32);
  }

  private drawSafe(i: number, safe: SafeText | null, full: boolean): void {
    const box = this.safes[i]!;
    const key = safe === null ? "closed" : `${safe.kind}|${safe.text}|${full}`;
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
