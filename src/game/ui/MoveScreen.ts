/**
 * The moving screen (docs/ui/era-change.md §3): what the player gets, what comes along and what stays, before anything
 * happens. The same screen is the preview while the goal is too expensive. Every number is live and comes from
 * `previewEraChange`; the words from eraTexts.ts. Only the big button changes the era.
 */
import * as Phaser from "phaser";
import { CONTENT } from "../../content";
import type { EraChangePreview } from "../../core/eraChange";
import { ConfirmGuard } from "../confirmGuard";
import { moveTexts, type MoveTexts } from "../eraTexts";
import { playSfx } from "../sound";
import { Button, closeButton } from "./Button";
import { cssColor, eraLook } from "./eraLook";
import { drawVehicle } from "./lineArt";
import { COLOR, CSS, DEPTH, FONT, H, MEANING, T, W, addText, drawBlueprint, drawCoin, drawJar, fitWidth, getLook, styleText } from "./theme";

const BOX = { x: 32, y: 56, w: 656, h: 1168 };
const INNER = { x: 64, w: 592, right: 656 };
const SCENE = { y: 144, h: 196, repeatH: 144 };
const CARD_BOTTOM = 544;
const CONFIRM = { x: 64, y: 976, w: 592, h: 96 };
const NOT_YET = { w: 320, h: 72, y: 1112 };
const VEHICLE = { w: 176, h: 104, gap: 16, y: 156, scale: 0.78 };
/** The box's children are positioned relative to its center: screen x + OX, screen y + OY. */
const OX = -W / 2;
const OY = -(BOX.y + BOX.h / 2);

export interface MoveScreenCallbacks {
  /** The player confirmed: change the era now. */
  onConfirm(): void;
  onClose(): void;
}

export class MoveScreen {
  private root: Phaser.GameObjects.Container | null = null;
  private box!: Phaser.GameObjects.Container;
  private guard!: ConfirmGuard;
  private preview!: EraChangePreview;
  private texts!: Record<"blueprints" | "bonus" | "wait" | "jump" | "money" | "moneyNote" | "missing" | "confirm" | "price", Phaser.GameObjects.Text>;
  private button!: Button;
  private buttonCoin!: Phaser.GameObjects.Graphics;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly cb: MoveScreenCallbacks,
  ) {}

  get isOpen(): boolean {
    return this.root !== null;
  }

  /** `title` is the goal ("Move to the Workshop"), `capHours` the deposit the player owns. */
  show(preview: EraChangePreview, title: string, capHours: number): void {
    if (this.root) return;
    const s = this.scene;
    this.preview = preview;
    this.guard = new ConfirmGuard(preview.canChange, s.time.now);
    const texts = moveTexts(preview, capHours);

    const dim = s.add.rectangle(0, 0, W, H, COLOR.shadow, 0.6).setOrigin(0).setInteractive();
    dim.on("pointerup", () => this.close());
    const box = s.add.container(W / 2, BOX.y + BOX.h / 2);
    this.box = box;
    this.root = s.add.container(0, 0, [dim, box]).setDepth(DEPTH.modal);

    // Built in screen coordinates; `layer` moves them into the box, which scales around its center.
    const layer = s.add.container(OX, OY);
    const panel = s.add.graphics();
    panel.fillStyle(getLook().panel, 1);
    panel.fillRoundedRect(BOX.x, BOX.y, BOX.w, BOX.h, 20);
    panel.lineStyle(4, MEANING.era.fill, 1);
    panel.strokeRoundedRect(BOX.x, BOX.y, BOX.w, BOX.h, 20);
    // The box swallows taps: only the dim area around it closes the screen.
    const boxZone = s.add.zone(BOX.x, BOX.y, BOX.w, BOX.h).setOrigin(0).setInteractive();
    const titleText = addText(s, 344, 100, title, FONT.title, CSS.white, true).setOrigin(0.5);
    fitWidth(titleText, 496);
    layer.add([panel, boxZone, titleText, closeButton(s, 604, 64, 72, () => this.close())]);
    layer.add(texts.repeat ? this.buildRoute(texts) : this.buildVehicles(texts));

    const cardTop = this.buildCard(layer, texts.repeat);
    this.buildLists(layer, texts, capHours);

    this.button = new Button(s, CONFIRM.x, CONFIRM.y, CONFIRM.w, CONFIRM.h, { onPress: () => this.onConfirm() });
    this.buttonCoin = s.add.graphics();
    const confirm = addText(s, 0, CONFIRM.h / 2, "", FONT.title, CSS.white, true).setOrigin(0, 0.5);
    const price = addText(s, 0, CONFIRM.h / 2, "", FONT.button, CSS.white, true).setOrigin(0, 0.5);
    this.button.face.add([confirm, this.buttonCoin, price]);
    const missing = addText(s, W / 2, 944, "", FONT.body, CSS.white).setOrigin(0.5);
    const notYet = addText(s, W / 2, NOT_YET.y + NOT_YET.h / 2, "Not yet", FONT.button, CSS.lightMuted).setOrigin(0.5);
    const notYetZone = s.add.zone(W / 2, NOT_YET.y + NOT_YET.h / 2, NOT_YET.w, NOT_YET.h).setInteractive();
    notYetZone.on("pointerup", () => this.close());
    layer.add([this.button, missing, notYet, notYetZone]);
    this.texts = { ...cardTop, missing, confirm, price };
    box.add(layer);

    this.fill(texts);
    playSfx("sfx.sheetOpen", s.time.now);
    dim.setAlpha(0);
    s.tweens.add({ targets: dim, alpha: 1, duration: 150 });
    s.tweens.add({ targets: box, scale: { from: 0.85, to: 1 }, duration: T.pop, ease: "Back.out" });
    s.tweens.add({ targets: this.texts.blueprints, scale: { from: 1.4 * this.texts.blueprints.scale, to: this.texts.blueprints.scale }, delay: 200, duration: T.pop, ease: "Back.out" });
  }

  /** The next era: its three vehicles in their real paints, and what is new there. */
  private buildVehicles(texts: MoveTexts): Phaser.GameObjects.GameObject[] {
    const s = this.scene;
    const look = eraLook(this.preview.to.id, this.preview.to.run);
    const g = this.scenePanel(look.mood, look.light, SCENE.h);
    const parts: Phaser.GameObjects.GameObject[] = [g];
    CONTENT.eras[this.preview.to.index]!.lines.forEach((line, i) => {
      const x = INNER.x + VEHICLE.gap + i * (VEHICLE.w + VEHICLE.gap);
      const bay = s.add.container(x, VEHICLE.y);
      const bg = s.add.graphics();
      bg.fillStyle(look.box, 1);
      bg.fillRoundedRect(0, 0, VEHICLE.w, VEHICLE.h, 14);
      bg.fillStyle(look.floor, 1);
      bg.fillRoundedRect(0, VEHICLE.h - 24, VEHICLE.w, 24, { tl: 0, tr: 0, bl: 14, br: 14 });
      bg.lineStyle(4, COLOR.outline, 1);
      bg.strokeRoundedRect(0, 0, VEHICLE.w, VEHICLE.h, 14);
      const vehicle = s.add.graphics().setPosition(VEHICLE.w / 2, VEHICLE.h / 2 + 4).setScale(VEHICLE.scale);
      drawVehicle(vehicle, line.id);
      const name = addText(s, VEHICLE.w / 2, VEHICLE.h + 24, line.name, FONT.body, CSS.white).setOrigin(0.5);
      fitWidth(name, VEHICLE.w + 8);
      bay.add([bg, vehicle, name]);
      parts.push(bay);
      s.tweens.add({ targets: vehicle, x: { from: VEHICLE.w / 2 + 50, to: VEHICLE.w / 2 }, alpha: { from: 0, to: 1 }, delay: 100 + i * 80, duration: 350, ease: "Cubic.out" });
    });
    const news = addText(s, W / 2, 318, texts.news ?? "", FONT.body, cssColor(look.light)).setOrigin(0.5);
    fitWidth(news, INNER.w - 32);
    parts.push(news);
    return parts;
  }

  /** The same era again: "GALAXY 2 → GALAXY 3" between stars. */
  private buildRoute(texts: MoveTexts): Phaser.GameObjects.GameObject[] {
    const look = eraLook(this.preview.to.id, this.preview.to.run);
    const g = this.scenePanel(look.mood, look.light, SCENE.repeatH);
    g.fillStyle(look.light, 0.8);
    for (let i = 0; i < 14; i++) g.fillCircle(INNER.x + 24 + ((i * 197) % (INNER.w - 48)), SCENE.y + 18 + ((i * 61) % (SCENE.repeatH - 36)), 2 + (i % 3));
    const route = addText(this.scene, W / 2, SCENE.y + SCENE.repeatH / 2, texts.route, FONT.title, CSS.white, true).setOrigin(0.5);
    fitWidth(route, INNER.w - 48);
    return [g, route];
  }

  private scenePanel(mood: number, light: number, h: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    g.fillStyle(mood, 1);
    g.fillRoundedRect(INNER.x, SCENE.y, INNER.w, h, 16);
    g.fillStyle(light, 0.05);
    for (let i = 1; i <= 4; i++) g.fillEllipse(W / 2, SCENE.y + h / 2, 130 * i, (h * i) / 4);
    g.lineStyle(4, COLOR.outline, 1);
    g.strokeRoundedRect(INNER.x, SCENE.y, INNER.w, h, 16);
    return g;
  }

  /** The Blueprint card: the largest thing on the screen. Repeated runs have one more line. */
  private buildCard(layer: Phaser.GameObjects.Container, repeat: boolean) {
    const s = this.scene;
    const top = repeat ? SCENE.y + SCENE.repeatH + 16 : SCENE.y + SCENE.h + 16;
    const g = s.add.graphics();
    g.fillStyle(COLOR.card, 1);
    g.fillRoundedRect(INNER.x, top, INNER.w, CARD_BOTTOM - top, 20);
    g.lineStyle(6, MEANING.era.fill, 1);
    g.strokeRoundedRect(INNER.x, top, INNER.w, CARD_BOTTOM - top, 20);
    drawBlueprint(g, INNER.x + 68, top + 68, 88);
    const x = INNER.x + 132;
    const blueprints = addText(s, x, top + 46, "", FONT.title, CSS.eraDark).setOrigin(0, 0.5);
    const bonus = addText(s, x, top + 94, "", FONT.body, CSS.textDark).setOrigin(0, 0.5);
    const jump = addText(s, x, top + 140, "", FONT.body, CSS.eraDark).setOrigin(0, 0.5);
    const wait = addText(s, W / 2, CARD_BOTTOM - 36, "", FONT.body, CSS.textMuted).setOrigin(0.5);
    const money = addText(s, INNER.right, 620, "", FONT.button, CSS.coin, true).setOrigin(1, 0.5);
    const moneyNote = addText(s, INNER.x + 56, 656, "", FONT.body, CSS.lightMuted).setOrigin(0, 0.5);
    layer.add([g, blueprints, bonus, jump, wait, money, moneyNote]);
    return { blueprints, bonus, jump, wait, money, moneyNote };
  }

  private buildLists(layer: Phaser.GameObjects.Container, texts: MoveTexts, capHours: number): void {
    const s = this.scene;
    const icons = s.add.graphics();
    const fresh = addText(s, W / 2, 868, texts.fresh, FONT.body, CSS.white).setOrigin(0.5);
    fitWidth(fresh, INNER.w);
    drawCoin(icons, INNER.x + 24, 622, 36);
    drawJar(icons, INNER.x + 24, 704, 30, 36, 0.6);
    layer.add([
      icons,
      fresh,
      addText(s, INNER.x, 580, "COMES WITH YOU", FONT.tiny, CSS.lightMuted).setOrigin(0, 0.5).setLetterSpacing(2),
      addText(s, INNER.x + 56, 620, "Money", FONT.button, CSS.white).setOrigin(0, 0.5),
      addText(s, INNER.x + 56, 704, "Deposit size", FONT.body, CSS.white).setOrigin(0, 0.5),
      addText(s, INNER.right, 704, `${capHours}h`, FONT.button, CSS.white).setOrigin(1, 0.5),
      addText(s, INNER.x, 764, texts.staysHeader, FONT.tiny, CSS.lightMuted).setOrigin(0, 0.5).setLetterSpacing(2),
      addText(s, INNER.x + 56, 800, "Vehicles, mechanics and Shop upgrades", FONT.body, CSS.lightMuted).setOrigin(0, 0.5),
    ]);
  }

  /** Once per frame while open: the numbers move on, and the button wakes up when the price can be paid. */
  update(preview: EraChangePreview): void {
    if (!this.root) return;
    const before = this.preview;
    this.preview = preview;
    const now = this.scene.time.now;
    if (this.guard.update(preview.canChange, now)) {
      // A finger already on the button meant something else.
      this.button.cancelPress();
      this.button.pulse();
      playSfx("sfx.goalReady", now);
    }
    this.fill(moveTexts(preview));
    if (preview.blueprints > before.blueprints) {
      const { scale } = this.texts.blueprints;
      this.scene.tweens.add({ targets: this.texts.blueprints, scale: { from: scale * 1.25, to: scale }, duration: T.pop, ease: "Back.out" });
      playSfx("sfx.coinTick", now);
    }
  }

  private fill(texts: MoveTexts): void {
    const t = this.texts;
    this.setText(t.blueprints, texts.blueprints, 440);
    this.setText(t.bonus, texts.bonus, 440);
    this.setText(t.jump, texts.jump ?? "", 440);
    this.setText(t.wait, texts.wait ?? "", 544);
    this.setText(t.money, texts.money, 300);
    this.setText(t.moneyNote, texts.moneyNote, INNER.w - 56);
    this.setText(t.missing, texts.missing ?? "", INNER.w);
    this.setText(t.confirm, texts.confirm, 340);
    this.setText(t.price, texts.price, 180);

    const can = this.preview.canChange;
    const now = this.scene.time.now;
    const progress = can ? null : Math.max(0, 1 - this.preview.missingCoins / this.preview.cost);
    this.button.setLook({ colors: can ? MEANING.era : MEANING.disabled, progress });
    this.button.enabledInput = this.guard.ready(now);
    this.button.setAlpha(can ? 0.5 + this.guard.progress(now) / 2 : 1);
    for (const label of [t.confirm, t.price]) styleText(label, can ? CSS.white : CSS.textDark, can ? FONT.title.stroke : 0);
    // Label, coin and price centered as one group.
    const gap = 28;
    const coin = 36;
    const left = (CONFIRM.w - (t.confirm.displayWidth + gap + coin + 8 + t.price.displayWidth)) / 2;
    t.confirm.setX(left);
    const coinX = left + t.confirm.displayWidth + gap + coin / 2;
    this.buttonCoin.clear();
    drawCoin(this.buttonCoin, coinX, CONFIRM.h / 2, coin);
    t.price.setX(coinX + coin / 2 + 8);
  }

  /** Sets a text and fits it, only when it changed (not every frame: the Blueprint number pops by scale). */
  private setText(t: Phaser.GameObjects.Text, text: string, maxWidth: number): void {
    if (t.text === text) return;
    t.setText(text);
    fitWidth(t, maxWidth);
  }

  private onConfirm(): void {
    if (!this.root || !this.guard.ready(this.scene.time.now)) return;
    if (this.preview.canChange) {
      this.cb.onConfirm();
      return;
    }
    this.button.nope();
    playSfx("sfx.nope", this.scene.time.now);
  }

  /** Closes without doing anything; every way out except the big button ends here. */
  close(): void {
    const root = this.root;
    if (!root) return;
    this.root = null;
    const s = this.scene;
    s.tweens.killTweensOf([this.box, this.texts.blueprints]);
    s.tweens.add({ targets: root, alpha: 0, duration: 180, onComplete: () => root.destroy() });
    s.tweens.add({ targets: this.box, scale: 0.85, duration: 180, ease: "Quad.in" });
    this.cb.onClose();
  }
}
