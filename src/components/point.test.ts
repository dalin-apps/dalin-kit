import { describe, expect, it } from "vitest";
import { pointOutline } from "./point.js";

/** The numbers in a path, in order. */
const numbers = (path: string) => (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe("pointOutline", () => {
  it("draws a plain rounded box when there is no side", () => {
    const path = pointOutline(100, 40, 10, null, 50, 8.49, 0, 0);
    expect(path).not.toContain("Q");
    expect(path.match(/A /g)).toHaveLength(4);
    expect(path.startsWith("M 10 0")).toBe(true);
    expect(path.endsWith("Z")).toBe(true);
  });

  it("puts the tip half the diagonal out from the edge the point stands on", () => {
    // A menu below its control points up from its top edge.
    const up = pointOutline(100, 40, 10, "bottom", 30, 8.49, 0, 0);
    expect(up).toContain("Q 30 -8.49");
    expect(up).toContain("L 21.51 0");
    expect(up).toContain("L 38.49 0");
    // Above its control it points down from its bottom edge.
    expect(pointOutline(100, 40, 10, "top", 30, 8.49, 0, 0)).toContain("Q 30 48.49");
    // Beside it, from the side that faces the control.
    expect(pointOutline(100, 40, 10, "right", 20, 8.49, 0, 0)).toContain("Q -8.49 20");
    expect(pointOutline(100, 40, 10, "left", 20, 8.49, 0, 0)).toContain("Q 108.49 20");
  });

  it("moves the line in by its width and keeps the point's edges parallel", () => {
    const inner = pointOutline(100, 40, 10, "bottom", 30, 8.49, 1, 0);
    const shrunk = 8.49 - (Math.SQRT2 - 1);
    expect(inner).toContain(`L ${Number((30 - shrunk).toFixed(2))} 1`);
    expect(inner).toContain(`Q 30 ${Number((1 - shrunk).toFixed(2))}`);
    expect(inner).toContain("A 9 9 0 0 1");
  });

  it("shifts every point by the origin", () => {
    const at = numbers(pointOutline(100, 40, 10, "bottom", 30, 8.49, 0, 0));
    const moved = numbers(pointOutline(100, 40, 10, "bottom", 30, 8.49, 0, 11));
    expect(moved.length).toBe(at.length);
    expect(moved[0]).toBeCloseTo(at[0]! + 11);
    expect(moved[1]).toBeCloseTo(at[1]! + 11);
  });
});
