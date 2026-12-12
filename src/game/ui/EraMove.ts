/**
 * The era change on screen (docs/ui/era-change.md §3.6). The state has already changed and is saved; this only tells the
 * story, from what the action returned. Two halves, because the scene is rebuilt behind the curtain:
 * `playDeparture` runs in the old era until the new era's color covers everything, `EraArrival` opens the new one.
 */
import * as Phaser from "phaser";
import type { EraChanged } from "../GameSession";
import { blueprintsText, stampText, welcomeTexts } from "../eraTexts";
import { formatBonus } from "../format";
import { playSfx } from "../sound";
import type { CoinFx } from "./CoinFx";
import type { Hud } from "./Hud";
import type { LineCard } from "./LineCard";
import { eraLook } from "./eraLook";
import { COLOR, CSS, DEPTH, FONT, H, MEANING, T, W, addText, drawBlueprint, fitWidth, getLook } from "./theme";

/** The van is used for the first five moves and the first jump; later jumps are a quick star streak. */
const LAST_RUN_BY_VAN = 2;
const VAN = { w: 330, y: 1010, startMs: 300, driveMs: 1000 };
const STREAK_MS = 600;

/** When the parts of the arrival start, in ms after the curtain closed. `live`: the player can tap again. */
const LONG = { sheet: 600, stamp: 1150, fly: 1600, live: 2200 };
const SHORT = { sheet: 0, stamp: 250, fly: 700, live: 1150 };
const FLY_MS = 450;
const CARD_STAGGER_MS = 120;
const COINS = 12;

const byVan = (change: EraChanged): boolean => change.to.run <= LAST_RUN_BY_VAN;

/** Old era: the cards jump into the van, which pulls the new era across the screen. Calls `onCovered` when nothing old is left. */
export function playDeparture(scene: Phaser.Scene, change: EraChanged, cards: LineCard[], onCovered: () => void): void {
  // Swallows every tap until the scene is rebuilt.
  scene.add.zone(0, 0, W, H).setOrigin(0).setDepth(DEPTH.curtain + 1).setInteractive();
  const { mood, light } = eraLook(change.to.id, change.to.run);
  const curtain = scene.add.container(0, 0).setDepth(DEPTH.curtain);
  const color = scene.add.graphics();
  color.fillStyle(mood, 1);
  curtain.add(color);
  if (byVan(change)) {
    cards.forEach((card, i) => card.leave(i * CARD_STAGGER_MS));
    // The color reaches from the left edge to the van's tow bar.
    color.fillRect(0, 0, W + 24, H);
    const van = drawVan(scene);
    curtain.add(van.setPosition(W + 24, VAN.y));
    curtain.setX(-(W + 24 + VAN.w));
    scene.tweens.add({ targets: van, y: VAN.y - 8, duration: 90, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    scene.tweens.add({ targets: curtain, x: 0, delay: VAN.startMs, duration: VAN.driveMs, ease: "Sine.inOut", onComplete: onCovered });
    playSfx("sfx.van", scene.time.now);
    return;
  }
  color.fillRect(0, 0, W, H);
  curtain.setAlpha(0);
  for (let i = 0; i < 24; i++) {
    const star = scene.add.rectangle(-200, (H * (i + 0.5)) / 24, 160 + (i % 4) * 60, 4 + (i % 3) * 2, light).setDepth(DEPTH.curtain + 1);
    scene.tweens.add({ targets: star, x: W + 300, delay: (i * 7 * 30) % 250, duration: 350, ease: "Quad.in" });
  }
  scene.tweens.add({ targets: curtain, alpha: 1, delay: 150, duration: STREAK_MS - 150, onComplete: onCovered });
  playSfx("sfx.van", scene.time.now);
}

/** Too small and overloaded, with a bicycle wheel bouncing on the roof. Origin: the tow bar, at axle height. */
function drawVan(scene: Phaser.Scene): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.lineStyle(8, COLOR.outline, 1);
  g.lineBetween(-24, 0, 40, 0);
  // Boxes and a lamp on the roof.
  g.lineStyle(4, COLOR.outline, 1);
  for (const [x, y, w, h, fill] of [
    [56, -206, 70, 50, 0xd79a2b],
    [132, -190, 56, 34, 0xa0613d],
    [84, -246, 48, 40, 0xf4e6c8],
  ] as const) {
    g.fillStyle(fill, 1);
    g.fillRect(x, y, w, h);
    g.strokeRect(x, y, w, h);
  }
  g.fillStyle(MEANING.era.fill, 1);
  g.fillRoundedRect(36, -156, 180, 160, 14);
  g.strokeRoundedRect(36, -156, 180, 160, 14);
  g.fillRoundedRect(216, -104, 92, 108, 16);
  g.strokeRoundedRect(216, -104, 92, 108, 16);
  g.fillStyle(0x9fd4ea, 1);
  g.fillRoundedRect(236, -88, 56, 44, 8);
  g.strokeRoundedRect(236, -88, 56, 44, 8);
  g.fillStyle(COLOR.white, 1);
  g.fillRect(54, -90, 144, 10);
  for (const x of [88, 258]) {
    g.fillStyle(COLOR.outline, 1);
    g.fillCircle(x, 8, 30);
    g.fillStyle(0xcbd0e6, 1);
    g.fillCircle(x, 8, 13);
  }
  const wheel = scene.add.graphics().setPosition(176, -212);
  wheel.lineStyle(6, COLOR.outline, 1);
  wheel.strokeCircle(0, 0, 22);
  wheel.lineStyle(3, 0x8e94b8, 1);
  wheel.lineBetween(-20, 0, 20, 0);
  wheel.lineBetween(0, -20, 0, 20);
  scene.tweens.add({ targets: wheel, y: -244, duration: 160, yoyo: true, repeat: -1, ease: "Quad.out" });
  return scene.add.container(0, 0, [g, wheel]);
}

export interface ArrivalParts {
  hud: Hud;
  cards: LineCard[];
  coinFx: CoinFx;
}

/**
 * New era: title, Blueprints, then the curtain opens and the cards drop in. A tap anywhere skips to the end. `onLive` is
 * called once, when the player can play. The numbers are from the action; `bonus` is the income bonus before and after.
 */
export class EraArrival {
  private readonly curtain: Phaser.GameObjects.Container;
  private readonly blocker: Phaser.GameObjects.Zone;
  private readonly tweens: Phaser.Tweens.Tween[] = [];
  private readonly timers: Phaser.Time.TimerEvent[] = [];
  private live = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly change: EraChanged,
    private readonly bonus: { before: number; after: number },
    private readonly parts: ArrivalParts,
    private readonly onLive: () => void,
  ) {
    const times = byVan(change) ? LONG : SHORT;
    const now = scene.time.now;
    for (const card of parts.cards) card.hide();
    // The counter waits at $0 and rolls up when the coins arrive.
    if (change.carried > 0) parts.hud.rollUpAfterCollect(now, times.fly + FLY_MS);

    this.blocker = scene.add.zone(0, 0, W, H).setOrigin(0).setDepth(DEPTH.curtain + 1).setInteractive();
    this.blocker.on("pointerup", () => this.skip());

    const background = scene.add.rectangle(0, 0, W, H, getLook().mood).setOrigin(0);
    const title = this.buildTitle();
    const { sheet, count, stamp } = this.buildSheet();
    this.curtain = scene.add.container(0, 0, [background, title, sheet]).setDepth(DEPTH.curtain);
    playSfx("sfx.eraStart", now);

    this.tween({ targets: title, scale: { from: 1.5, to: 1 }, duration: 300, ease: "Back.out" });
    this.confetti();
    this.at(times.sheet, () => {
      playSfx("sfx.blueprint", scene.time.now);
      sheet.setVisible(true);
      this.tween({ targets: sheet, scaleX: { from: 0.1, to: 1 }, duration: 300, ease: "Cubic.out" });
      const shown = { n: 0 };
      this.tween({
        targets: shown,
        n: change.blueprints,
        duration: times.stamp - times.sheet,
        onUpdate: () => count.setText(`+${blueprintsText(Math.round(shown.n))}`),
        onComplete: () => count.setText(`+${blueprintsText(change.blueprints)}`),
      });
    });
    this.at(times.stamp, () => {
      playSfx("sfx.milestone", scene.time.now);
      const { scale } = stamp;
      stamp.setVisible(true);
      this.tween({ targets: stamp, scale: { from: scale * 1.6, to: scale }, duration: T.pop, ease: "Back.out" });
    });
    this.at(times.fly, () => {
      this.tween({ targets: background, alpha: 0, duration: 250 });
      const to = parts.hud.eraButton.center();
      this.tween({ targets: sheet, x: to.x, y: to.y, scale: 0.08, duration: FLY_MS, ease: "Cubic.in", onComplete: () => this.sheetLanded(sheet) });
      if (change.carried > 0) parts.coinFx.burst({ x: W / 2, y: 900 }, COINS);
      this.tween({ targets: title, y: title.y - 80, alpha: 0, delay: times.live - times.fly - 300, duration: 300 });
    });
    this.at(times.live, () => {
      parts.cards.forEach((card, i) => card.arrive(i * CARD_STAGGER_MS));
      playSfx("sfx.unlock", scene.time.now);
      this.finish();
    });
  }

  private buildTitle(): Phaser.GameObjects.Container {
    const s = this.scene;
    const texts = welcomeTexts(this.change.to);
    const big = addText(s, 0, 0, texts.big, FONT.hero, CSS.white, true).setOrigin(0.5);
    fitWidth(big, W - 80);
    return s.add.container(W / 2, 500, [
      addText(s, 0, -72, texts.small, FONT.income, CSS.white, true).setOrigin(0.5).setLetterSpacing(4),
      big,
      addText(s, 0, 66, texts.under, FONT.body, CSS.white, true).setOrigin(0.5),
    ]);
  }

  private buildSheet() {
    const s = this.scene;
    const g = s.add.graphics();
    g.fillStyle(0x3f7fe0, 1);
    g.fillRoundedRect(-270, -90, 540, 180, 10);
    g.lineStyle(2, COLOR.white, 0.25);
    for (let x = -225; x < 270; x += 45) g.lineBetween(x, -86, x, 86);
    for (let y = -45; y < 90; y += 45) g.lineBetween(-266, y, 266, y);
    g.lineStyle(5, COLOR.outline, 1);
    g.strokeRoundedRect(-270, -90, 540, 180, 10);
    drawBlueprint(g, -200, -20, 88);
    const count = addText(s, 50, -24, "+0 Blueprints", FONT.title, CSS.white, true).setOrigin(0.5);
    const stampLabel = addText(s, 0, 0, stampText(this.bonus.before, this.bonus.after), FONT.button, CSS.white, true).setOrigin(0.5);
    const w = Math.min(500, stampLabel.width + 40);
    fitWidth(stampLabel, w - 40);
    const stampBg = s.add.graphics();
    stampBg.fillStyle(MEANING.era.fill, 1);
    stampBg.fillRoundedRect(-w / 2, -28, w, 56, 12);
    stampBg.lineStyle(4, COLOR.outline, 1);
    stampBg.strokeRoundedRect(-w / 2, -28, w, 56, 12);
    const stamp = s.add.container(0, 70, [stampBg, stampLabel]).setAngle(-6).setVisible(false);
    const sheet = s.add.container(W / 2, 760, [g, count, stamp]).setVisible(false);
    return { sheet, count, stamp };
  }

  private confetti(): void {
    const { light } = getLook();
    for (let i = 0; i < 28; i++) {
      const piece = this.scene.add.rectangle(W / 2 + (i - 14) * 12, 480, 12, 18, i % 3 === 0 ? COLOR.white : light);
      this.curtain.add(piece);
      this.tween({
        targets: piece,
        x: W / 2 + (i - 13.5) * 26,
        y: 300 + ((i * 173) % 420),
        angle: 200 + i * 40,
        alpha: 0,
        duration: T.celebrate + (i % 5) * 80,
        ease: "Cubic.out",
      });
    }
  }

  private sheetLanded(sheet: Phaser.GameObjects.Container): void {
    sheet.setVisible(false);
    this.parts.hud.eraButton.pop();
    playSfx("sfx.collect", this.scene.time.now);
  }

  /** A tap: everything in its place at once, with the real numbers. */
  private skip(): void {
    if (this.live) return;
    for (const card of this.parts.cards) card.show();
    this.parts.hud.showExact(this.change.carried);
    this.parts.hud.eraButton.pop();
    this.finish();
  }

  private finish(): void {
    if (this.live) return;
    this.live = true;
    for (const timer of this.timers) timer.remove(false);
    for (const tween of this.tweens) tween.remove();
    this.curtain.destroy();
    this.blocker.destroy();
    this.showBonus();
    this.onLive();
  }

  /** "+30%" flies from the era button to the first vehicle's pay: this is what Blueprints do. */
  private showBonus(): void {
    const card = this.parts.cards[0];
    if (!card) return;
    const from = this.parts.hud.eraButton.center();
    const to = card.payAnchor();
    const text = addText(this.scene, from.x, from.y + 30, formatBonus(this.bonus.after), FONT.pop, CSS.eraLight, true).setOrigin(0.5).setDepth(DEPTH.hud + 1);
    this.scene.tweens.add({
      targets: text,
      x: to.x,
      y: to.y,
      delay: 350,
      duration: 600,
      ease: "Cubic.in",
      onComplete: () => {
        text.destroy();
        card.flashPay();
      },
    });
  }

  private at(ms: number, run: () => void): void {
    this.timers.push(this.scene.time.delayedCall(ms, run));
  }

  private tween(config: Phaser.Types.Tweens.TweenBuilderConfig): void {
    this.tweens.push(this.scene.tweens.add(config));
  }
}
