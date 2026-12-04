/**
 * @vitest-environment jsdom
 *
 * A toast's button can show its key (0.20, K2 from mail's details pass).
 * Mail's Undo runs from Z, and the toast had no way to say so. An action
 * built with `toastAction({ keyHint: "Z" })` draws the key as the family's
 * keycap after the label in the desktop column, and never on the phone.
 * With no key it is Sonner's own action, so no app has to pass one.
 */
import { createElement, act, isValidElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { readCss, rulesWith, splitList } from "../../test/css.js";
import { withPill } from "../../test/pill.js";
import { TOAST_KEY_CLASS, toastAction } from "./toast-action.js";
import { setToastsExpanded } from "./toast-stack.js";
import { Toaster } from "./toaster.js";

withPill();

describe("toastAction", () => {
  it("is Sonner's own action with no key: the label as written and the click", () => {
    const onClick = vi.fn();
    expect(toastAction({ label: "Undo", onClick })).toEqual({ label: "Undo", onClick });
    expect(toastAction({ label: "Undo", onClick, keyHint: null })).toEqual({ label: "Undo", onClick });
    expect(toastAction({ label: "Undo", onClick, keyHint: "  " })).toEqual({ label: "Undo", onClick });
  });

  it("keeps the click and puts the cap in the label when it has a key", () => {
    const onClick = vi.fn();
    const action = toastAction({ label: "Undo", onClick, keyHint: "Z" });
    expect(action.onClick).toBe(onClick);
    expect(isValidElement(action.label)).toBe(true);
  });
});

describe("a toast's action with a key", () => {
  let host: HTMLElement;
  let root: Root;
  let phone = false;

  beforeAll(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    window.matchMedia = ((query: string) => ({
      matches: phone && query.includes("max-width"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
  });

  beforeEach(async () => {
    vi.useFakeTimers();
    phone = false;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => {
      toast.dismiss();
      setToastsExpanded(false);
      vi.advanceTimersByTime(1000);
      root.unmount();
    });
    host.remove();
    vi.useRealTimers();
  });

  async function raise(fire: () => void) {
    await act(async () => {
      root.render(createElement(Toaster));
    });
    await act(async () => {
      fire();
    });
    await act(async () => {
      vi.advanceTimersByTime(20);
    });
  }
  const button = () => document.querySelector<HTMLButtonElement>("[data-sonner-toast] [data-button]");

  it("draws the key as the family's keycap after the label", async () => {
    await raise(() => toast.success("Archived", { action: toastAction({ label: "Undo", onClick: () => {}, keyHint: "Z" }) }));
    const el = button()!;
    expect(el.firstChild?.textContent).toBe("Undo");
    const cap = el.querySelector<HTMLElement>(`.${TOAST_KEY_CLASS}`)!;
    expect(el.lastElementChild).toBe(cap);
    expect(cap.querySelector('[data-slot="kbd"] kbd.dl-kbd-key')?.textContent).toBe("Z");
  });

  it("hides the cap from a screen reader and says the key on the button instead", async () => {
    await raise(() => toast("Archived", { action: toastAction({ label: "Undo", onClick: () => {}, keyHint: "Z" }) }));
    const el = button()!;
    expect(el.querySelector(`.${TOAST_KEY_CLASS}`)?.getAttribute("aria-hidden")).toBe("true");
    expect(el.getAttribute("aria-keyshortcuts")).toBe("Z");
  });

  it("runs the app's click, and the toast leaves as Sonner's own does", async () => {
    const onClick = vi.fn();
    await raise(() => toast("Archived", { action: toastAction({ label: "Undo", onClick, keyHint: "Z" }) }));
    await act(async () => {
      button()!.click();
    });
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("draws nothing extra with no key: no cap, no shortcut", async () => {
    await raise(() => toast("Archived", { action: toastAction({ label: "Undo", onClick: () => {} }) }));
    const el = button()!;
    expect(el.textContent).toBe("Undo");
    expect(el.querySelector(`.${TOAST_KEY_CLASS}`)).toBeNull();
    expect(el.hasAttribute("aria-keyshortcuts")).toBe(false);
  });

  it.each([
    ["the desktop column, which shows it", false, false],
    ["the phone, which hides it", true, true],
  ])("lies in %s", async (_where, isPhone, hidden) => {
    phone = isPhone;
    await raise(() => toast("Archived", { action: toastAction({ label: "Undo", onClick: () => {}, keyHint: "Z" }) }));
    const cap = button()!.querySelector(`.${TOAST_KEY_CLASS}`)!;
    expect(cap.matches(`[data-sonner-toaster]:not(.toast-tuck) [data-sonner-toast] [data-button] .${TOAST_KEY_CLASS}`)).toBe(hidden);
  });
});

describe("toast.css, the action's keycap", () => {
  const css = readCss("toast");
  const KEY = `[data-sonner-toast] [data-button] .${TOAST_KEY_CLASS}`;

  it("stands 8px after the label", () => {
    const [, body] = rulesWith(css, KEY).find(([list]) => list === KEY)!;
    expect(body).toContain("margin-left: 8px");
  });

  it("shows in the desktop column alone: never on the phone or a phone page with no pill", () => {
    const hidden = rulesWith(css, `.${TOAST_KEY_CLASS}`).filter(([, body]) => body.includes("display: none"));
    const lists = hidden.flatMap(([list]) => splitList(list));
    expect(lists).toContain(`[data-sonner-toaster]:not(.toast-tuck) ${KEY}`);
  });

  it("hides on a screen with no pointer that hovers, where a key means nothing", () => {
    expect(css).toMatch(/@media \(hover: none\) \{\s*\[data-sonner-toast\] \[data-button\] \.dl-toast-key \{\s*display: none;/);
  });
});
