/**
 * The raid log (docs/ui/defending.md §6.2): the shields, and the newest raids on the player with their REVENGE buttons. Up to four
 * entries, no scrolling (a scrolling list is an M10 item). No limits of raids are shown (user decision D9).
 */
import * as Phaser from "phaser";
import type { DefenseView } from "../../core/defense";
import type { RaidsView } from "../../core/raid";
import { EMPTY_LOG, LOG_ENTRIES, LOG_SUBTITLE, LOG_TITLE, logEntryTexts, logRevengeNote, logShieldTexts, revengeButtonTexts } from "../defenseTexts";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { drawFace } from "./raidFace";
import { drawShield } from "./ShieldChip";
import { COLOR, CSS, FONT, MEANING, W, addText, fitWidth, styleText } from "./theme";

const TOP = 264;
const PANEL = { x: 24, y: 108, w: 672, h: 88 };
const NOTE_Y = 212;
const ENTRY = { x: 24, y: 260, w: 672, h: 168, gap: 16 };
const GO = { x: 472, y: 28, w: 184, h: 112 };
const TEXT_X = 140;
const TEXT_W = 316;
const FACE = 96;
/** An entry whose revenge is over is faded (its texts stay readable). */
const LATE_ALPHA = 0.6;

interface Entry {
  root: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  face: Phaser.GameObjects.Graphics;
  title: Phaser.GameObjects.Text;
  line2: Phaser.GameObjects.Text;
  line3: Phaser.GameObjects.Text;
  go: Button;
  goLine1: Phaser.GameObjects.Text;
  goLine2: Phaser.GameObjects.Text;
  chip: Phaser.GameObjects.Container;
  chipText: Phaser.GameObjects.Text;
  id: number;
}

export class LogSheet {
  private readonly sheet: BottomSheet;
  private readonly shields: Phaser.GameObjects.Graphics;
  private readonly shieldTitle: Phaser.GameObjects.Text;
  private readonly shieldNote: Phaser.GameObjects.Text;
  private readonly note: Phaser.GameObjects.Text;
  private readonly entries: Entry[];
  private readonly empty: Phaser.GameObjects.Container;
  private key = "";

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly cb: {
      /** A REVENGE button was tapped (it may not be able to start: the flow says why). */
      onRevenge(entryId: number): void;
      onClose(): void;
    },
  ) {
    this.sheet = new BottomSheet(scene, TOP, LOG_TITLE, () => this.cb.onClose());
    this.sheet.subtitle.setText(LOG_SUBTITLE);
    const panel = scene.add.graphics();
    panel.fillStyle(COLOR.white, 1);
    panel.fillRoundedRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 20);
    panel.lineStyle(3, COLOR.outline, 1);
    panel.strokeRoundedRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 20);
    this.shields = scene.add.graphics();
    this.shieldTitle = addText(scene, PANEL.x + 196, PANEL.y + 26, "", FONT.body, CSS.textDark).setOrigin(0, 0.5);
    this.shieldNote = addText(scene, PANEL.x + 196, PANEL.y + 62, "", FONT.small, CSS.textMuted).setOrigin(0, 0.5);
    this.note = addText(scene, PANEL.x, NOTE_Y, logRevengeNote(), FONT.small, CSS.textMuted);
    fitWidth(this.note, PANEL.w);
    this.entries = Array.from({ length: LOG_ENTRIES }, (_, i) => this.buildEntry(i));
    this.empty = scene.add.container(W / 2, 360).setVisible(false);
    const big = scene.add.graphics();
    drawShield(big, 0, 0, 140, 160, true);
    this.empty.add([
      big,
      addText(scene, 0, 140, EMPTY_LOG[0], FONT.body, CSS.textDark).setOrigin(0.5),
      addText(scene, 0, 184, EMPTY_LOG[1], FONT.body, CSS.textMuted).setOrigin(0.5),
    ]);
    this.sheet.content.add([panel, this.shields, this.shieldTitle, this.shieldNote, this.note, ...this.entries.map((e) => e.root), this.empty]);
  }

  private buildEntry(i: number): Entry {
    const s = this.scene;
    const root = s.add.container(ENTRY.x, ENTRY.y + i * (ENTRY.h + ENTRY.gap)).setVisible(false);
    const bg = s.add.graphics();
    const face = s.add.graphics({ x: 28 + FACE / 2, y: 36 + FACE / 2 }).setScale(FACE / 112);
    const title = addText(s, TEXT_X, 32, "", FONT.body, CSS.textDark).setOrigin(0, 0.5);
    const line2 = addText(s, TEXT_X, 72, "", FONT.body, CSS.textDark).setOrigin(0, 0.5);
    const line3 = addText(s, TEXT_X, 108, "", FONT.small, CSS.textMuted).setOrigin(0, 0.5);
    const entry = { id: 0 } as Entry;
    const go = new Button(s, GO.x, GO.y, GO.w, GO.h, { onPress: () => this.cb.onRevenge(entry.id) });
    const goLine1 = addText(s, GO.w / 2, 34, "", FONT.button, CSS.white, true).setOrigin(0.5);
    const goLine2 = addText(s, GO.w / 2, 78, "", FONT.small, CSS.white, true).setOrigin(0.5);
    go.face.add([goLine1, goLine2]);
    const chip = s.add.container(GO.x + GO.w / 2, ENTRY.h / 2);
    const chipBg = s.add.graphics();
    chipBg.fillStyle(COLOR.card, 1);
    chipBg.fillRoundedRect(-80, -28, 160, 56, 28);
    chipBg.lineStyle(3, MEANING.buy.edge, 1);
    chipBg.strokeRoundedRect(-80, -28, 160, 56, 28);
    const chipText = addText(s, 0, 0, "", FONT.small, CSS.safe).setOrigin(0.5);
    chip.add([chipBg, chipText]);
    root.add([bg, face, title, line2, line3, go, chip]);
    return Object.assign(entry, { root, bg, face, title, line2, line3, go, goLine1, goLine2, chip, chipText });
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  show(defense: DefenseView, raids: RaidsView): void {
    this.key = "";
    this.sheet.show();
    this.update(defense, raids);
  }

  close(): void {
    this.sheet.close();
  }

  /** The revenge button of an entry shakes: it can't start. */
  nope(entryId: number): void {
    this.entries.find((e) => e.root.visible && e.id === entryId)?.go.nope();
  }

  update(defense: DefenseView, raids: RaidsView): void {
    if (!this.isOpen) return;
    const shown = defense.log.slice(0, LOG_ENTRIES).map(logEntryTexts);
    const buttons = defense.log.slice(0, LOG_ENTRIES).map((e) => revengeButtonTexts(e, raids));
    const key = JSON.stringify([defense.shields, defense.maxShields, shown, buttons]);
    if (key === this.key) return;
    this.key = key;
    const panel = logShieldTexts(defense);
    this.shieldTitle.setText(panel.title);
    this.shieldNote.setText(panel.note);
    this.shields.clear();
    for (let i = 0; i < defense.maxShields; i++) drawShield(this.shields, PANEL.x + 44 + i * 48, PANEL.y + PANEL.h / 2, 40, 44, i < defense.shields);
    this.empty.setVisible(shown.length === 0);
    this.entries.forEach((entry, i) => {
      const t = shown[i];
      entry.root.setVisible(t !== undefined);
      if (!t) return;
      entry.id = t.id;
      const late = t.right.kind === "late";
      const g = entry.bg;
      g.clear();
      g.setAlpha(late ? LATE_ALPHA : 1);
      g.fillStyle(COLOR.card, 1);
      g.fillRoundedRect(0, 0, ENTRY.w, ENTRY.h, 20);
      g.fillStyle(t.blocked ? MEANING.shield.fill : MEANING.danger.fill, 1);
      g.fillRoundedRect(0, 0, 12, ENTRY.h, { tl: 20, bl: 20, tr: 0, br: 0 });
      g.lineStyle(4, COLOR.outline, 1);
      g.strokeRoundedRect(0, 0, ENTRY.w, ENTRY.h, 20);
      entry.face.setAlpha(late ? LATE_ALPHA : 1);
      drawFace(entry.face, t.raiderId, t.blocked ? "nothing" : "found");
      entry.title.setText(t.title);
      entry.line2.setText(t.line2);
      entry.line3.setText(t.line3);
      const textW = t.right.kind === "late" ? ENTRY.w - TEXT_X - 24 : TEXT_W;
      for (const text of [entry.title, entry.line2, entry.line3]) fitWidth(text, textW);
      const button = buttons[i] ?? null;
      entry.go.setVisible(t.right.kind === "revenge" && button !== null);
      entry.chip.setVisible(t.right.kind === "avenged");
      if (t.right.kind === "avenged") entry.chipText.setText("Avenged");
      if (t.right.kind === "revenge" && button !== null) {
        entry.go.setLook({ colors: button.canStart ? MEANING.revenge : MEANING.disabled, progress: button.canStart ? null : button.progress });
        entry.goLine1.setText(button.line1);
        entry.goLine2.setText(button.canStart ? t.right.left : button.line2);
        for (const text of [entry.goLine1, entry.goLine2]) {
          styleText(text, button.canStart ? CSS.white : CSS.textDark, button.canStart ? FONT.small.stroke : 0);
          fitWidth(text, GO.w - 20);
        }
      }
    });
  }
}
