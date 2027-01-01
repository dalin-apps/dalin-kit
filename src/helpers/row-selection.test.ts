import { describe, expect, it, vi } from "vitest";
import { clickRow, createRowSelection, EMPTY_ROW_SELECTION, removeRows, selectRange, toggleRow, type RowSelection } from "./row-selection.js";

const ORDER = ["a", "b", "c", "d", "e", "f", "g"];
const picked = (s: RowSelection) => [...s.selected].sort();

describe("row selection", () => {
  it("toggles with Ctrl and brings the open row along when a selection starts", () => {
    let s = toggleRow(EMPTY_ROW_SELECTION, "c", "a");
    expect(picked(s)).toEqual(["a", "c"]);
    expect(s.anchor).toBe("c");
    s = toggleRow(s, "c", "a");
    expect(picked(s)).toEqual(["a"]);
    expect(s.anchor).toBeNull();
    // Ctrl on the open row itself starts a selection of one.
    expect(picked(toggleRow(EMPTY_ROW_SELECTION, "a", "a"))).toEqual(["a"]);
  });

  it("takes a Shift range from the anchor, and a new range replaces only the last one, so Ctrl picks survive", () => {
    let s = toggleRow(EMPTY_ROW_SELECTION, "a");
    s = toggleRow(s, "f"); // a Ctrl pick far away
    s = toggleRow(s, "b"); // the anchor
    s = selectRange(s, "d", ORDER);
    expect(picked(s)).toEqual(["a", "b", "c", "d", "f"]);
    s = selectRange(s, "c", ORDER);
    expect(picked(s)).toEqual(["a", "b", "c", "f"]);
    // Past a Ctrl pick the range skips it and keeps it when it shrinks again.
    s = selectRange(s, "g", ORDER);
    expect(picked(s)).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
    s = selectRange(s, "b", ORDER);
    expect(picked(s)).toEqual(["a", "b", "f"]);
  });

  it("starts a Shift range at the open row, and adds a row the order doesn't know", () => {
    expect(picked(selectRange(EMPTY_ROW_SELECTION, "c", ORDER, "a"))).toEqual(["a", "b", "c"]);
    const s = selectRange(EMPTY_ROW_SELECTION, "z", ORDER, "a");
    expect(picked(s)).toEqual(["z"]);
    expect(s.anchor).toBe("z");
  });

  it("drops removed rows and forgets an anchor that went", () => {
    let s = selectRange(toggleRow(EMPTY_ROW_SELECTION, "b"), "d", ORDER);
    expect(removeRows(s, ["x"])).toBe(s);
    s = removeRows(s, ["b", "c"]);
    expect(picked(s)).toEqual(["d"]);
    expect(s.anchor).toBeNull();
    expect(s.range.size).toBe(0);
  });

  it("reads a click: Shift for a range, Ctrl or Cmd by platform, a plain click opens", () => {
    expect(clickRow(EMPTY_ROW_SELECTION, "b", {}, ORDER)).toBeNull();
    expect(clickRow(EMPTY_ROW_SELECTION, "b", { metaKey: true }, ORDER)).toBeNull();
    expect(picked(clickRow(EMPTY_ROW_SELECTION, "b", { metaKey: true }, ORDER, null, true)!)).toEqual(["b"]);
    expect(picked(clickRow(EMPTY_ROW_SELECTION, "b", { ctrlKey: true }, ORDER)!)).toEqual(["b"]);
    expect(picked(clickRow(EMPTY_ROW_SELECTION, "c", { shiftKey: true }, ORDER, "a")!)).toEqual(["a", "b", "c"]);
  });

  it("keeps one list's selection in a store that tells its listener", () => {
    const store = createRowSelection();
    const heard = vi.fn();
    store.subscribe(heard);
    expect(store.click("b", {}, ORDER)).toBe(false);
    expect(store.click("b", { ctrlKey: true }, ORDER, "a")).toBe(true);
    expect(picked(store.get())).toEqual(["a", "b"]);
    store.remove(["zzz"]);
    expect(heard).toHaveBeenCalledTimes(1);
    store.clear();
    expect(store.get()).toBe(EMPTY_ROW_SELECTION);
  });
});
