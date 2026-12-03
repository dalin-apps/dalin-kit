/**
 * @vitest-environment jsdom
 *
 * Focus handed back with no ring: the three small parts under
 * `useQuietReturn`. jsdom draws no ring, so these read the options each
 * `focus()` call carries.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INPUT_ATTR, watchInputModality } from "./input-modality.js";
import { QUIET_FOCUS_HOLD_MS, focusQuietly, openedByPointer, quietNextFocus } from "./quiet-focus.js";

const html = document.documentElement;
const real = HTMLElement.prototype.focus;
/** Every focus() that reached the browser, with the options it carried. */
let calls: Array<[el: Element, options: (FocusOptions & { focusVisible?: boolean }) | undefined]>;

beforeEach(() => {
  html.removeAttribute(INPUT_ATTR);
  calls = [];
  HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
    calls.push([this, options]);
    real.call(this, options);
  };
});
afterEach(() => {
  HTMLElement.prototype.focus = real;
  document.body.replaceChildren();
  vi.useRealTimers();
});

function button(): HTMLButtonElement {
  const el = document.createElement("button");
  document.body.appendChild(el);
  return el;
}
const owns = (el: Element) => Object.prototype.hasOwnProperty.call(el, "focus");

describe("openedByPointer", () => {
  it("is true while the pointer was the last thing used", () => {
    const stop = watchInputModality();
    window.dispatchEvent(new Event("pointerdown"));
    expect(openedByPointer()).toBe(true);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(openedByPointer()).toBe(false);
    stop();
  });

  it("is false where nothing watches the input, so the ring stays the browser's", () => {
    expect(html.hasAttribute(INPUT_ATTR)).toBe(false);
    expect(openedByPointer()).toBe(false);
  });
});

describe("focusQuietly", () => {
  it("focuses the control and asks for no ring and no scroll", () => {
    const el = button();
    focusQuietly(el);
    expect(document.activeElement).toBe(el);
    expect(calls).toEqual([[el, { preventScroll: true, focusVisible: false }]]);
  });

  it("does nothing with nothing to focus", () => {
    focusQuietly(null);
    focusQuietly(undefined);
    expect(calls).toEqual([]);
  });
});

describe("quietNextFocus", () => {
  it("holds for a second: a close and its fade, with room", () => {
    expect(QUIET_FOCUS_HOLD_MS).toBe(1000);
  });

  it("adds focusVisible: false to the next focus the control is sent, keeping the caller's options", () => {
    const el = button();
    quietNextFocus(el);
    // What Base UI sends when a key closed the surface.
    el.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
    expect(document.activeElement).toBe(el);
    expect(calls).toEqual([[el, { preventScroll: true, focusVisible: false }]]);
  });

  it("covers a focus sent with no options at all", () => {
    const el = button();
    quietNextFocus(el);
    el.focus();
    expect(calls).toEqual([[el, { focusVisible: false }]]);
  });

  it("is for one focus: the one after it is the control's own again", () => {
    const el = button();
    quietNextFocus(el);
    expect(owns(el)).toBe(true);
    el.focus();
    expect(owns(el)).toBe(false);
    el.blur();
    el.focus({ focusVisible: true } as FocusOptions);
    expect(calls[1]).toEqual([el, { focusVisible: true }]);
  });

  it("steps aside at the end of the hold if nothing focused the control", () => {
    vi.useFakeTimers();
    const el = button();
    quietNextFocus(el);
    vi.advanceTimersByTime(QUIET_FOCUS_HOLD_MS - 1);
    expect(owns(el)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(owns(el)).toBe(false);
    el.focus({ focusVisible: true } as FocusOptions);
    expect(calls).toEqual([[el, { focusVisible: true }]]);
  });

  it("takes the hold an app passes", () => {
    vi.useFakeTimers();
    const el = button();
    quietNextFocus(el, 200);
    vi.advanceTimersByTime(200);
    expect(owns(el)).toBe(false);
  });

  it("starts the hold again when asked twice, and still answers once", () => {
    vi.useFakeTimers();
    const el = button();
    quietNextFocus(el);
    vi.advanceTimersByTime(900);
    quietNextFocus(el);
    vi.advanceTimersByTime(900);
    expect(owns(el)).toBe(true);
    el.focus();
    expect(calls).toEqual([[el, { focusVisible: false }]]);
    expect(owns(el)).toBe(false);
    // The first hold's timer finds nothing of its own to take away.
    vi.advanceTimersByTime(1000);
    expect(owns(el)).toBe(false);
  });

  it("leaves alone a control whose focus the app has replaced", () => {
    const el = button();
    const own = vi.fn();
    el.focus = own;
    quietNextFocus(el);
    expect(el.focus).toBe(own);
    el.focus();
    expect(own).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([]);
  });

  it("touches no other control", () => {
    const [el, other] = [button(), button()];
    quietNextFocus(el);
    other.focus({ focusVisible: true } as FocusOptions);
    expect(calls).toEqual([[other, { focusVisible: true }]]);
    expect(owns(el)).toBe(true);
  });

  it("does nothing with nothing to mark", () => {
    quietNextFocus(null);
    quietNextFocus(undefined);
    quietNextFocus(document.createComment("not a control") as unknown as Element);
    expect(calls).toEqual([]);
  });
});
