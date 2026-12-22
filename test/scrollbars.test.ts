// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { installScrollbars } from "../src/scrollbars.js";

let stop: () => void;
let pane: HTMLDivElement;

beforeEach(() => {
  vi.useFakeTimers();
  stop = installScrollbars();
  pane = document.createElement("div");
  pane.style.overflowX = pane.style.overflowY = "auto";
  document.body.append(pane);
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => pane });
  for (const [key, value] of Object.entries({
    offsetWidth: 200, offsetHeight: 200, clientWidth: 200, clientHeight: 200,
    scrollWidth: 800, scrollHeight: 800,
  })) Object.defineProperty(pane, key, { value });
  pane.getBoundingClientRect = () => new DOMRect(0, 0, 200, 200);
  pane.setPointerCapture = vi.fn();
  pane.scrollTo = vi.fn();
});

afterEach(() => {
  stop();
  pane.remove();
  Reflect.deleteProperty(document, "elementFromPoint");
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function pointer(type: string, clientX: number, clientY: number) {
  return pane.dispatchEvent(new PointerEvent(type, {
    clientX, clientY, pointerId: 1, isPrimary: true, pointerType: "mouse", bubbles: true, cancelable: true,
  }));
}

it.each(["vertical", "horizontal"])("grabs the %s thumb without a prior hover", (axis) => {
  const vertical = axis === "vertical";
  expect(pointer("pointerdown", vertical ? 195 : 12, vertical ? 12 : 195)).toBe(false);
  pointer("pointermove", 100, 100);
  expect(pane.scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({
    [vertical ? "top" : "left"]: expect.any(Number),
  }));
  expect(vi.mocked(pane.scrollTo).mock.calls.at(-1)?.[0]).toMatchObject({ behavior: "instant" });
  pointer("pointercancel", 100, 100);
  expect(pane.style.scrollSnapType).toBe("");
  vi.advanceTimersByTime(800);
  expect(document.querySelector("[data-dl-scrollbars]")).toBeNull();
});

it("leaves content and the kit viewport to their own pointer handlers", () => {
  expect(pointer("pointerdown", 50, 50)).toBe(true);
  pane.dataset.slot = "scroll-area-viewport";
  expect(pointer("pointerdown", 195, 15)).toBe(true);
  expect(pane.setPointerCapture).not.toHaveBeenCalled();
});

it("removes the overlay and event listeners on unmount", () => {
  pane.dispatchEvent(new Event("scroll"));
  expect(document.querySelector("[data-dl-scrollbars]")).toBeTruthy();
  stop();
  pane.dispatchEvent(new Event("scroll"));
  expect(document.querySelector("[data-dl-scrollbars]")).toBeNull();
});

it.each([true, false])("keeps both tracks draggable at full width with mobile=%s", (mobile) => {
  stop();
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: mobile && query.includes("pointer: coarse"),
  }));
  stop = installScrollbars();
  pane.dispatchEvent(new Event("scroll"));
  const thumbs = document.querySelector("[data-dl-scrollbars]")!.shadowRoot!.children;
  const thickness = mobile ? "3px" : "7px";
  expect((thumbs[0] as HTMLElement).style.width).toBe(thickness);
  expect((thumbs[1] as HTMLElement).style.height).toBe(thickness);
  expect(pointer("pointerdown", 191, 10)).toBe(false);
  pointer("pointerup", 191, 10);
  expect(pointer("pointerdown", 10, 191)).toBe(false);
});

it("starts the vertical scrollbar below an overlaying or sticky header", () => {
  const header = document.createElement("header");
  const icon = document.createElement("button");
  header.append(icon);
  header.getBoundingClientRect = () => new DOMRect(0, 0, 200, 54);
  document.body.append(header);
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: (_x: number, y: number) => (y < 54 ? icon : pane),
  });
  try {
    pane.dispatchEvent(new Event("scroll"));
    const thumb = document.querySelector("[data-dl-scrollbars]")!.shadowRoot!.children[0] as HTMLElement;
    expect(thumb.style.transform).toBe("translate(192px,55px)");
    // Tapping inside the header's right edge is not stolen by the scrollbar.
    expect(pointer("pointerdown", 195, 24)).toBe(true);
    expect(pointer("pointerdown", 195, 60)).toBe(false);
    pointer("pointerup", 195, 60);
  } finally {
    header.remove();
  }

  const sticky = document.createElement("div");
  sticky.style.position = "sticky";
  sticky.getBoundingClientRect = () => new DOMRect(0, 0, 200, 40);
  pane.append(sticky);
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: (_x: number, y: number) => (y < 40 ? sticky : pane),
  });
  try {
    pane.dispatchEvent(new Event("scroll"));
    const thumb = document.querySelector("[data-dl-scrollbars]")!.shadowRoot!.children[0] as HTMLElement;
    expect(thumb.style.transform).toBe("translate(192px,41px)");
  } finally {
    sticky.remove();
  }
});

it("cancels an ancestor's CSS zoom on the paint layer", () => {
  // A frame that zooms its own root (notes' html reading zoom) would otherwise
  // scale the screen-pixel thumbs a second time.
  Object.defineProperty(document.body, "currentCSSZoom", { configurable: true, value: 0.8 });
  pane.dispatchEvent(new Event("scroll"));
  const layer = document.querySelector<HTMLElement>("[data-dl-scrollbars]")!;
  expect(layer.style.zoom).toBe(String(1 / 0.8));
  Reflect.deleteProperty(document.body, "currentCSSZoom");
  pane.dispatchEvent(new Event("scroll"));
  expect(layer.style.zoom).toBe("");
});
