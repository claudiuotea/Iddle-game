/** The capsule's sheet (docs/milestones/M5c.md §2): choose a flight, see it fly, collect what it brought. */
import * as Phaser from "phaser";
import type { CapsuleSheetTexts } from "../capsuleTexts";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { drawCapsule } from "./CapsuleButton";
import { COLOR, CSS, FONT, MEANING, W, addText, drawCoin, fitWidth } from "./theme";

const TOP = 680;
const ROW = { x: 64, y: 128, w: 592, h: 96, gap: 24 };
const BAR = { x: 64, y: 272, w: 592, h: 28 };
const COLLECT_Y = 332;
const HINT_Y = 528;
/** A double tap must not choose a flight by accident: taps are ignored this long after the content changed. */
const GUARD_MS = 500;

export class CapsuleSheet {
  private readonly sheet: BottomSheet;
  private readonly rows: { button: Button; title: Phaser.GameObjects.Text; pays: Phaser.GameObjects.Text }[];
  private readonly art: Phaser.GameObjects.Graphics;
  private readonly status: Phaser.GameObjects.Text;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly brings: Phaser.GameObjects.Text;
  private readonly collect: Button;
  private readonly collectText: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private kind: CapsuleSheetTexts["kind"] | null = null;
  private guardUntil = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    flights: number,
    private readonly cb: {
      onSend(flight: number): void;
      /** (x, y): the middle of the button. */
      onCollect(x: number, y: number): void;
      onClose(): void;
    },
  ) {
    this.sheet = new BottomSheet(scene, TOP, "Capsule", () => this.cb.onClose());
    this.rows = Array.from({ length: flights }, (_, i) => this.buildRow(i));
    this.art = scene.add.graphics({ x: 112, y: 188 }).setScale(1.4);
    drawCapsule(this.art);
    this.status = addText(scene, 184, 188, "", FONT.title, CSS.textDark).setOrigin(0, 0.5);
    this.bar = scene.add.graphics();
    this.brings = addText(scene, W / 2, COLLECT_Y + 48, "", FONT.title, CSS.textDark).setOrigin(0.5);
    this.collect = new Button(scene, ROW.x, COLLECT_Y, ROW.w, 112, {
      onPress: () => {
        if (!this.ignoresTaps()) this.cb.onCollect(W / 2, TOP + COLLECT_Y + 56);
      },
    });
    this.collect.setLook({ colors: MEANING.buy, progress: null });
    this.collectText = addText(scene, ROW.w / 2, 56, "", FONT.button, CSS.white, true).setOrigin(0.5);
    this.collect.face.add(this.collectText);
    this.hint = addText(scene, W / 2, HINT_Y, "", FONT.small, CSS.textMuted).setOrigin(0.5);
    this.sheet.content.add([...this.rows.map((r) => r.button), this.art, this.status, this.bar, this.brings, this.collect, this.hint]);
  }

  private buildRow(i: number) {
    const s = this.scene;
    const button = new Button(s, ROW.x, ROW.y + i * (ROW.h + ROW.gap), ROW.w, ROW.h, {
      onPress: () => {
        if (!this.ignoresTaps()) this.cb.onSend(i);
      },
    });
    button.setLook({ colors: MEANING.auto, progress: null });
    const title = addText(s, 32, ROW.h / 2, "", FONT.button, CSS.white, true).setOrigin(0, 0.5);
    const pays = addText(s, ROW.w - 80, ROW.h / 2, "", FONT.button, CSS.coin, true).setOrigin(1, 0.5);
    const coin = s.add.graphics();
    drawCoin(coin, ROW.w - 48, ROW.h / 2, 36);
    button.face.add([title, pays, coin]);
    return { button, title, pays };
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  show(texts: CapsuleSheetTexts): void {
    if (this.isOpen) return;
    this.kind = null;
    this.sheet.show();
    this.update(texts);
  }

  close(): void {
    this.sheet.close();
  }

  private ignoresTaps(): boolean {
    return !this.isOpen || this.scene.time.now < this.guardUntil;
  }

  update(t: CapsuleSheetTexts): void {
    if (!this.isOpen) return;
    const home = t.kind === "home";
    if (t.kind !== this.kind) {
      this.kind = t.kind;
      this.guardUntil = this.scene.time.now + GUARD_MS;
      for (const { button } of this.rows) button.setVisible(home);
      this.art.setVisible(!home);
      this.status.setVisible(!home);
      this.bar.setVisible(!home);
      this.brings.setVisible(t.kind === "flying");
      this.collect.setVisible(t.kind === "back");
      if (t.kind === "back") this.collect.pulse();
    }
    this.sheet.subtitle.setText(t.subtitle);
    this.hint.setText(t.hint);
    t.flights.forEach(({ title, pays }, i) => {
      const row = this.rows[i]!;
      row.title.setText(title);
      row.pays.setText(pays);
      fitWidth(row.pays, ROW.w / 2);
    });
    if (home) return;
    this.status.setText(t.status);
    this.brings.setText(t.reward);
    this.collectText.setText(t.reward);
    fitWidth(this.collectText, ROW.w - 48);
    this.drawBar(t.progress);
  }

  private drawBar(progress: number): void {
    const g = this.bar.clear();
    const r = BAR.h / 2;
    g.fillStyle(COLOR.track, 1);
    g.fillRoundedRect(BAR.x, BAR.y, BAR.w, BAR.h, r);
    const w = BAR.w * progress;
    g.fillStyle(MEANING.progress.fill, 1);
    if (w >= BAR.h) g.fillRoundedRect(BAR.x, BAR.y, w, BAR.h, r);
  }
}
