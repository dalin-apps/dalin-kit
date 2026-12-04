/**
 * @vitest-environment jsdom
 *
 * Pinned toasts that stack on the phone (0.21, W9 from mail's details pass).
 * Mail holds two sends at once, and an invitation answer beside them, and
 * every pin used to hold the same floor, so the second pill sat under the
 * first and its Undo could not be tapped. Each pin now holds its own place,
 * one card above the pin older than it, and the pins above one that goes
 * settle down.
 *
 * jsdom lays nothing out and keeps no cascade, but it does match selectors,
 * :has() with a sibling in it included. So these raise real toasts through
 * the real <Toaster> and weigh, for each card and for the list, every rule
 * in toast.css that sets the variable in question: the heaviest rule that
 * matches wins, and a later one wins a tie. That is the cascade for one
 * custom property, which is all these rules set.
 */
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { readCss, rulesWith, specificity, splitList } from "../../test/css.js";
import { withPill } from "../../test/pill.js";
import { setToastsExpanded } from "./toast-stack.js";
import { COUNTDOWN_TOAST, PINNED_TOAST, Toaster } from "./toaster.js";

withPill();

const css = readCss("toast");
const PHONE = '[data-sonner-toaster][data-y-position="bottom"]:where(.toast-phone)';
const TUCK = '[data-sonner-toaster][data-y-position="bottom"].toast-tuck';

/** Every selector in the sheet that sets `name`, with the value it sets, in source order. */
function settersOf(name: string): Array<{ selector: string; value: string }> {
  const out: Array<{ selector: string; value: string }> = [];
  for (const [list, body] of rulesWith(css, "[data-sonner")) {
    const value = new RegExp(`(?:^|;)\\s*${name}:\\s*([^;]+)`).exec(body)?.[1]?.trim();
    if (value === undefined) continue;
    for (const selector of splitList(list)) out.push({ selector, value });
  }
  return out;
}

/** Whether weight `a` is at least `b`: a later rule of equal weight wins. */
function atLeast(a: number[], b: number[]): boolean {
  const i = a.findIndex((n, k) => n !== b[k]);
  return i === -1 || a[i]! > b[i]!;
}

/** What `name` comes to on `el`: the heaviest matching setter, the later one on a tie. */
function cascaded(el: Element, name: string): string | undefined {
  let best: { weight: number[]; value: string } | undefined;
  for (const { selector, value } of settersOf(name)) {
    if (!el.matches(selector)) continue;
    const weight = specificity(selector);
    if (!best || atLeast(weight, best.weight)) best = { weight, value };
  }
  return best?.value;
}

/** The place a pinned card holds: 0 on the floor, 1 a card higher, and so on. */
function slotOf(id: string): number {
  return Number(cascaded(card(id), "--pin-slot") ?? 0);
}

/** How many cards above the floor the announce stands. */
function baseSteps(): number {
  const value = cascaded(list(), "--notif-base");
  if (value === "var(--notif-floor)") return 0;
  if (value === "calc(var(--notif-floor) + var(--notif-step))") return 1;
  const many = /^calc\(var\(--notif-floor\) \+ (\d) \* var\(--notif-step\)\)$/.exec(value ?? "");
  if (!many) throw new Error(`--notif-base is ${value}`);
  return Number(many[1]);
}

/** Whether a rule that sets the family's settle matches the card. */
function settles(id: string): boolean {
  return settersOf("transition")
    .filter(({ value }) => value.includes("var(--dl-t-base"))
    .some(({ selector }) => card(id).matches(selector));
}

const list = () => document.querySelector("[data-sonner-toaster]")!;
const card = (id: string) => {
  const found = [...document.querySelectorAll<HTMLElement>("[data-sonner-toast]")].find(
    (el) => el.textContent?.includes(`#${id}`),
  );
  if (!found) throw new Error(`no card for ${id}`);
  return found;
};
const has = (name: string) => list().classList.contains(name);

let host: HTMLElement;
let root: Root;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((query: string) => ({
    matches: query.includes("max-width"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});

beforeEach(async () => {
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(createElement(Toaster));
  });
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
    fire();
  });
  await act(async () => {
    vi.advanceTimersByTime(20);
  });
}
async function wait(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

const undo = { label: "Undo", onClick: () => {} };
/** A held send, as mail raises it: pinned, counting down, with Undo. */
const hold = (id: string) =>
  toast(`Sending in 5s #${id}`, {
    id,
    className: `${PINNED_TOAST} ${COUNTDOWN_TOAST}`,
    duration: Infinity,
    action: undo,
  });
/** The send settles: the same id, without the pin. */
const settle = (id: string) =>
  toast.success(`Sent #${id}`, { id, className: undefined, duration: 4000, action: undefined });

describe("held sends on the phone", () => {
  it("give each pin its own place, one card above the pin older than it", async () => {
    await raise(() => hold("a"));
    await raise(() => hold("b"));
    await raise(() => hold("c"));
    expect(has("toast-phone")).toBe(true);
    expect([slotOf("a"), slotOf("b"), slotOf("c")]).toEqual([0, 1, 2]);
  });

  it("keeps a lone pin on the floor, as before", async () => {
    await raise(() => hold("a"));
    expect(slotOf("a")).toBe(0);
    expect(settles("a")).toBe(false);
  });

  it("announces a toast that arrives meanwhile above every pin", async () => {
    await raise(() => hold("a"));
    await raise(() => hold("b"));
    await raise(() => toast.info("Archived #x"));
    expect(has("toast-announcing")).toBe(true);
    expect(baseSteps()).toBe(2);
    await wait(1150 + 720);
    await raise(() => hold("c"));
    await raise(() => toast.info("Moved #y"));
    expect(baseSteps()).toBe(3);
  });

  it("announces a card behind the pins that is updated in place above every pin", async () => {
    await raise(() => toast.info("Archived #x", { id: "x" }));
    await wait(1150 + 720);
    await raise(() => hold("a"));
    await raise(() => hold("b"));
    await raise(() => toast.error("Archive failed #x", { id: "x" }));
    expect(has("toast-again")).toBe(true);
    expect(has("toast-calm")).toBe(false);
    expect(baseSteps()).toBe(2);
    expect([slotOf("a"), slotOf("b")]).toEqual([0, 1]);
  });

  it("settles the pins above one that is undone, on the family's timing", async () => {
    await raise(() => hold("a"));
    await raise(() => hold("b"));
    await raise(() => hold("c"));
    await raise(() => toast.dismiss("a"));
    expect(card("a").getAttribute("data-removed")).toBe("true");
    expect([slotOf("b"), slotOf("c")]).toEqual([0, 1]);
    expect(settles("b")).toBe(true);
    expect(settles("c")).toBe(true);
    await wait(400);
    expect([slotOf("b"), slotOf("c")]).toEqual([0, 1]);
  });

  it("leaves the older pins where they are when a newer one is undone", async () => {
    await raise(() => hold("a"));
    await raise(() => hold("b"));
    await raise(() => hold("c"));
    await raise(() => toast.dismiss("c"));
    expect([slotOf("a"), slotOf("b")]).toEqual([0, 1]);
    expect(settles("a")).toBe(false);
    expect(settles("b")).toBe(false);
  });

  it("holds an older pin's result in its place while the newer pins stay put, then settles them as it dives", async () => {
    await raise(() => hold("a"));
    await raise(() => hold("b"));
    await raise(() => hold("c"));
    await raise(() => settle("b"));
    expect(has("toast-calm")).toBe(true);
    expect(has("toast-again")).toBe(true);
    expect(card("b").hasAttribute("data-again")).toBe(true);
    // The result stands one card up, where pin b stood; c keeps its place.
    expect(baseSteps()).toBe(1);
    expect([slotOf("a"), slotOf("c")]).toEqual([0, 2]);
    expect(settles("c")).toBe(false);
    await wait(1150);
    expect(has("toast-slotting")).toBe(true);
    // The dive starts where the result held.
    expect(baseSteps()).toBe(1);
    expect([slotOf("a"), slotOf("c")]).toEqual([0, 1]);
    expect(settles("c")).toBe(true);
    expect(settles("a")).toBe(false);
    await wait(720);
    expect([slotOf("a"), slotOf("c")]).toEqual([0, 1]);
  });

  it("holds the oldest pin's result on the floor", async () => {
    await raise(() => hold("a"));
    await raise(() => hold("b"));
    await raise(() => settle("a"));
    expect(has("toast-calm")).toBe(true);
    expect(baseSteps()).toBe(0);
    expect(slotOf("b")).toBe(1);
  });

  it("holds the newest pin's result where it stood, over the older pins", async () => {
    await raise(() => hold("a"));
    await raise(() => hold("b"));
    await raise(() => hold("c"));
    await raise(() => settle("c"));
    expect(has("toast-calm")).toBe(true);
    expect(has("toast-again")).toBe(false);
    expect(baseSteps()).toBe(2);
    expect([slotOf("a"), slotOf("b")]).toEqual([0, 1]);
  });

  it("keeps a sending pin in its place: the countdown and the send are one pin", async () => {
    await raise(() => hold("a"));
    await raise(() => hold("b"));
    await raise(() => toast.loading(`Sending #a`, { id: "a", className: PINNED_TOAST }));
    expect([slotOf("a"), slotOf("b")]).toEqual([0, 1]);
    expect(has("toast-announcing")).toBe(false);
  });
});

describe("toast.css, stacked pins", () => {
  const PIN = `${PHONE} [data-sonner-toast].toast-pinned[data-mounted="true"][data-expanded="false"]:not([data-removed="true"])`;

  it("lifts a pin by its place, a card's height and a gap each", () => {
    const body = rulesWith(css, PIN).find(([list]) => list === PIN)![1];
    expect(body).toContain(
      "--y: translateY(calc(-1 * (var(--notif-floor) + var(--pin-slot, 0) * var(--notif-step)))) !important",
    );
    const base = rulesWith(css, PHONE).find(([list]) => list === PHONE)![1];
    expect(base).toContain("--notif-step: calc(var(--dl-bar-h) + 10px)");
  });

  it("settles over --dl-t-base on the family's curve, without !important, so reduced motion lands it at once", () => {
    const settle = settersOf("transition").filter(({ value }) => value.includes("var(--dl-t-base"));
    expect(settle).toHaveLength(2);
    for (const { selector, value } of settle) {
      expect(selector.startsWith(PHONE)).toBe(true);
      expect(value).toContain("transform var(--dl-t-base, 180ms) var(--dl-ease, cubic-bezier(0.2, 0.8, 0.2, 1))");
      expect(value).not.toContain("!important");
    }
    const still = rulesWith(css, "[data-sonner-toaster].toast-still [data-sonner-toast]").find(([, body]) =>
      body.includes("transition: none !important"),
    );
    expect(still).toBeDefined();
  });

  it("leaves the desktop alone: no place and no settle outside the phone", () => {
    for (const name of ["--pin-slot", "--notif-step"]) {
      for (const { selector } of settersOf(name)) expect(selector.startsWith(PHONE)).toBe(true);
    }
    const desktop = rulesWith(css, `${TUCK} [data-sonner-toast].toast-pinned`)[0]![1];
    expect(desktop).toBe("--y: translateY(calc(var(--lift) * var(--offset))) !important;\n  transition-delay: 0s;");
  });
});
