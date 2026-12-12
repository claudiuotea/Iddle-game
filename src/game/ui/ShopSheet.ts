/**
 * Shop bottom sheet (docs/ui/garage-screen.md §8). Slides up over y 184–1280 and keeps the HUD
 * visible. Rows are sorted when the sheet opens (not-owned by price, then owned) and stay in place
 * while it is open, so rows never jump under the finger.
 *
 * The list scrolls by dragging (with momentum). Instead of a mask, the sheet header is drawn over
 * the list and rows that scroll above the sheet are hidden.
 */
import * as Phaser from "phaser";
import type { ShopItemView } from "../../core/view";
import { formatMoney } from "../format";
import { saleMark } from "../turboTexts";
import { Button, closeButton } from "./Button";
import { Tag } from "./Tag";
import { COLOR, CSS, DEPTH, FONT, H, MEANING, T, W, addText, drawCoin, drawPadlock, getRenderScale, styleText } from "./theme";

const SHEET_TOP = 184;
const HEADER_H = 104; // y 184–288
const LIST_TOP = HEADER_H;
const LIST_BOTTOM = 1264 - SHEET_TOP;
const ROW_H = 112;
const ROW_STEP = 120;
const GROUP_HEADER_H = 48;
const CLOSE_DRAG = 120;

interface Row {
  id: string;
  root: Phaser.GameObjects.Container;
  top: number;
  bg: Phaser.GameObjects.Graphics;
  button: Button | null;
  btnTitle: Phaser.GameObjects.Text | null;
  btnPrice: Phaser.GameObjects.Text | null;
  btnCoin: Phaser.GameObjects.Graphics | null;
  /** "−10%" while the Turbo sale lowers the price. */
  sale: Tag | null;
  ownedChip: Phaser.GameObjects.Container;
  lockedInfo: Phaser.GameObjects.Container | null;
  owned: boolean;
  wasAffordable: boolean;
}

export interface ShopCallbacks {
  onBuy(itemId: string): void;
  onLockedTap(lineName: string): void;
  onClose(boughtIds: string[]): void;
}

export class ShopSheet {
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly closeZone: Phaser.GameObjects.Zone;
  private readonly sheet: Phaser.GameObjects.Container;
  private readonly list: Phaser.GameObjects.Container;
  private readonly subtitle: Phaser.GameObjects.Text;
  private rows: Row[] = [];
  private contentHeight = 0;
  private scroll = 0;
  private velocity = 0;
  private dragging: "list" | "header" | null = null;
  private dragStartY = 0;
  private dragStartScroll = 0;
  private lastMoveY = 0;
  private lastMoveTime = 0;
  private boughtWhileOpen: string[] = [];
  private open = false;

  constructor(private readonly scene: Phaser.Scene, private readonly cb: ShopCallbacks) {
    this.dim = scene.add.rectangle(0, 168, W, H - 168, COLOR.shadow, 0.5).setOrigin(0).setDepth(DEPTH.sheet - 1).setVisible(false);
    // Tapping the area above the sheet closes it (the HUD stays visible but isn't interactive meanwhile).
    this.closeZone = scene.add.zone(0, 0, W, SHEET_TOP).setOrigin(0).setDepth(DEPTH.sheet).setInteractive();
    this.closeZone.on("pointerup", () => this.close());
    this.closeZone.input!.enabled = false;

    this.sheet = scene.add.container(0, H).setDepth(DEPTH.sheet).setVisible(false);
    const body = scene.add.graphics();
    body.fillStyle(COLOR.card, 1);
    body.fillRoundedRect(0, 0, W, H - SHEET_TOP + 40, { tl: 32, tr: 32, bl: 0, br: 0 });
    body.lineStyle(4, COLOR.outline, 1);
    body.strokeRoundedRect(0, 0, W, H - SHEET_TOP + 40, { tl: 32, tr: 32, bl: 0, br: 0 });
    // The sheet body swallows taps so nothing under it reacts.
    const blocker = scene.add.zone(0, 0, W, H - SHEET_TOP).setOrigin(0).setInteractive();
    this.list = scene.add.container(0, LIST_TOP);

    // Header, drawn over the list.
    const header = scene.add.container(0, 0);
    const hbg = scene.add.graphics();
    hbg.fillStyle(COLOR.card, 1);
    hbg.fillRoundedRect(0, 0, W, HEADER_H, { tl: 32, tr: 32, bl: 0, br: 0 });
    hbg.lineStyle(4, COLOR.outline, 1);
    hbg.strokeRoundedRect(0, 0, W, H - SHEET_TOP + 40, { tl: 32, tr: 32, bl: 0, br: 0 });
    hbg.lineStyle(2, COLOR.cardDim, 1);
    hbg.lineBetween(16, HEADER_H - 1, W - 16, HEADER_H - 1);
    const headerZone = scene.add.zone(0, 0, W, HEADER_H).setOrigin(0).setInteractive();
    const title = addText(scene, 40, 16, "Shop", FONT.title, CSS.textDark);
    this.subtitle = addText(scene, 40, 64, "", FONT.small, CSS.textMuted);
    const close = closeButton(scene, 616, 12, 80, () => this.close());
    header.add([hbg, headerZone, title, this.subtitle, close]);

    const bottomCover = scene.add.graphics();
    bottomCover.fillStyle(COLOR.card, 1);
    bottomCover.fillRect(4, LIST_BOTTOM, W - 8, H - SHEET_TOP - LIST_BOTTOM);

    this.sheet.add([body, blocker, this.list, bottomCover, header]);

    scene.input.on("pointerdown", this.onPointerDown, this);
    scene.input.on("pointermove", this.onPointerMove, this);
    scene.input.on("pointerup", this.onPointerUp, this);
  }

  get isOpen(): boolean {
    return this.open;
  }

  /** Opens the sheet; with `focusId` it scrolls to that item and flashes its row. */
  show(items: ShopItemView[], coins: number, focusId?: string): void {
    if (this.open) return;
    this.open = true;
    this.boughtWhileOpen = [];
    this.buildRows(items);
    this.scroll = 0;
    this.velocity = 0;
    const focus = focusId ? this.rows.find((r) => r.id === focusId) : undefined;
    if (focus) this.scroll = this.clampScroll(focus.top - (LIST_BOTTOM - LIST_TOP - ROW_H) / 2);
    this.update(items, coins, 0);

    this.dim.setVisible(true).setAlpha(0);
    this.closeZone.input!.enabled = true;
    this.sheet.setVisible(true).setY(H);
    this.scene.tweens.add({ targets: this.dim, alpha: 1, duration: T.sheetIn });
    this.scene.tweens.add({ targets: this.sheet, y: SHEET_TOP, duration: T.sheetIn, ease: "Cubic.out" });
    this.rows.forEach((r, i) => {
      r.root.setAlpha(0);
      this.scene.tweens.add({ targets: r.root, alpha: 1, delay: 80 + i * 30, duration: 150 });
    });
    if (focus) this.scene.time.delayedCall(T.sheetIn, () => this.flashRow(focus));
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.dragging = null;
    this.closeZone.input!.enabled = false;
    this.scene.tweens.add({ targets: this.dim, alpha: 0, duration: T.sheetOut, onComplete: () => this.dim.setVisible(false) });
    this.scene.tweens.add({
      targets: this.sheet,
      y: H,
      duration: T.sheetOut,
      ease: "Cubic.in",
      onComplete: () => this.sheet.setVisible(false),
    });
    this.cb.onClose(this.boughtWhileOpen);
  }

  /** Called after a successful purchase: stamps the row OWNED in place. */
  markBought(itemId: string): void {
    this.boughtWhileOpen.push(itemId);
    const row = this.rows.find((r) => r.id === itemId);
    if (!row) return;
    row.owned = true;
    row.button?.setVisible(false);
    row.ownedChip.setVisible(true);
    this.scene.tweens.add({ targets: row.ownedChip, scale: { from: 1.6, to: 1 }, angle: { from: -12, to: -4 }, duration: T.pop, ease: "Back.out" });
  }

  /** Where the "−$X" spend text starts for an item: the top edge of its buy button, at the left end. */
  spendAnchor(itemId: string): { x: number; y: number } | null {
    const row = this.rows.find((r) => r.id === itemId);
    if (!row?.button || !row.btnPrice) return null;
    // From the button's left edge, not the price centre, so the text rising from the first row stays clear of
    // the sheet's close button (ui review of the M1 fixes, finding B).
    return row.button.topEdgeAt(0);
  }

  nope(itemId: string): void {
    const row = this.rows.find((r) => r.id === itemId);
    row?.button?.nope();
  }

  private buildRows(items: ShopItemView[]): void {
    this.list.removeAll(true);
    this.rows = [];
    const notOwned = items.filter((i) => !i.owned).sort((a, b) => a.cost - b.cost);
    const owned = items.filter((i) => i.owned).sort((a, b) => a.cost - b.cost);
    let y = 8;
    for (const item of notOwned) {
      this.rows.push(this.buildRow(item, y));
      y += ROW_STEP;
    }
    if (owned.length > 0) {
      const label = addText(this.scene, 32, y + 12, "OWNED", FONT.tiny, CSS.textMuted).setLetterSpacing(4);
      this.list.add(label);
      y += GROUP_HEADER_H;
      for (const item of owned) {
        this.rows.push(this.buildRow(item, y));
        y += ROW_STEP;
      }
    }
    this.contentHeight = y;
  }

  private buildRow(item: ShopItemView, top: number): Row {
    const s = this.scene;
    const root = s.add.container(16, top);
    const bg = s.add.graphics();
    const iconColor = item.stat === "speed" ? MEANING.auto : item.stat === "tapPower" ? MEANING.goal : MEANING.coin;
    const icon = s.add.graphics();
    icon.fillStyle(iconColor.edge, 1);
    icon.fillRoundedRect(12, 18, 88, 88, 16);
    icon.fillStyle(iconColor.fill, 1);
    icon.fillRoundedRect(12, 12, 88, 88, 16);
    icon.lineStyle(4, COLOR.outline, 1);
    icon.strokeRoundedRect(12, 12, 88, 88, 16);
    const iconText = addText(s, 56, 56, `×${item.multiplier}`, FONT.button, CSS.white, true).setOrigin(0.5);
    const name = addText(s, 116, 8, item.name, FONT.body, CSS.textDark).setFontStyle("700");
    const effect = addText(s, 116, 42, item.description, FONT.small, CSS.textMuted);
    const tagText = addText(s, 128, 89, item.targetName, FONT.tiny, CSS.textDark).setOrigin(0, 0.5);
    const tag = s.add.graphics();
    tag.fillStyle(COLOR.cardDim, 1);
    tag.fillRoundedRect(116, 74, tagText.width + 24, 30, 15);
    root.add([bg, icon, iconText, name, effect, tag, tagText]);

    const ownedChip = s.add.container(572, 56);
    const og = s.add.graphics();
    og.fillStyle(COLOR.card, 1);
    og.fillRoundedRect(-88, -24, 176, 48, 24);
    og.lineStyle(4, MEANING.buy.edge, 1);
    og.strokeRoundedRect(-88, -24, 176, 48, 24);
    ownedChip.add([og, addText(s, 0, 0, "OWNED ✓", FONT.small, "#2E8B3A").setOrigin(0.5)]);
    ownedChip.setVisible(item.owned).setAngle(-4);
    root.add(ownedChip);

    const row: Row = { id: item.id, root, top, bg, button: null, btnTitle: null, btnPrice: null, btnCoin: null, sale: null, ownedChip, lockedInfo: null, owned: item.owned, wasAffordable: item.canBuy };

    if (item.lockedLineName !== null && !item.owned) {
      const info = s.add.container(468, 12);
      const lg = s.add.graphics();
      drawPadlock(lg, 104, 24, 32, COLOR.textDark);
      const lt = addText(s, 104, 62, `Unlock ${item.lockedLineName} first`, FONT.small, CSS.textDark).setOrigin(0.5);
      if (lt.width > 200) lt.setScale(200 / lt.width);
      const zone = s.add.zone(104, 44, 208, 88).setInteractive();
      const lineName = item.lockedLineName;
      zone.on("pointerup", () => {
        if (!this.dragMoved()) this.cb.onLockedTap(lineName);
      });
      info.add([lg, lt, zone]);
      root.add(info);
      row.lockedInfo = info;
    } else if (!item.owned) {
      const button = new Button(s, 468, 8, 208, 88, { onPress: () => this.cb.onBuy(item.id) });
      row.btnTitle = addText(s, 104, 24, "Buy", FONT.button, CSS.white, true).setOrigin(0.5);
      row.btnPrice = addText(s, 104, 64, "", FONT.small, CSS.white, true).setOrigin(0, 0.5);
      row.btnCoin = s.add.graphics();
      row.sale = new Tag(s, 172, 6);
      button.face.add([row.btnTitle, row.btnCoin, row.btnPrice, row.sale]);
      root.add(button);
      row.button = button;
    }
    this.drawRowBg(row);
    this.list.add(root);
    return row;
  }

  private drawRowBg(row: Row): void {
    row.bg.clear();
    row.bg.fillStyle(row.owned ? COLOR.cardDim : COLOR.white, row.owned ? 1 : 0.55);
    row.bg.fillRoundedRect(0, 0, 688, ROW_H, 20);
    row.bg.lineStyle(3, COLOR.cardDim, 1);
    row.bg.strokeRoundedRect(0, 0, 688, ROW_H, 20);
  }

  private flashRow(row: Row): void {
    const g = this.scene.add.graphics();
    g.lineStyle(8, MEANING.goal.fill, 1);
    g.strokeRoundedRect(0, 0, 688, ROW_H, 20);
    row.root.add(g);
    this.scene.tweens.add({ targets: g, alpha: { from: 1, to: 0 }, duration: 300, yoyo: true, repeat: 1, onComplete: () => g.destroy() });
  }

  update(items: ShopItemView[], coins: number, dtMs: number): void {
    if (!this.open && !this.sheet.visible) return;
    this.subtitle.setText(`One-time upgrades · ${items.filter((i) => i.owned).length}/${items.length} owned`);

    // Momentum scrolling.
    if (this.dragging === null && this.velocity !== 0) {
      this.scroll = this.clampScroll(this.scroll + this.velocity * dtMs);
      this.velocity *= Math.pow(0.995, dtMs);
      if (Math.abs(this.velocity) < 0.01) this.velocity = 0;
    }
    this.list.y = LIST_TOP - this.scroll;

    for (const row of this.rows) {
      const screenTop = LIST_TOP + row.top - this.scroll;
      row.root.setVisible(screenTop >= 0 && screenTop < LIST_BOTTOM);
      const item = items.find((i) => i.id === row.id);
      if (!item || row.owned || !row.button) continue;
      const affordable = item.canBuy;
      row.button.setLook({ colors: affordable ? MEANING.buy : MEANING.disabled, progress: affordable ? null : Math.min(1, coins / item.cost) });
      const price = formatMoney(item.cost, "up");
      row.btnTitle!.setVisible(affordable);
      row.sale!.setTag(saleMark(item.saleOff));
      row.btnPrice!.setText(price);
      styleText(row.btnPrice!, affordable ? CSS.white : CSS.textDark, affordable ? FONT.small.stroke : 0);
      const coinSize = affordable ? 24 : 30;
      if (!affordable && row.btnPrice!.style.fontSize !== `${FONT.button.size}px`) row.btnPrice!.setFontSize(FONT.button.size);
      if (affordable && row.btnPrice!.style.fontSize !== `${FONT.small.size}px`) row.btnPrice!.setFontSize(FONT.small.size);
      const total = coinSize + 8 + row.btnPrice!.width;
      const left = 104 - total / 2;
      const y = affordable ? 64 : 44;
      row.btnPrice!.setPosition(left + coinSize + 8, y);
      row.btnCoin!.clear();
      drawCoin(row.btnCoin!, left + coinSize / 2, y, coinSize);
      if (affordable && !row.wasAffordable) row.button.pulse();
      row.wasAffordable = affordable;
    }
  }

  private clampScroll(value: number): number {
    const max = Math.max(0, this.contentHeight + 16 - (LIST_BOTTOM - LIST_TOP));
    return Math.min(max, Math.max(0, value));
  }

  private toGuY(p: Phaser.Input.Pointer): number {
    return p.y / getRenderScale();
  }

  private moved = 0;

  private dragMoved(): boolean {
    return this.moved >= 12;
  }

  private onPointerDown(p: Phaser.Input.Pointer): void {
    if (!this.open) return;
    const y = this.toGuY(p);
    this.moved = 0;
    this.velocity = 0;
    if (y >= SHEET_TOP + LIST_TOP && y < SHEET_TOP + LIST_BOTTOM) this.dragging = "list";
    else if (y >= SHEET_TOP && y < SHEET_TOP + HEADER_H) this.dragging = "header";
    else return;
    this.dragStartY = y;
    this.dragStartScroll = this.scroll;
    this.lastMoveY = y;
    this.lastMoveTime = this.scene.time.now;
  }

  private onPointerMove(p: Phaser.Input.Pointer): void {
    if (!this.open || this.dragging === null || !p.isDown) return;
    const y = this.toGuY(p);
    this.moved = Math.max(this.moved, Math.abs(y - this.dragStartY));
    if (this.dragging === "list") {
      this.scroll = this.clampScroll(this.dragStartScroll - (y - this.dragStartY));
      const now = this.scene.time.now;
      const dt = Math.max(1, now - this.lastMoveTime);
      this.velocity = -(y - this.lastMoveY) / dt;
      this.lastMoveY = y;
      this.lastMoveTime = now;
    } else {
      this.sheet.y = SHEET_TOP + Math.max(0, y - this.dragStartY);
    }
  }

  private onPointerUp(p: Phaser.Input.Pointer): void {
    if (this.dragging === "header") {
      const dy = this.toGuY(p) - this.dragStartY;
      if (dy > CLOSE_DRAG) this.close();
      else this.scene.tweens.add({ targets: this.sheet, y: SHEET_TOP, duration: 150, ease: "Cubic.out" });
    } else if (this.dragging === "list" && this.scene.time.now - this.lastMoveTime > 80) {
      this.velocity = 0;
    }
    this.dragging = null;
  }
}
