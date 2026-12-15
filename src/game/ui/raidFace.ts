/** The faces of the raided characters: simple shapes, about 112 × 112 around (0, 0). Final art comes in M10. */
import type * as Phaser from "phaser";
import type { RaidMoment } from "../raidCast";
import { COLOR } from "./theme";

type Hat = "cap" | "bun" | "bandana" | "topHat" | "chimney" | "curls" | "helmet" | "captain" | "magnet" | "ring" | "antennas" | "crown";

interface Look {
  skin: number;
  hat: Hat;
  color: number;
  extra?: "glasses" | "moustache" | "monocle" | "lashes";
}

const LOOKS: Record<string, Look> = {
  rex: { skin: 0xe8a57a, hat: "cap", color: 0xc4552d, extra: "moustache" },
  bolt: { skin: 0xf2c79b, hat: "bun", color: 0xe0b13a, extra: "glasses" },
  wrench: { skin: 0x9c6644, hat: "bandana", color: 0xd6455b, extra: "lashes" },
  diesel: { skin: 0xf0d3b8, hat: "topHat", color: 0x3c3f58, extra: "monocle" },
  piston: { skin: 0xc98d63, hat: "chimney", color: 0x8a97a8, extra: "moustache" },
  chrome: { skin: 0xd9c8ea, hat: "curls", color: 0xb9c6d8, extra: "lashes" },
  rita: { skin: 0xb57a50, hat: "helmet", color: 0xff8a3d, extra: "lashes" },
  countdown: { skin: 0xf2c79b, hat: "captain", color: 0x2f5fa8, extra: "moustache" },
  magnet: { skin: 0xd8a27c, hat: "magnet", color: 0xe5484d, extra: "glasses" },
  luna: { skin: 0xcfd6ff, hat: "ring", color: 0x8e5cf7, extra: "lashes" },
  zorp: { skin: 0x8fdc7a, hat: "antennas", color: 0x4cae4a },
  quasar: { skin: 0x9a7bf0, hat: "crown", color: 0xffc83d, extra: "lashes" },
};
const ANYONE: Look = { skin: 0xe8b48a, hat: "cap", color: 0x5f7fb8 };

type Mood = "calm" | "worried" | "shocked" | "happy" | "angry";
const MOOD: Record<RaidMoment, Mood> = { hello: "calm", again: "shocked", found: "worried", jackpot: "shocked", empty: "happy", alarm: "happy", nothing: "happy", robbed: "angry" };

export function drawFace(g: Phaser.GameObjects.Graphics, targetId: string, moment: RaidMoment): void {
  const look = Object.hasOwn(LOOKS, targetId) ? LOOKS[targetId]! : ANYONE;
  g.clear();
  g.lineStyle(4, COLOR.outline, 1);
  if (look.hat === "curls" || look.hat === "bun") drawHair(g, look);
  g.fillStyle(look.skin, 1);
  g.fillEllipse(0, 10, 76, 84);
  g.strokeEllipse(0, 10, 76, 84);
  drawMood(g, MOOD[moment]);
  drawExtra(g, look.extra);
  drawHat(g, look);
}

function drawHair(g: Phaser.GameObjects.Graphics, { hat, color }: Look): void {
  g.fillStyle(color, 1);
  const balls = hat === "bun" ? [[0, -44, 18]] : [[-36, -8, 16], [36, -8, 16], [-34, 18, 14], [34, 18, 14]];
  for (const [x, y, r] of balls as [number, number, number][]) {
    g.fillCircle(x, y, r);
    g.strokeCircle(x, y, r);
  }
}

function drawMood(g: Phaser.GameObjects.Graphics, mood: Mood): void {
  const eye = mood === "shocked" ? 11 : 8;
  for (const x of [-16, 16]) {
    g.fillStyle(COLOR.white, 1);
    g.fillCircle(x, 4, eye);
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeCircle(x, 4, eye);
    g.fillStyle(COLOR.outline, 1);
    g.fillCircle(x, 4, mood === "shocked" ? 3 : 4);
    // Brows: up at the inside when worried, down when angry.
    const tilt = mood === "angry" ? 5 : mood === "worried" || mood === "shocked" ? -5 : 0;
    const inner = x < 0 ? x + 9 : x - 9;
    const outer = x < 0 ? x - 9 : x + 9;
    g.lineStyle(4, COLOR.outline, 1);
    g.lineBetween(outer, -11 - tilt / 2, inner, -11 + tilt);
  }
  g.lineStyle(4, COLOR.outline, 1);
  if (mood === "shocked") {
    g.fillStyle(COLOR.outline, 1);
    g.fillEllipse(0, 34, 16, 20);
  } else if (mood === "happy") {
    g.fillStyle(COLOR.white, 1);
    g.beginPath();
    g.arc(0, 26, 15, 0, Math.PI, false);
    g.closePath();
    g.fillPath();
    g.strokePath();
  } else {
    // A smile, or a mouth turned down.
    const down = mood !== "calm";
    g.beginPath();
    g.arc(0, down ? 42 : 22, 13, down ? Math.PI * 1.2 : Math.PI * 0.2, down ? Math.PI * 1.8 : Math.PI * 0.8, false);
    g.strokePath();
  }
}

function drawExtra(g: Phaser.GameObjects.Graphics, extra: Look["extra"]): void {
  g.lineStyle(3, COLOR.outline, 1);
  if (extra === "glasses") {
    g.strokeCircle(-16, 4, 14);
    g.strokeCircle(16, 4, 14);
    g.lineBetween(-2, 4, 2, 4);
  } else if (extra === "monocle") {
    g.strokeCircle(16, 4, 14);
    g.lineBetween(28, 12, 32, 36);
  } else if (extra === "moustache") {
    g.fillStyle(COLOR.outline, 1);
    g.fillEllipse(-9, 21, 20, 8);
    g.fillEllipse(9, 21, 20, 8);
  } else if (extra === "lashes") {
    for (const side of [-1, 1]) {
      g.lineBetween(side * 23, 0, side * 29, -4);
      g.lineBetween(side * 24, 4, side * 31, 3);
    }
  }
}

function drawHat(g: Phaser.GameObjects.Graphics, { hat, color }: Look): void {
  g.fillStyle(color, 1);
  g.lineStyle(4, COLOR.outline, 1);
  const box = (x: number, y: number, w: number, h: number, r = 4) => {
    g.fillRoundedRect(x, y, w, h, r);
    g.strokeRoundedRect(x, y, w, h, r);
  };
  const ball = (x: number, y: number, r: number) => {
    g.fillCircle(x, y, r);
    g.strokeCircle(x, y, r);
  };
  switch (hat) {
    case "cap":
      box(-36, -42, 72, 24, 12);
      box(10, -26, 44, 8);
      break;
    case "bandana":
      box(-38, -36, 76, 18, 8);
      g.fillTriangle(36, -28, 56, -38, 52, -16);
      g.strokeTriangle(36, -28, 56, -38, 52, -16);
      break;
    case "topHat":
      box(-26, -58, 52, 34);
      box(-42, -28, 84, 9);
      break;
    case "chimney":
      box(-16, -60, 32, 34);
      box(-34, -30, 68, 10);
      break;
    case "helmet":
      g.lineStyle(9, color, 1);
      g.strokeCircle(0, 6, 50);
      g.lineStyle(3, COLOR.outline, 1);
      g.strokeCircle(0, 6, 55);
      break;
    case "captain":
      box(-40, -46, 80, 20, 8);
      box(-32, -28, 64, 9);
      g.fillStyle(0xffc83d, 1);
      ball(0, -36, 6);
      break;
    case "magnet":
      for (const x of [-30, 14]) box(x, -60, 16, 34);
      box(-30, -34, 60, 14);
      break;
    case "ring":
      g.lineStyle(7, color, 1);
      g.strokeEllipse(0, -30, 104, 22);
      break;
    case "antennas":
      for (const x of [-20, 20]) {
        g.lineBetween(x, -26, x * 1.4, -48);
        ball(x * 1.4, -50, 8);
      }
      break;
    case "crown":
      g.fillTriangle(-34, -24, -34, -56, -12, -24);
      g.fillTriangle(-18, -24, 0, -60, 18, -24);
      g.fillTriangle(34, -24, 34, -56, 12, -24);
      g.strokeTriangle(-34, -24, -34, -56, -12, -24);
      g.strokeTriangle(-18, -24, 0, -60, 18, -24);
      g.strokeTriangle(34, -24, 34, -56, 12, -24);
      box(-36, -30, 72, 12);
      break;
    case "curls":
    case "bun":
      box(-30, -38, 60, 14, 7);
      break;
  }
}
