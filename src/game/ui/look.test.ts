import { describe, expect, it } from "vitest";
import { CONTENT } from "../../content";
import { ERA_LOOK, cssColor, eraLook } from "./eraLook";
import { LINE_ART, drawVehicle } from "./lineArt";

type Graphics = Parameters<typeof drawVehicle>[0];

/** Records every drawing call. */
function draw(lineId: string, silhouette = false): [string, unknown[]][] {
  const calls: [string, unknown[]][] = [];
  const g = new Proxy({}, { get: (_, name) => (...args: unknown[]) => void calls.push([String(name), args]) });
  drawVehicle(g as Graphics, lineId, silhouette);
  return calls;
}

/** The drawing without its colors. */
const outline = (lineId: string) => JSON.stringify(draw(lineId).filter(([name]) => name !== "fillStyle" && name !== "lineStyle"));

describe("era looks", () => {
  it("has one for every era of the content, and no others", () => {
    expect(Object.keys(ERA_LOOK).sort()).toEqual(CONTENT.eras.map((e) => e.id).sort());
  });

  it("looks different in every era", () => {
    expect(new Set(Object.values(ERA_LOOK).map((l) => l.mood)).size).toBe(CONTENT.eras.length);
  });

  it("keeps an era's colors in repeated runs, with another light every time", () => {
    const runs = [1, 2, 3, 4].map((run) => eraLook("galaxy", run));
    expect(new Set(runs.map((l) => l.mood)).size).toBe(1);
    expect(new Set(runs.map((l) => l.light)).size).toBe(runs.length);
    expect(eraLook("galaxy", 1)).toEqual(ERA_LOOK.galaxy);
    expect(eraLook("galaxy", 1000).light).toEqual(expect.any(Number));
  });

  it("has a visible default for an unknown era", () => {
    expect(eraLook("nowhere").mood).toEqual(expect.any(Number));
  });

  it("writes colors as CSS, short ones filled up", () => {
    expect(cssColor(0x34366b)).toBe("#34366b");
    expect(cssColor(0x0000ff)).toBe("#0000ff");
  });
});

describe("vehicle drawings", () => {
  const eras = CONTENT.eras.map((e) => ({ name: e.name, ids: e.lines.map((l) => l.id) }));

  it("has one for every line of the content, and no others", () => {
    expect(Object.keys(LINE_ART).sort()).toEqual(eras.flatMap((e) => e.ids).sort());
  });

  it.each(eras)("draws $name's vehicles with different shapes and paints", ({ ids }) => {
    expect(new Set(ids.map(outline)).size).toBe(ids.length);
    expect(new Set(ids.map((id) => LINE_ART[id]!.paint)).size).toBe(ids.length);
  });

  it("draws a locked vehicle in one color", () => {
    for (const id of eras.flatMap((e) => e.ids)) {
      const colors = draw(id, true).flatMap(([name, args]) => (name === "fillStyle" ? [args[0]] : name === "lineStyle" ? [args[1]] : []));
      expect(new Set(colors).size, id).toBe(1);
    }
  });
});
