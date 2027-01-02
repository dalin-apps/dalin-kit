/**
 * Markup's pure half: the paths, the arrow, a label's place and direction,
 * what Erase takes, the keys and the copy's name and type.
 */
import { describe, expect, it } from "vitest";
import {
  arrowMark,
  markAt,
  markedName,
  markupKey,
  markupType,
  placeLabel,
  strokePath,
  textDirection,
  type Mark,
} from "./image-markup.js";

const picture = { width: 1000, height: 600 };

describe("strokePath", () => {
  it("is empty with no points and a dot for one", () => {
    expect(strokePath([])).toBe("");
    expect(strokePath([{ x: 10, y: 20 }])).toBe("M 10 20 l 0.01 0");
  });
  it("runs through the midpoints, with each point as a curve's control", () => {
    expect(
      strokePath([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ]),
    ).toBe("M 0 0 Q 10 0 10 5 L 10 10");
  });
  it("rounds to a tenth of a pixel", () => {
    expect(strokePath([{ x: 1.234, y: 5.678 }, { x: 2, y: 2 }])).toBe("M 1.2 5.7 L 2 2");
  });
});

describe("arrowMark", () => {
  it("draws nothing shorter than the stroke is wide", () => {
    expect(arrowMark({ x: 100, y: 100 }, { x: 103, y: 100 }, 5, picture)).toBeNull();
  });
  it("draws the shaft, then both wings meeting at the tip", () => {
    const arrow = arrowMark({ x: 100, y: 100 }, { x: 300, y: 100 }, 5, picture)!;
    expect(arrow.tip).toEqual({ x: 300, y: 100 });
    expect(arrow.path.startsWith("M 100 100 L 300 100 M ")).toBe(true);
    expect(arrow.path.match(/L 300 100/g)).toHaveLength(2);
    // The head is 4.5 strokes long, behind the tip.
    const wing = arrow.path.split(" M ")[1]!.split(" ").map(Number);
    expect(wing[0]).toBeCloseTo(300 - 22.5 * Math.cos(Math.PI / 7), 0);
  });
  it("keeps the tip inside the picture when the drag leaves it", () => {
    const arrow = arrowMark({ x: 900, y: 300 }, { x: 1100, y: 300 }, 5, picture)!;
    expect(arrow.tip).toEqual({ x: 1000, y: 300 });
  });
  it("never lets a short arrow's head outgrow it", () => {
    const arrow = arrowMark({ x: 100, y: 100 }, { x: 120, y: 100 }, 5, picture)!;
    const wing = arrow.path.split(" M ")[1]!.split(" ").map(Number);
    expect(120 - wing[0]!).toBeLessThan(12.5);
  });
});

describe("textDirection", () => {
  it("reads Latin left to right and Hebrew or Arabic right to left", () => {
    expect(textDirection("Move this mic")).toBe("ltr");
    expect(textDirection("הזז את המיקרופון")).toBe("rtl");
    expect(textDirection("انقل الميكروفون")).toBe("rtl");
  });
  it("goes by the words, so an Arabic label opening with an English name stays right to left", () => {
    expect(textDirection("Shure انقل الميكروفون هنا")).toBe("rtl");
  });
  it("gives a tie to the first word, and nothing to text with no letters", () => {
    expect(textDirection("Mic مايك")).toBe("ltr");
    expect(textDirection("12 → 3")).toBeUndefined();
  });
});

describe("placeLabel", () => {
  const metrics = { width: 100, ascent: 15, descent: 5 };
  it("starts a left-to-right label at the press and centres it on the press's height", () => {
    const placed = placeLabel({ x: 200, y: 300 }, "ltr", metrics, 20, picture);
    expect(placed.x).toBe(200);
    expect(placed.y).toBe(305);
    expect(placed.size).toBe(20);
  });
  it("ends a right-to-left label at the press, so it runs left from it", () => {
    const placed = placeLabel({ x: 200, y: 300 }, "rtl", metrics, 20, picture);
    expect(placed.x).toBe(100);
    expect(placed.bounds.x + placed.bounds.width).toBeCloseTo(200 + 20 / 14, 5);
  });
  it("moves a label back inside the picture at an edge", () => {
    expect(placeLabel({ x: 980, y: 300 }, "ltr", metrics, 20, picture).x).toBeLessThanOrEqual(900);
    expect(placeLabel({ x: 20, y: 300 }, "rtl", metrics, 20, picture).x).toBeGreaterThan(0);
    expect(placeLabel({ x: 200, y: 2 }, "ltr", metrics, 20, picture).y).toBeGreaterThanOrEqual(15);
  });
  it("shrinks a label wider than the picture to fit it", () => {
    const placed = placeLabel({ x: 0, y: 50 }, "ltr", { width: 2000, ascent: 15, descent: 5 }, 20, picture);
    expect(placed.size).toBeLessThan(10);
    expect(placed.bounds.x + placed.bounds.width).toBeLessThanOrEqual(1000.01);
  });
});

describe("markAt", () => {
  const marks: Mark[] = [
    { kind: "draw", id: 1, color: "#fff", width: 5, path: "", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] },
    { kind: "arrow", id: 2, color: "#fff", width: 5, path: "", points: [{ x: 50, y: -50 }, { x: 50, y: 50 }] },
    { kind: "text", id: 3, color: "#fff", size: 20, text: "Here", dir: "ltr", x: 300, y: 300, bounds: { x: 300, y: 285, width: 60, height: 20 } },
    { kind: "draw", id: 4, color: "#fff", width: 5, path: "", points: [{ x: 500, y: 500 }] },
  ];
  it("takes the newest mark under the press, so the one on top goes first", () => {
    expect(markAt(marks, { x: 50, y: 0 }, 8)).toBe(1);
  });
  it("hits a stroke within reach of its line, and misses past it", () => {
    expect(markAt(marks, { x: 20, y: 7 }, 8)).toBe(0);
    expect(markAt(marks, { x: 20, y: 12 }, 8)).toBe(-1);
  });
  it("hits a label anywhere in its box, and a dot around its point", () => {
    expect(markAt(marks, { x: 340, y: 290 }, 8)).toBe(2);
    expect(markAt(marks, { x: 504, y: 504 }, 8)).toBe(3);
  });
});

describe("markupKey", () => {
  it("picks the tools on D, A, T and E, in either case", () => {
    expect(markupKey({ key: "d" })).toEqual({ tool: "draw" });
    expect(markupKey({ key: "a" })).toEqual({ tool: "arrow" });
    expect(markupKey({ key: "T" })).toEqual({ tool: "text" });
    expect(markupKey({ key: "e" })).toEqual({ tool: "erase" });
  });
  it("undoes on Ctrl or ⌘ Z and keeps a copy on Enter", () => {
    expect(markupKey({ key: "z", ctrlKey: true })).toEqual({ action: "undo" });
    expect(markupKey({ key: "z", metaKey: true })).toEqual({ action: "undo" });
    expect(markupKey({ key: "Enter" })).toEqual({ action: "done" });
  });
  it("leaves every other key alone, a tool's key with a modifier too", () => {
    expect(markupKey({ key: "z", ctrlKey: true, shiftKey: true })).toBeNull();
    expect(markupKey({ key: "d", ctrlKey: true })).toBeNull();
    expect(markupKey({ key: "x" })).toBeNull();
    expect(markupKey({ key: "Escape" })).toBeNull();
  });
});

describe("markupType and markedName", () => {
  it("keeps a JPEG or a WebP, turns a HEIC into a JPEG and anything else into a PNG", () => {
    expect(markupType("image/jpeg", "a.jpg")).toBe("image/jpeg");
    expect(markupType("image/webp", "a.webp")).toBe("image/webp");
    expect(markupType("", "IMG_0042.HEIC")).toBe("image/jpeg");
    expect(markupType("image/png", "plot.png")).toBe("image/png");
    expect(markupType("image/gif", "a.gif")).toBe("image/png");
    expect(markupType("application/octet-stream", "stage.jpeg")).toBe("image/jpeg");
  });
  it("names the copy after the original, with the extension of its type", () => {
    expect(markedName("Chapel stage.jpg", "image/jpeg")).toBe("Chapel stage marked.jpg");
    expect(markedName("Chapel stage.JPEG", "image/jpeg")).toBe("Chapel stage marked.JPEG");
    expect(markedName("IMG_0042.HEIC", "image/jpeg")).toBe("IMG_0042 marked.jpg");
    expect(markedName("scan.tiff", "image/png")).toBe("scan marked.png");
    expect(markedName("no extension", "image/png")).toBe("no extension marked.png");
  });
});
