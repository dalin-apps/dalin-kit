/**
 * The page stack's rules, alone: what each move does to the stack, which
 * way it turns, where focus goes back to, and how the drag from the edge
 * starts, picks an axis and ends.
 */
import { describe, expect, it } from "vitest";
import {
  SHEET_PAGE_MIN_MS,
  SHEET_PAGE_MS,
  backSheetPage,
  currentSheetPage,
  popToSheetPage,
  pushSheetPage,
  sheetPageAxis,
  sheetPageDragHeight,
  sheetPageEdgeStart,
  sheetPageGoesBack,
  sheetPageReturn,
  sheetPageSettleMs,
  sheetPageTurn,
  type SheetPageEntry,
} from "./sheet-pages-stack.js";

const root: readonly SheetPageEntry<string>[] = [{ id: "event", opener: null }];
const ids = (stack: readonly SheetPageEntry<string>[]) => stack.map((entry) => entry.id);

describe("the page stack", () => {
  it("opens a page over the one on show, and remembers what opened it", () => {
    const one = pushSheetPage(root, "repeat", "repeat-row");
    const two = pushSheetPage(one, "custom", "custom-row");
    expect(ids(two)).toEqual(["event", "repeat", "custom"]);
    expect(two[2]?.opener).toBe("custom-row");
    expect(currentSheetPage(two)?.id).toBe("custom");
  });

  it("opens nothing new for the page on show, and goes back to a page already on it", () => {
    const two = pushSheetPage(pushSheetPage(root, "repeat", null), "custom", null);
    expect(pushSheetPage(two, "custom", null)).toBe(two);
    expect(ids(pushSheetPage(two, "repeat", null))).toEqual(["event", "repeat"]);
    expect(ids(pushSheetPage(two, "event", null))).toEqual(["event"]);
  });

  it("goes back one page, and never past the root", () => {
    const two = pushSheetPage(pushSheetPage(root, "repeat", null), "custom", null);
    expect(ids(backSheetPage(two))).toEqual(["event", "repeat"]);
    expect(backSheetPage(root)).toBe(root);
  });

  it("goes back to a page, or to the root, in one move", () => {
    const two = pushSheetPage(pushSheetPage(root, "repeat", null), "custom", null);
    expect(ids(popToSheetPage(two))).toEqual(["event"]);
    expect(ids(popToSheetPage(two, "repeat"))).toEqual(["event", "repeat"]);
    expect(popToSheetPage(two, "guests")).toBe(two);
    expect(popToSheetPage(two, "custom")).toBe(two);
  });

  it("turns in from the right going in, and out to the right going back", () => {
    const one = pushSheetPage(root, "repeat", null);
    const two = pushSheetPage(one, "custom", null);
    expect(sheetPageTurn(root, one)).toBe(1);
    expect(sheetPageTurn(two, one)).toBe(-1);
    expect(sheetPageTurn(two, root)).toBe(-1);
    expect(sheetPageTurn(one, one)).toBe(0);
  });

  it("gives focus back to the row that opened the first page taken off", () => {
    const one = pushSheetPage(root, "repeat", "repeat-row");
    const two = pushSheetPage(one, "custom", "custom-row");
    expect(sheetPageReturn(two, one)).toBe("custom-row");
    // Done in Custom goes straight to the event: focus goes to the Repeat row there.
    expect(sheetPageReturn(two, root)).toBe("repeat-row");
    // Going in gives nothing back: the new page's title takes focus.
    expect(sheetPageReturn(one, two)).toBeNull();
    expect(sheetPageReturn(pushSheetPage(root, "repeat", null), root)).toBeNull();
  });
});

describe("the drag back from the edge", () => {
  it("starts only over the root, and only in the strip along the left edge", () => {
    expect(sheetPageEdgeStart({ depth: 1, x: 110, left: 100 })).toBe(true);
    expect(sheetPageEdgeStart({ depth: 1, x: 124, left: 100 })).toBe(true);
    expect(sheetPageEdgeStart({ depth: 1, x: 125, left: 100 })).toBe(false);
    expect(sheetPageEdgeStart({ depth: 1, x: 99, left: 100 })).toBe(false);
    expect(sheetPageEdgeStart({ depth: 0, x: 105, left: 100 })).toBe(false);
  });

  it("waits out the slop, then takes a rightward press and leaves anything else", () => {
    expect(sheetPageAxis(5, 5)).toBe("pending");
    expect(sheetPageAxis(12, 3)).toBe("x");
    expect(sheetPageAxis(6, 9)).toBe("y");
    expect(sheetPageAxis(-12, 0)).toBe("y");
    expect(sheetPageAxis(8, 8)).toBe("y");
  });

  it("goes back past a third of the width, or on a flick, and settles short of that", () => {
    expect(sheetPageGoesBack({ dx: 130, width: 390, velocity: 0 })).toBe(true);
    expect(sheetPageGoesBack({ dx: 129, width: 390, velocity: 0 })).toBe(false);
    expect(sheetPageGoesBack({ dx: 40, width: 390, velocity: 0.8 })).toBe(true);
    expect(sheetPageGoesBack({ dx: 10, width: 390, velocity: 2 })).toBe(false);
    expect(sheetPageGoesBack({ dx: 100, width: 0, velocity: 2 })).toBe(false);
  });

  it("finishes in the part of the turn's time still to go, never under the least", () => {
    expect(sheetPageSettleMs({ dx: 0, width: 390, back: true })).toBe(SHEET_PAGE_MS);
    expect(sheetPageSettleMs({ dx: 195, width: 390, back: true })).toBe(SHEET_PAGE_MS / 2);
    expect(sheetPageSettleMs({ dx: 380, width: 390, back: true })).toBe(SHEET_PAGE_MIN_MS);
    expect(sheetPageSettleMs({ dx: 97.5, width: 390, back: false })).toBe(SHEET_PAGE_MIN_MS);
    expect(sheetPageSettleMs({ dx: 390, width: 390, back: false })).toBe(SHEET_PAGE_MS);
  });

  it("moves the height from the page on show toward the one under it", () => {
    expect(sheetPageDragHeight({ dx: 0, width: 400, from: 500, to: 300 })).toBe(500);
    expect(sheetPageDragHeight({ dx: 100, width: 400, from: 500, to: 300 })).toBe(450);
    expect(sheetPageDragHeight({ dx: 900, width: 400, from: 500, to: 300 })).toBe(300);
  });
});
