/**
 * @vitest-environment jsdom
 *
 * Where a context menu lands when it does not fit at the pointer (0.19). It
 * slides along the edge it would cross, only as far as it must, where the
 * menu Base UI places flips to stand wholly above or beside the pointer.
 * Runs the real positioner in jsdom over a window and a menu of a set size.
 */
import { act, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { readCss, ruleFor } from "../../test/css.js";
import { mount, one, settle, withDom } from "../../test/dom.js";
import { CONTEXT_MENU_SLIDE, ContextMenu, ContextMenuContent, ContextMenuTrigger } from "./context-menu.js";
import type { ContextMenuContentProps } from "./context-menu.js";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "./menu.js";

withDom();

const css = readCss("menu");

const rect = (x: number, y: number, w: number, h: number) =>
  ({ x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, toJSON() {} }) as DOMRect;

const WINDOW = { width: 1440, height: 900 };
const MENU = { width: 200, height: 291 };

/** Opens the row's menu with a right click at a point, in a 1440 by 900 window, and reads where the menu's box starts. */
async function openedAt(
  point: { x: number; y: number },
  { modal, menu = MENU, ...content }: { modal?: boolean; menu?: { width: number; height: number } } & Partial<ContextMenuContentProps> = {},
): Promise<{ left: number; top: number; right: number; bottom: number; side: string | null }> {
  const real = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    if (this.matches(".dl-menu-positioner")) return rect(0, 0, menu.width, menu.height);
    return real.call(this);
  };
  // The positioner measures the menu by its offset size, which jsdom has none of.
  const sized = (side: "width" | "height") => ({
    configurable: true,
    get(this: HTMLElement) {
      return this.matches(".dl-menu-positioner") ? menu[side] : 0;
    },
  });
  const offsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth")!;
  const offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!;
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", sized("width"));
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", sized("height"));
  // jsdom's viewport is 0 by 0, and a menu with no room has nowhere to slide.
  const page = document.documentElement;
  Object.defineProperty(page, "clientWidth", { value: WINDOW.width, configurable: true });
  Object.defineProperty(page, "clientHeight", { value: WINDOW.height, configurable: true });
  try {
    const tree: ReactNode = (
      <ContextMenu key={`${point.x},${point.y},${String(modal)}`} modal={modal}>
        <ContextMenuTrigger className="row">Thanksgiving plans</ContextMenuTrigger>
        <ContextMenuContent {...content}>
          <MenuItem>Reply</MenuItem>
          <MenuItem>Archive</MenuItem>
        </ContextMenuContent>
      </ContextMenu>
    );
    await mount(tree);
    const at = { clientX: point.x, clientY: point.y };
    await act(async () => {
      const row = one(".row")!;
      for (const name of ["pointerdown", "mousedown"]) row.dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true, button: 2, ...at }));
      row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, ...at }));
      for (const name of ["pointerup", "mouseup"]) row.dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true, button: 2, ...at }));
    });
    await settle(80);
    const positioner = one(".dl-menu-positioner")!;
    const [, x, y] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(positioner.style.transform)!;
    const [left, top] = [Number(x), Number(y)];
    return { left, top, right: left + menu.width, bottom: top + menu.height, side: positioner.getAttribute("data-side") };
  } finally {
    Element.prototype.getBoundingClientRect = real;
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", offsetWidth);
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", offsetHeight);
    delete (page as { clientWidth?: number }).clientWidth;
    delete (page as { clientHeight?: number }).clientHeight;
  }
}

describe("<ContextMenuContent>, where the menu lands", () => {
  it("opens from the pointer's corner where it fits", async () => {
    const at = await openedAt({ x: 390, y: 300 });
    expect(at.left).toBe(392);
    expect(at.top).toBe(295);
    expect(at.side).toBe("bottom");
  });

  it("slides up only as far as it must near the bottom of the window", async () => {
    // mail's measurement: a 291px menu opened at y 700 in a 900px window
    // flipped to stand at 414, and a slide puts its top at 601.
    const at = await openedAt({ x: 390, y: 700 });
    expect(at.top).toBe(601);
    expect(at.bottom).toBe(WINDOW.height - 8);
    expect(at.left).toBe(392);
    expect(at.side).toBe("bottom");
  });

  it("ends 8px inside the window even when opened on its last line", async () => {
    const at = await openedAt({ x: 390, y: 897 });
    expect(at.bottom).toBe(WINDOW.height - 8);
  });

  it("slides left the same way near the right edge", async () => {
    const at = await openedAt({ x: 1400, y: 300 });
    expect(at.right).toBe(WINDOW.width - 8);
    expect(at.top).toBe(295);
  });

  it("slides both ways in the corner", async () => {
    const at = await openedAt({ x: 1436, y: 896 });
    expect(at.right).toBe(WINDOW.width - 8);
    expect(at.bottom).toBe(WINDOW.height - 8);
  });

  it("moves it no further than the room it lacks", async () => {
    // 40px short of fitting: the menu moves 40px, not its whole height.
    const fits = WINDOW.height - 8 - MENU.height;
    const at = await openedAt({ x: 390, y: fits + 5 + 40 });
    expect(at.top).toBe(fits);
  });

  it("does the same in Base UI's own modal menu", async () => {
    const at = await openedAt({ x: 390, y: 700 }, { modal: true });
    expect(at.bottom).toBe(WINDOW.height - 8);
    expect(at.side).toBe("bottom");
  });

  it("keeps the padding an app passes", async () => {
    const at = await openedAt({ x: 390, y: 700 }, { collisionPadding: 16 });
    expect(at.bottom).toBe(WINDOW.height - 16);
  });

  it("flips as Base UI's menu does when the app asks for that", async () => {
    const at = await openedAt({ x: 390, y: 700 }, { collisionAvoidance: { side: "flip", align: "flip" } });
    expect(at.side).toBe("top");
    expect(at.bottom).toBeLessThanOrEqual(705);
  });

  it("names the slide for an app to build on", () => {
    expect(CONTEXT_MENU_SLIDE).toEqual({ side: "shift", align: "shift", fallbackAxisSide: "none" });
  });
});

describe("<MenuContent>, a menu an app opens at a point of its own", () => {
  /** Drive's shape: a <Menu> the app holds open, anchored to the point of a right click. */
  async function anchoredAt(point: { x: number; y: number }, slide: boolean): Promise<{ top: number; bottom: number; side: string | null }> {
    const real = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.matches(".dl-menu-positioner")) return rect(0, 0, MENU.width, MENU.height);
      return real.call(this);
    };
    const sized = (side: "width" | "height") => ({
      configurable: true,
      get(this: HTMLElement) {
        return this.matches(".dl-menu-positioner") ? MENU[side] : 0;
      },
    });
    const offsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth")!;
    const offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!;
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", sized("width"));
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", sized("height"));
    const page = document.documentElement;
    Object.defineProperty(page, "clientWidth", { value: WINDOW.width, configurable: true });
    Object.defineProperty(page, "clientHeight", { value: WINDOW.height, configurable: true });
    try {
      const anchor = { getBoundingClientRect: () => rect(point.x, point.y, 0, 0) };
      await mount(
        <Menu key={`${point.y},${String(slide)}`} open modal={false}>
          <MenuTrigger render={<span hidden />} nativeButton={false} tabIndex={-1} aria-hidden />
          <MenuContent anchor={anchor} arrow={false} sideOffset={0} {...(slide ? { collisionAvoidance: CONTEXT_MENU_SLIDE, sticky: true } : {})}>
            <MenuItem>Open</MenuItem>
          </MenuContent>
        </Menu>,
      );
      await settle(80);
      const positioner = one(".dl-menu-positioner")!;
      const top = Number(/translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(positioner.style.transform)![2]);
      return { top, bottom: top + MENU.height, side: positioner.getAttribute("data-side") };
    } finally {
      Element.prototype.getBoundingClientRect = real;
      Object.defineProperty(HTMLElement.prototype, "offsetWidth", offsetWidth);
      Object.defineProperty(HTMLElement.prototype, "offsetHeight", offsetHeight);
      delete (page as { clientWidth?: number }).clientWidth;
      delete (page as { clientHeight?: number }).clientHeight;
    }
  }

  it("flips as it did unless the app asks for the slide", async () => {
    const at = await anchoredAt({ x: 390, y: 700 }, false);
    expect(at.side).toBe("top");
    expect(at.bottom).toBe(700);
  });

  it("slides with CONTEXT_MENU_SLIDE and sticky, to 8px inside the window", async () => {
    const at = await anchoredAt({ x: 390, y: 700 }, true);
    expect(at.side).toBe("bottom");
    expect(at.bottom).toBe(WINDOW.height - 8);
    const last = await anchoredAt({ x: 390, y: 898 }, true);
    expect(last.bottom).toBe(WINDOW.height - 8);
  });
});

describe("menu.css, a context menu taller than the window", () => {
  it("scrolls its list inside the room the window has, less the surface's border", () => {
    expect(ruleFor(css, ".dl-menu.dl-context-menu > .dl-menu-list")).toContain("max-height: calc(var(--available-height, 100vh) - 2px)");
  });

  it("scrolls the list every menu scrolls, so the rule only changes the height", () => {
    expect(ruleFor(css, ".dl-menu-list")).toContain("overflow-y: auto");
  });
});
