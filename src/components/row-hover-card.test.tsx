/**
 * @vitest-environment jsdom
 */
import { act, type PointerEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { all, mount, one, withDom } from "../../test/dom.js";
import { createRowHoverCard, RowHoverCard } from "./row-hover-card.js";
import { coveredArea, hoverOpening, placeHoverCard } from "./row-hover-place.js";

withDom();
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const row = (top: number) => {
  const el = document.createElement("div");
  el.getBoundingClientRect = () => ({ left: 0, right: 240, top, bottom: top + 28, width: 240, height: 28, x: 0, y: top, toJSON: () => ({}) });
  document.body.append(el);
  return el;
};

describe("the card's timing and place", () => {
  it("waits the first time and swaps a neighbour in at once", () => {
    expect(hoverOpening(Infinity)).toEqual({ waitMs: 800, warm: false });
    expect(hoverOpening(Infinity, 600)).toEqual({ waitMs: 600, warm: false });
    expect(hoverOpening(120)).toEqual({ waitMs: 0, warm: true });
    expect(hoverOpening(400)).toEqual({ waitMs: 800, warm: false });
  });

  it("sits right of the row, left near the window's edge, and on the side that covers less", () => {
    const viewport = { width: 1280, height: 800 };
    expect(placeHoverCard({ row: { left: 0, right: 240, top: 100, bottom: 128 }, width: 260, height: 90, viewport })).toEqual({ left: 254, top: 100, side: "right", arrowY: 14 });
    expect(placeHoverCard({ row: { left: 1000, right: 1200, top: 100, bottom: 128 }, width: 260, height: 90, viewport }).side).toBe("left");
    const editor = { left: 700, right: 1000, top: 0, bottom: 800 };
    expect(placeHoverCard({ row: { left: 500, right: 600, top: 100, bottom: 128 }, width: 260, height: 90, viewport, keepClear: [editor] }).side).toBe("left");
    // Pulled inside the window at the bottom, with the arrow still on the row.
    const low = placeHoverCard({ row: { left: 0, right: 240, top: 780, bottom: 808 }, width: 260, height: 90, viewport });
    expect(low.top).toBe(800 - 90 - 12);
    expect(low.arrowY).toBe(78);
    expect(coveredArea({ left: 0, right: 10, top: 0, bottom: 10 }, [{ left: 5, right: 20, top: 5, bottom: 20 }])).toBe(25);
  });
});

describe("RowHoverCard", () => {
  it("shows after the wait with an entrance, swaps a neighbour in place with none, and goes on a press", async () => {
    const source = createRowHoverCard<string>();
    await mount(<RowHoverCard source={source}>{(title) => <div className="dl-hover-card-title">{title}</div>}</RowHoverCard>);
    const first = row(100);
    const second = row(128);
    act(() => source.show("Final review (Physics)", first));
    await act(async () => vi.advanceTimersByTime(799));
    expect(one(".dl-hover-card")).toBeNull();
    await act(async () => vi.advanceTimersByTime(1));
    const card = one(".dl-hover-card")!;
    expect(card.textContent).toBe("Final review (Physics)");
    expect(card.hasAttribute("data-enter")).toBe(true);
    expect(card.getAttribute("role")).toBe("tooltip");

    act(() => source.hide());
    await act(async () => vi.advanceTimersByTime(100));
    act(() => source.show("Final review (Chem)", second));
    expect(all(".dl-hover-card")).toHaveLength(1);
    expect(one(".dl-hover-card")).toBe(card);
    expect(card.textContent).toBe("Final review (Chem)");
    expect(card.hasAttribute("data-enter")).toBe(false);
    expect(card.style.top).toBe("128px");

    await act(async () => window.dispatchEvent(new Event("pointerdown")));
    expect(card.hasAttribute("data-closing")).toBe(true);
    await act(async () => vi.advanceTimersByTime(200));
    expect(one(".dl-hover-card")).toBeNull();
    // A press ends the warm handoff: the next card waits again.
    act(() => source.show("Practice log", first));
    expect(one(".dl-hover-card")).toBeNull();
  });

  it("takes only a mouse at rest, honours enabled and its own wait", async () => {
    const source = createRowHoverCard<string>({ delayMs: 600, enabled: (t) => t !== "Untitled" });
    await mount(<RowHoverCard source={source}>{(title) => title}</RowHoverCard>);
    const el = row(40);
    const event = (pointerType: string, buttons = 0) => ({ pointerType, buttons, currentTarget: el }) as unknown as PointerEvent<HTMLElement>;
    act(() => source.rowProps("Recital setlist").onPointerEnter(event("touch")));
    act(() => source.rowProps("Recital setlist").onPointerEnter(event("mouse", 1)));
    act(() => source.rowProps("Untitled").onPointerEnter(event("mouse")));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(one(".dl-hover-card")).toBeNull();
    act(() => source.rowProps("Recital setlist").onPointerEnter(event("mouse")));
    await act(async () => vi.advanceTimersByTime(600));
    expect(one(".dl-hover-card")?.textContent).toBe("Recital setlist");
    act(() => source.rowProps("Recital setlist").onPointerLeave());
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    await act(async () => vi.advanceTimersByTime(200));
    expect(one(".dl-hover-card")).toBeNull();
  });
});
