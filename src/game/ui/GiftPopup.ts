/**
 * The day's gift popup (docs/ui/daily.md §4.2-4.4): normal, milestone, win-back and fresh-start days. One button, CLAIM; a tap on the
 * backdrop claims too (claiming is always good). Built anew at each show; placeholder art until M10.
 */
import * as Phaser from "phaser";
import type { GiftPopupTexts, RewardItem } from "../dailyTexts";
import { Button } from "./Button";
import { drawFlame, drawRewardIcon } from "./dailyArt";
import { COLOR, CSS, DEPTH, FONT, H, MEANING, T, W, addText, fitWidth, getLook } from "./theme";

const BOX = { x: 60, w: 600, bottom: 1000 };
const CLAIM = { x: 96, y: 832, w: 528, h: 96 };
const TILE = { w: 160, h: 152, gap: 24 };
/** Taps right after it opened don't claim (a tap meant for what was under it). */
const OPEN_GUARD_MS = 200;

/** The top of the box and the rows, by kind (bottom anchored at y 1000). */
const LAYOUT: Record<GiftPopupTexts["kind"], { top: number; title: number; chip: number; line: number | null; perk: number | null; tiles: number; footer: number }> = {
  normal: { top: 400, title: 440, chip: 488, line: null, perk: null, tiles: 536, footer: 720 },
  freshStart: { top: 360, title: 400, chip: 448, line: 496, perk: null, tiles: 536, footer: 760 },
  milestone: { top: 216, title: 256, chip: 304, line: null, perk: 344, tiles: 552, footer: 760 },
  winBack: { top: 360, title: 400, chip: 448, line: null, perk: null, tiles: 488, footer: 672 },
};

export class GiftPopup {
  private root: Phaser.GameObjects.Container | null = null;
  private openedAt = 0;
  private claimed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    /** CLAIM (or the backdrop): `from` is where the rewards fly from. */
    private readonly onClaim: (from: { x: number; y: number }) => void,
  ) {}

  get isOpen(): boolean {
    return this.root !== null;
  }

  /** `progress`: the milestone bar (0..1), shown on a normal day. */
  show(texts: GiftPopupTexts, items: RewardItem[], progress: number): void {
    this.close(true);
    const s = this.scene;
    const L = LAYOUT[texts.kind];
    const root = s.add.container(0, 0).setDepth(DEPTH.modal);
    this.root = root;
    this.claimed = false;
    this.openedAt = s.time.now;

    const backdrop = s.add.rectangle(0, 0, W, H, COLOR.shadow, 0.6).setOrigin(0).setInteractive();
    backdrop.on("pointerup", () => this.claim());
    const box = s.add.graphics();
    box.fillStyle(getLook().panel, 1);
    box.fillRoundedRect(BOX.x, L.top, BOX.w, BOX.bottom - L.top, 20);
    box.lineStyle(4, COLOR.outline, 1);
    box.strokeRoundedRect(BOX.x, L.top, BOX.w, BOX.bottom - L.top, 20);
    // The box swallows taps that aren't on CLAIM, except that they claim too (no ✕: the fastest path is one tap).
    const boxZone = s.add.zone(BOX.x, L.top, BOX.w, BOX.bottom - L.top).setOrigin(0).setInteractive();
    boxZone.on("pointerup", () => this.claim());
    root.add([backdrop, box, boxZone]);

    const title = addText(s, W / 2, L.title, texts.title, FONT.title, texts.kind === "milestone" ? CSS.coin : CSS.white, true).setOrigin(0.5);
    fitWidth(title, BOX.w - 48);
    root.add(title);
    root.add(this.chip(texts, L.chip));
    if (L.line !== null && texts.line !== null) root.add(addText(s, W / 2, L.line, texts.line, FONT.body, CSS.white).setOrigin(0.5));
    if (L.perk !== null && texts.perk !== null) root.add(this.perkCard(texts.perk, L.perk));
    root.add(this.tiles(items, L.tiles));

    if (texts.winBack !== null) root.add(this.winBackCard(texts.winBack, L.footer));
    else {
      if (texts.kind === "normal") root.add(this.bar(progress, L.footer));
      const footer = addText(s, W / 2, texts.kind === "normal" ? 780 : L.footer, texts.footer, FONT.small, CSS.white, true).setOrigin(0.5);
      fitWidth(footer, BOX.w - 48);
      root.add(footer);
    }

    const claim = new Button(s, CLAIM.x, CLAIM.y, CLAIM.w, CLAIM.h, { onPress: () => this.claim() });
    claim.setLook({ colors: MEANING.buy, progress: null });
    claim.face.add(addText(s, CLAIM.w / 2, CLAIM.h / 2, "CLAIM", FONT.button, CSS.white, true).setOrigin(0.5));
    root.add(claim);

    root.setAlpha(0);
    s.tweens.add({ targets: root, alpha: 1, duration: T.pop });
  }

  /** `quick`: without the fade (replaced by another one). */
  close(quick = false): void {
    const root = this.root;
    if (root === null) return;
    this.root = null;
    this.scene.tweens.killTweensOf(root);
    if (quick) {
      root.destroy(true);
      return;
    }
    this.scene.tweens.add({ targets: root, alpha: 0, scale: 0.98, duration: T.sheetOut, onComplete: () => root.destroy(true) });
  }

  private claim(): void {
    if (this.root === null || this.claimed || this.scene.time.now - this.openedAt < OPEN_GUARD_MS) return;
    this.claimed = true;
    this.onClaim({ x: W / 2, y: CLAIM.y - 160 });
    this.close();
  }

  private chip(texts: GiftPopupTexts, y: number): Phaser.GameObjects.Container {
    const s = this.scene;
    const c = s.add.container(W / 2, y);
    if (texts.kind === "winBack") {
      const line = addText(s, 0, 0, texts.chip, FONT.body, CSS.white).setOrigin(0.5);
      fitWidth(line, BOX.w - 48);
      c.add(line);
      return c;
    }
    const text = addText(s, 22, 0, texts.chip, FONT.small, CSS.white, true).setOrigin(0.5);
    fitWidth(text, 300);
    const w = Math.max(240, text.displayWidth + 88);
    const g = s.add.graphics();
    g.fillStyle(getLook().panel, 1);
    g.fillRoundedRect(-w / 2, -24, w, 48, 24);
    g.lineStyle(3, MEANING.coin.fill, 1);
    g.strokeRoundedRect(-w / 2, -24, w, 48, 24);
    drawFlame(g, -w / 2 + 32, 0, 32, true);
    c.add([g, text]);
    return c;
  }

  private tiles(items: RewardItem[], y: number): Phaser.GameObjects.Container {
    const s = this.scene;
    const n = Math.max(1, items.length);
    const w = Math.min(TILE.w, (CLAIM.w - TILE.gap * (n - 1)) / n);
    const left = W / 2 - (n * w + (n - 1) * TILE.gap) / 2;
    const c = s.add.container(0, 0);
    items.forEach((item, i) => {
      const x = left + i * (w + TILE.gap);
      const g = s.add.graphics();
      g.fillStyle(COLOR.card, 1);
      g.fillRoundedRect(x, y, w, TILE.h, 16);
      g.lineStyle(4, COLOR.outline, 1);
      g.strokeRoundedRect(x, y, w, TILE.h, 16);
      drawRewardIcon(g, item.icon, x + w / 2, y + 56, 64);
      const t = addText(s, x + w / 2, y + 120, item.text, FONT.body, CSS.textDark).setOrigin(0.5);
      fitWidth(t, w - 16);
      c.add([g, t]);
      // Tiles bounce in one after the other.
      c.list.slice(-2).forEach((o) => s.tweens.add({ targets: o, alpha: { from: 0, to: 1 }, duration: T.pop, delay: 80 * i }));
    });
    return c;
  }

  private bar(progress: number, y: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    const x = 120;
    const w = 480;
    const h = 32;
    g.fillStyle(COLOR.track, 1);
    g.fillRoundedRect(x, y, w, h, h / 2);
    if (progress > 0) {
      g.fillStyle(MEANING.coin.fill, 1);
      g.fillRoundedRect(x, y, Math.max(h, w * progress), h, h / 2);
    }
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(x, y, w, h, h / 2);
    return g;
  }

  private perkCard(perk: string, y: number): Phaser.GameObjects.Container {
    const s = this.scene;
    const c = s.add.container(0, 0);
    const g = s.add.graphics();
    g.fillStyle(COLOR.card, 1);
    g.fillRoundedRect(96, y, 528, 184, 20);
    g.lineStyle(6, MEANING.coin.fill, 1);
    g.strokeRoundedRect(96, y, 528, 184, 20);
    drawFlame(g, 176, y + 92, 96, true);
    const label = addText(s, 256, y + 28, "NEW PERK", FONT.small, CSS.textMuted);
    const text = addText(s, 256, y + 64, perk, FONT.title, CSS.textDark);
    fitWidth(text, 352);
    const forever = addText(s, 256, y + 128, "Forever, in every era.", FONT.small, CSS.textDark);
    c.add([g, label, text, forever]);
    return c;
  }

  private winBackCard(lines: [string, string, string], y: number): Phaser.GameObjects.Container {
    const s = this.scene;
    const c = s.add.container(0, 0);
    const g = s.add.graphics();
    g.fillStyle(COLOR.card, 1);
    g.fillRoundedRect(96, y, 528, 136, 20);
    g.lineStyle(4, MEANING.goal.fill, 1);
    g.strokeRoundedRect(96, y, 528, 136, 20);
    drawFlame(g, 160, y + 68, 72, false);
    const texts = [
      addText(s, 224, y + 16, lines[0], FONT.small, CSS.textMuted),
      addText(s, 224, y + 48, lines[1], FONT.body, CSS.textDark),
      addText(s, 224, y + 92, lines[2], FONT.small, CSS.textMuted),
    ];
    for (const t of texts) fitWidth(t, 384);
    c.add([g, ...texts]);
    return c;
  }
}
