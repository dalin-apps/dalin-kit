/**
 * @vitest-environment jsdom
 *
 * The edge of a tucked stack is a target (0.19, from mail's pass). A card
 * tucked behind the phone's pill shows its top edge above the pill and
 * takes no pointer, and the band's box stops at the pill's top line, so a
 * tap on that edge went to the page under the toast: on mail it opened the
 * message there. The band now reaches up over the strip (`data-peek`), and
 * the tap fans the stack. jsdom lays nothing out, so these read when the
 * band marks the strip and what toast.css draws for the mark.
 */
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { readCss, ruleFor, rulesWith } from "../../test/css.js";
import { ToastBand, peekOf } from "./toast-band.js";
import { registerToastDock } from "./toast-dock.js";
import { readToastsExpanded, setToastFlying, setToastsExpanded } from "./toast-stack.js";
import { PINNED_TOAST, Toaster } from "./toaster.js";

const css = readCss("toast");

describe("peekOf", () => {
  const tucked = { onLine: false, expanded: false, flying: false, pins: 0, count: 1 };

  it("covers the cards' edge while a stack is tucked behind the pill", () => {
    expect(peekOf(tucked)).toBe("cards");
    expect(peekOf({ ...tucked, count: 5 })).toBe("cards");
  });

  it("stands down with no toast", () => {
    expect(peekOf({ ...tucked, count: 0 })).toBeNull();
  });

  it("stands down while the stack is fanned out, where each toast takes its own taps", () => {
    expect(peekOf({ ...tucked, expanded: true })).toBeNull();
  });

  it("stands down while a toast is in flight, when no edge is at rest", () => {
    expect(peekOf({ ...tucked, flying: true })).toBeNull();
  });

  it("stands down over a line, where the band lies on the slivers already", () => {
    expect(peekOf({ ...tucked, onLine: true })).toBeNull();
  });

  it("keeps to the gap under a pinned toast, where the card behind it shows", () => {
    expect(peekOf({ ...tucked, pins: 1, count: 2 })).toBe("low");
    expect(peekOf({ ...tucked, pins: 1, count: 4 })).toBe("low");
    expect(peekOf({ ...tucked, pins: 2, count: 3 })).toBe("low");
  });

  it("has nothing to cover under a pinned toast alone, or under pins alone", () => {
    expect(peekOf({ ...tucked, pins: 1, count: 1 })).toBeNull();
    expect(peekOf({ ...tucked, pins: 2, count: 2 })).toBeNull();
    expect(peekOf({ ...tucked, pins: 3, count: 3 })).toBeNull();
  });
});

describe("<ToastBand>, the strip over a tucked stack", () => {
  let host: HTMLElement;
  let root: Root;
  const undo: Array<() => void> = [];

  beforeAll(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("max-width"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
  });

  beforeEach(async () => {
    vi.useFakeTimers();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root.render(createElement("div", null, createElement(Toaster, { key: "t" }), createElement(ToastBand, { key: "b" })));
    });
  });

  afterEach(async () => {
    await act(async () => {
      toast.dismiss();
      setToastsExpanded(false);
      while (undo.length) undo.pop()?.();
      vi.advanceTimersByTime(1000);
      root.unmount();
    });
    host.remove();
    vi.useRealTimers();
  });

  async function raise(fire: () => void = () => toast("hello")) {
    await act(async () => {
      fire();
    });
    await act(async () => {
      vi.advanceTimersByTime(20);
    });
  }
  /** Lets the announce and the dive run out, so the stack is at rest behind the pill. */
  async function tucked() {
    await act(async () => {
      vi.advanceTimersByTime(4000 + 720);
    });
  }
  const band = () => document.querySelector<HTMLButtonElement>(".toast-band");
  const peek = () => band()?.getAttribute("data-peek") ?? null;
  const cards = () => band()?.style.getPropertyValue("--toast-band-cards") ?? "";

  it("marks the strip once a toast is tucked, as tall as one card", async () => {
    await raise();
    await tucked();
    expect(peek()).toBe("cards");
    expect(cards()).toBe("1");
  });

  it("does not mark it while the toast is announcing above the pill", async () => {
    await raise();
    expect(band()).not.toBeNull();
    expect(peek()).toBeNull();
    expect(cards()).toBe("");
  });

  it("grows with the stack, to the three cards that show and no further", async () => {
    await raise();
    await tucked();
    await raise(() => toast("two"));
    await tucked();
    expect(cards()).toBe("2");
    await raise(() => toast("three"));
    await raise(() => toast("four"));
    await tucked();
    expect(peek()).toBe("cards");
    expect(cards()).toBe("3");
  });

  it("stands down while a later toast is in flight, and comes back when it lands", async () => {
    await raise();
    await tucked();
    await raise(() => toast("two"));
    expect(peek()).toBeNull();
    await tucked();
    expect(peek()).toBe("cards");
  });

  it("follows the toaster's clock: the flight is mirrored, and the band reads it", async () => {
    await raise();
    await tucked();
    await act(async () => {
      setToastFlying(true);
    });
    expect(peek()).toBeNull();
    await act(async () => {
      setToastFlying(false);
    });
    expect(peek()).toBe("cards");
  });

  it("fans the stack on a tap, as a tap beside the pill does, and stands down while it is out", async () => {
    await raise();
    await tucked();
    // The strip is the button's own ::before, so a tap on it is the button's click.
    await act(async () => {
      band()!.click();
    });
    expect(readToastsExpanded()).toBe(true);
    expect(band()!.getAttribute("aria-expanded")).toBe("true");
    expect(peek()).toBeNull();
    await act(async () => {
      band()!.click();
    });
    expect(readToastsExpanded()).toBe(false);
    expect(peek()).toBe("cards");
  });

  it("is gone with the last toast", async () => {
    await raise(() => toast("bye", { id: "bye" }));
    await tucked();
    expect(peek()).toBe("cards");
    await act(async () => {
      toast.dismiss("bye");
      vi.advanceTimersByTime(1000);
    });
    expect(band()).toBeNull();
  });

  it("has nothing to mark under a pinned toast alone", async () => {
    await raise(() => toast("Sending", { className: PINNED_TOAST, duration: Infinity }));
    await tucked();
    expect(band()).not.toBeNull();
    expect(peek()).toBeNull();
  });

  it("marks the gap under a pinned toast when a card is tucked behind it", async () => {
    await raise();
    await tucked();
    await raise(() => toast("Sending", { className: PINNED_TOAST, duration: Infinity }));
    await tucked();
    expect(peek()).toBe("low");
  });

  it("leaves a band on a line as it was: it lies on the slivers already", async () => {
    await act(async () => {
      undo.push(registerToastDock(null, { kind: "line", line: 100, rank: 35 }));
    });
    await raise();
    await tucked();
    expect(band()!.classList.contains("toast-band-line")).toBe(true);
    expect(peek()).toBeNull();
    expect(cards()).toBe("1");
  });
});

describe("toast.css, the strip", () => {
  const strip = ruleFor(css, ".toast-band[data-peek]::before");

  it("is part of the band: a box of the button's own, standing on its top line", () => {
    expect(strip).toContain('content: ""');
    expect(strip).toContain("position: absolute");
    expect(strip).toContain("bottom: 100%");
    // The band is the box it stands on.
    expect(ruleFor(css, ".toast-band")).toContain("position: fixed");
  });

  it("is the pill's width, centred as the stack is", () => {
    expect(strip).toContain("left: calc(50% - var(--dl-bar-w) / 2)");
    expect(strip).toContain("width: var(--dl-bar-w)");
  });

  it("is as tall as the cards showing, at the stack's own 16px a card", () => {
    expect(strip).toContain("height: calc(var(--toast-band-cards, 1) * 16px)");
    expect(css).toMatch(/--notif-peek:\s*16px;/);
  });

  it("is the gap under a pinned toast, which stands 14px over the pill", () => {
    expect(ruleFor(css, '.toast-band[data-peek="low"]::before')).toBe("height: 14px;");
    expect(css).toMatch(/--notif-floor:\s*calc\(var\(--dl-bar-h\) \+ 14px\);/);
  });

  it("paints nothing, so the tucked stack looks as it did", () => {
    for (const [selector, body] of rulesWith(css, "[data-peek")) {
      expect(body, selector).not.toMatch(/background|border|box-shadow|outline|opacity|filter/);
    }
  });

  it("takes the pointer: nothing switches its pointer events off", () => {
    for (const [, body] of rulesWith(css, "[data-peek")) expect(body).not.toContain("pointer-events");
    expect(ruleFor(css, ".toast-band")).not.toContain("pointer-events");
    expect(ruleFor(css, ".toast-band")).not.toContain("overflow");
  });

  it("never moves: no animation or transition on the strip", () => {
    for (const [, body] of rulesWith(css, "[data-peek")) expect(body).not.toMatch(/animation|transition/);
  });

  it("is only ever the two rules", () => {
    expect(rulesWith(css, "[data-peek").map(([selector]) => selector)).toEqual([
      ".toast-band[data-peek]::before",
      '.toast-band[data-peek="low"]::before',
    ]);
  });

  it("sits over the tucked cards, under the pill and its controls", () => {
    expect(ruleFor(css, ".toast-band")).toContain("z-index: calc(var(--dl-bar-z) - 1)");
  });
});
