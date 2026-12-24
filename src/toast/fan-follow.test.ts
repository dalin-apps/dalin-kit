/**
 * @vitest-environment jsdom
 *
 * Two details from notes' details pass (0.25). PH-10: a phone toast whose
 * words show (a fanned stack, the announce, a pin) grows to its words, where
 * at the pill's width two toasts about two pages cut to the same words.
 * Tucked it keeps the pill's footprint. PH-11: while a finger swipes on the
 * pill the cards stand between tucked and fanned, at `--fan`, and once it
 * lifts they go the rest of the way on the curve for a motion under way.
 *
 * jsdom lays nothing out and keeps no cascade, but it matches selectors. So
 * these raise real toasts through the real <Toaster> and weigh, for each
 * card, every rule in toast.css that sets the property in question: an
 * !important one over any other, then the heaviest, then the later on a tie.
 */
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { readCss, rulesWith, specificity, splitList } from "../../test/css.js";
import { withPill } from "../../test/pill.js";
import { setToastsExpanded } from "./toast-stack.js";
import { PINNED_TOAST, Toaster } from "./toaster.js";

withPill();

const css = readCss("toast");

/** Every selector in toast.css that sets `name`, with the value it sets. */
function settersOf(name: string): Array<{ selector: string; value: string }> {
  const out: Array<{ selector: string; value: string }> = [];
  const pattern = new RegExp(`(?:^|;)\\s*${name}:\\s*([^;]+)`);
  for (const [list, body] of rulesWith(css, "[data-sonner")) {
    const value = pattern.exec(body)?.[1]?.trim();
    if (value === undefined) continue;
    for (const selector of splitList(list)) out.push({ selector, value });
  }
  return out;
}

function atLeast(a: number[], b: number[]): boolean {
  const i = a.findIndex((n, k) => n !== b[k]);
  return i === -1 || a[i]! > b[i]!;
}

/** What `name` comes to on `el` from toast.css alone. */
function cascaded(el: Element, name: string): string | undefined {
  let best: { important: boolean; weight: number[]; value: string } | undefined;
  for (const { selector, value } of settersOf(name)) {
    if (!el.matches(selector)) continue;
    const important = value.endsWith("!important");
    const weight = specificity(selector);
    if (!best || (important && !best.important) || (important === best.important && atLeast(weight, best.weight))) {
      best = { important, weight, value };
    }
  }
  return best?.value.replace(/\s*!important$/, "").replace(/\s+/g, " ");
}

const list = () => document.querySelector<HTMLElement>("[data-sonner-toaster]")!;
const card = (id: string) => {
  const found = [...document.querySelectorAll<HTMLElement>("[data-sonner-toast]")].find((el) =>
    el.textContent?.includes(`#${id}`),
  );
  if (!found) throw new Error(`no card for ${id}`);
  return found;
};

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

async function wait(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

/** Raises a toast and lets the announce and the dive run out. */
async function raiseAndTuck(id: string) {
  await act(async () => {
    toast.success(`Daily log ${id} archived #${id}`, { id });
  });
  await wait(4000);
}

const WIDE = "max-content";
const AT_MOST = "calc(100vw - 32px)";

describe("PH-10: a toast whose words show grows to them", () => {
  it("keeps the pill's footprint while tucked", async () => {
    await raiseAndTuck("a");
    await raiseAndTuck("b");
    expect(list().classList.contains("toast-stack-open")).toBe(false);
    for (const id of ["a", "b"]) {
      expect(card(id).dataset.expanded).toBe("false");
      expect(cascaded(card(id), "width")).toBe("100%");
    }
  });

  it("grows a fanned card to its words, no narrower than the pill and 16px clear of each edge", async () => {
    await raiseAndTuck("a");
    await raiseAndTuck("b");
    await act(async () => setToastsExpanded(true));
    for (const id of ["a", "b"]) {
      expect(card(id).dataset.expanded).toBe("true");
      expect(cascaded(card(id), "width")).toBe(WIDE);
      expect(cascaded(card(id), "min-width")).toBe("100%");
      expect(cascaded(card(id), "max-width")).toBe(AT_MOST);
    }
  });

  it("grows the announce too, short by its own size up so the drawn pill still clears the edges", async () => {
    await raiseAndTuck("a");
    await act(async () => {
      toast.success("Daily log b archived #b", { id: "b" });
    });
    await wait(20);
    expect(list().classList.contains("toast-announcing")).toBe(true);
    expect(cascaded(card("b"), "width")).toBe(WIDE);
    expect(cascaded(card("b"), "max-width")).toBe("calc((100vw - 32px) / var(--notif-pop))");
    // The card it hides stays the pill's width behind it.
    expect(cascaded(card("a"), "width")).toBe("100%");
  });

  it("grows a pin, whose words always show", async () => {
    await act(async () => {
      toast("Sending to Daily log #p", { id: "p", className: PINNED_TOAST, duration: Infinity });
    });
    await wait(4000);
    expect(cascaded(card("p"), "width")).toBe(WIDE);
  });

  it("stays centred on the pill whatever its width", async () => {
    await raiseAndTuck("a");
    expect(cascaded(card("a"), "left")).toBe("50%");
    expect(cascaded(card("a"), "translate")).toBe("-50% 0");
  });

  it("leaves a dock over a line alone: that box is the pill's width and clips the rest", () => {
    const grows = settersOf("width").filter(({ value }) => value.startsWith(WIDE));
    expect(grows.length).toBeGreaterThan(0);
    for (const { selector } of grows) expect(selector).toContain(":not(.toast-over)");
    const centred = settersOf("translate").filter(({ selector }) => selector.endsWith("[data-sonner-toast]"));
    expect(centred).toHaveLength(1);
    expect(centred[0]!.selector).toContain(":not(.toast-over)");
  });
});

describe("PH-11: the cards follow the finger", () => {
  const FOLLOW = "var(--fan, 0)";

  it("stands every card at --fan between its two places while a finger pulls", async () => {
    await raiseAndTuck("a");
    await raiseAndTuck("b");
    const tucked = cascaded(card("b"), "--y")!;
    expect(tucked).not.toContain(FOLLOW);
    list().setAttribute("data-pulling", "");
    const y = cascaded(card("b"), "--y")!;
    expect(y).toContain(FOLLOW);
    // At 0 it is the collapsed place, the pill's lift included, and at 1 the fanned one.
    expect(y).toContain("(-1 * var(--notif-peek) * var(--slot) - var(--pull-lift, 0px))");
    expect(y).toContain("var(--lift) * (var(--offset) + var(--notif-base))");
    expect(cascaded(card("b").firstElementChild!, "opacity")).toBe(FOLLOW);
    // Sonner fades the words over 400ms, which would trail the finger.
    expect(cascaded(card("b").firstElementChild!, "transition")).toBe("none");
  });

  it("follows a fanned stack down the same way", async () => {
    await raiseAndTuck("a");
    await raiseAndTuck("b");
    await act(async () => setToastsExpanded(true));
    list().setAttribute("data-pulling", "");
    expect(cascaded(card("a"), "--y")).toContain(FOLLOW);
  });

  it("leaves a pin where it holds", async () => {
    await raiseAndTuck("a");
    await act(async () => {
      toast("Sending #p", { id: "p", className: PINNED_TOAST, duration: Infinity });
    });
    await wait(4000);
    list().setAttribute("data-pulling", "");
    expect(cascaded(card("p"), "--y")).not.toContain(FOLLOW);
    expect(cascaded(card("a"), "--y")).toContain(FOLLOW);
  });

  it("follows the finger with no transition between them", async () => {
    await raiseAndTuck("a");
    list().setAttribute("data-pulling", "");
    expect(cascaded(card("a"), "transition")).toBe("none");
  });
});

describe("the fan and the tuck: moves, on the move curve", () => {
  it("fans and tucks on --dl-ease-move over Sonner's 400ms, width included", async () => {
    await raiseAndTuck("a");
    const value = cascaded(card("a"), "transition")!;
    expect(value).toContain("transform 400ms var(--dl-ease-move, cubic-bezier(0.45, 0, 0.2, 1))");
    expect(value).toContain("width 400ms var(--dl-ease-move, cubic-bezier(0.45, 0, 0.2, 1))");
  });

  it("goes the rest of the way after a release on --dl-ease, since the finger started it", async () => {
    await raiseAndTuck("a");
    list().setAttribute("data-swipe-settle", "");
    const value = cascaded(card("a"), "transition")!;
    expect(value).toContain("transform 400ms var(--dl-ease, cubic-bezier(0.2, 0.8, 0.2, 1))");
    expect(value).toContain("width 400ms var(--dl-ease, cubic-bezier(0.2, 0.8, 0.2, 1))");
  });

  it("lands at once under reduced motion", async () => {
    await raiseAndTuck("a");
    list().classList.add("toast-still");
    list().setAttribute("data-swipe-settle", "");
    expect(cascaded(card("a"), "transition")).toBe("none");
  });
});
