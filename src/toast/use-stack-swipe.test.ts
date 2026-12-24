/**
 * @vitest-environment jsdom
 *
 * The swipe on the nav pill, run through the real hook: what a tap, a pull
 * and a tuck do, and the three things an app may add (a second element for
 * the lift, a tick per direction, and a pill that draws no pull). The
 * stack follows the finger and the release decides (0.25). The arithmetic of
 * a drag is pinned in stack-swipe.test.ts.
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SWIPE_SLOP_PX } from "./stack-swipe.js";
import { ToastBand } from "./toast-band.js";
import { readToastsExpanded, setToastCount, setToastsExpanded } from "./toast-stack.js";
import { setMotionReader } from "../helpers/motion.js";
import { useStackSwipe, type StackSwipeHost } from "./use-stack-swipe.js";

/** A pill whose top edge is at 700, pressed in its middle. */
const PILL = { top: 700, bottom: 758, left: 100 };
const START_Y = 729;
/** Past the slop, how far a finger goes to take the stack all the way: the pill's height. */
const TRAVEL = PILL.bottom - PILL.top;
/** Most of the way up, and most of the way down. */
const PAST_HALF_UP = START_Y - SWIPE_SLOP_PX - 40;
const PAST_HALF_DOWN = START_Y + SWIPE_SLOP_PX + 40;

/** The clock the hook reads a release's speed from. Each event moves it on. */
let now = 0;

let host: HTMLDivElement;
let root: Root;
let list: HTMLElement;
const onTab = vi.fn();

function Bar({ swipeHost, pillClass = "pill" }: { swipeHost: StackSwipeHost; pillClass?: string }) {
  const swipe = useStackSwipe({ zone: "pill", ...swipeHost });
  return createElement(
    "div",
    { className: "bar" },
    createElement(
      "nav",
      { "data-dl-pill": "", className: pillClass, ...swipe },
      createElement("button", { type: "button", onClick: onTab }, "Inbox"),
    ),
    createElement("button", { type: "button", className: "reply" }, "Reply"),
  );
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((query: string) => ({
    matches: query.includes("max-width"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  // Sonner's list, where the hook writes the lift for the peeking cards.
  list = document.createElement("ol");
  list.setAttribute("data-sonner-toaster", "");
  list.setAttribute("data-y-position", "bottom");
  document.body.append(list);
  setToastsExpanded(false);
  setToastCount(2);
  onTab.mockClear();
  now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  list.remove();
  setToastCount(0);
  setToastsExpanded(false);
  vi.restoreAllMocks();
});

function mount(swipeHost: StackSwipeHost = {}, pillClass?: string) {
  act(() => root.render(createElement(Bar, { swipeHost, pillClass })));
  pill().getBoundingClientRect = () => ({ ...PILL }) as DOMRect;
}

const pill = () => host.querySelector<HTMLElement>("[data-dl-pill]")!;
const tab = () => pill().querySelector("button")!;
const reply = () => host.querySelector<HTMLElement>(".reply")!;
const lift = (el: HTMLElement) => el.style.getPropertyValue("--pull-lift");

/**
 * One pointer event, `after` ms after the last. The default is slow enough
 * that a release decides by distance alone: a finger still for 80ms before
 * it lifts has no speed left.
 */
function pointer(type: string, y: number, x = 200, on: Element = tab(), after = 100) {
  now += after;
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
  Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: "touch" } });
  act(() => {
    on.dispatchEvent(event);
  });
}

function click(on: Element = tab()) {
  act(() => {
    on.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
  });
}

/** Presses and pulls up just past the slop, well short of half the travel. */
function pull() {
  pointer("pointerdown", START_Y);
  pointer("pointermove", START_Y - SWIPE_SLOP_PX - 8);
}

/** Pulls up most of the way, slowly, and lets go there. */
function fanBySwipe() {
  pull();
  pointer("pointermove", PAST_HALF_UP);
  pointer("pointerup", PAST_HALF_UP);
}

/** Pulls a fanned stack down most of the way, slowly, and lets go there. */
function tuckBySwipe() {
  pointer("pointerdown", START_Y);
  pointer("pointermove", START_Y + SWIPE_SLOP_PX);
  pointer("pointermove", PAST_HALF_DOWN);
  pointer("pointerup", PAST_HALF_DOWN);
}

const fan = () => list.style.getPropertyValue("--fan");

describe("the swell and the app's motion switch", () => {
  afterEach(() => {
    setMotionReader(null);
  });

  it("swells the pill with nothing said, since the system asks for nothing here", () => {
    mount();
    fanBySwipe();
    expect(pill().dataset.pull).toBe("swell");
  });

  it("follows the one reader the app named, with none passed to the hook", () => {
    setMotionReader(() => true);
    mount();
    fanBySwipe();
    expect(readToastsExpanded()).toBe(true);
    expect(pill().dataset.pull).toBeUndefined();
  });

  it("lets the hook's own reader win over the shared one", () => {
    setMotionReader(() => true);
    mount({ reducedMotion: () => false });
    fanBySwipe();
    expect(pill().dataset.pull).toBe("swell");
  });
});

describe("the swipe", () => {
  it("lets a tap on a tab through and leaves the stack alone", () => {
    mount();
    pointer("pointerdown", START_Y);
    pointer("pointermove", START_Y - 4, 201);
    pointer("pointerup", START_Y - 4, 201);
    click();
    expect(onTab).toHaveBeenCalledTimes(1);
    expect(readToastsExpanded()).toBe(false);
    expect(pill().dataset.pull).toBeUndefined();
    expect(list.hasAttribute("data-swipe-settle")).toBe(false);
  });

  it("paints the pull on the pill and hands the cards to the finger", () => {
    mount();
    pull();
    expect(pill().dataset.pull).toBe("on");
    expect(lift(pill())).toBe("2.00px");
    expect(lift(list)).toBe("2.00px");
    expect(fan()).toBe((8 / TRAVEL).toFixed(3));
    expect(list.hasAttribute("data-pulling")).toBe(true);
    pointer("pointerup", START_Y - SWIPE_SLOP_PX - 8);
    expect(pill().dataset.pull).toBeUndefined();
    expect(lift(pill())).toBe("");
    expect(lift(list)).toBe("");
    expect(fan()).toBe("");
    expect(list.hasAttribute("data-pulling")).toBe(false);
  });

  it("claims a swipe where the stack stands, so nothing jumps", () => {
    mount();
    pointer("pointerdown", START_Y);
    pointer("pointermove", START_Y - SWIPE_SLOP_PX);
    expect(fan()).toBe("0.000");
    pointer("pointerup", START_Y - SWIPE_SLOP_PX);
    setToastsExpanded(true);
    pointer("pointerdown", START_Y);
    pointer("pointermove", START_Y + SWIPE_SLOP_PX);
    expect(fan()).toBe("1.000");
  });

  it("decides nothing while the finger is down, and follows it back", () => {
    const onTick = vi.fn();
    mount({ onTick });
    pull();
    pointer("pointermove", START_Y - SWIPE_SLOP_PX - TRAVEL - 30);
    expect(fan()).toBe("1.000");
    expect(readToastsExpanded()).toBe(false);
    expect(onTick).not.toHaveBeenCalled();
    pointer("pointermove", START_Y);
    expect(fan()).toBe("0.000");
    pointer("pointerup", START_Y);
    expect(readToastsExpanded()).toBe(false);
    expect(onTick).not.toHaveBeenCalled();
    expect(pill().dataset.pull).toBeUndefined();
  });

  it("fans the stack out on a release past half the travel, with one tick, and swallows the click after", () => {
    const onTick = vi.fn();
    mount({ onTick, reducedMotion: () => false });
    fanBySwipe();
    expect(readToastsExpanded()).toBe(true);
    expect(onTick).toHaveBeenCalledTimes(1);
    expect(pill().dataset.pull).toBe("swell");
    click();
    expect(onTab).not.toHaveBeenCalled();
  });

  it("sends the stack back on a release short of half, with no tick", () => {
    const onTick = vi.fn();
    mount({ onTick });
    pull();
    pointer("pointermove", START_Y - SWIPE_SLOP_PX - 20);
    pointer("pointerup", START_Y - SWIPE_SLOP_PX - 20);
    expect(readToastsExpanded()).toBe(false);
    expect(onTick).not.toHaveBeenCalled();
  });

  it("fans on a flick up from a short pull", () => {
    mount();
    pointer("pointerdown", START_Y);
    pointer("pointermove", START_Y - SWIPE_SLOP_PX - 4, 200, tab(), 10);
    pointer("pointerup", START_Y - SWIPE_SLOP_PX - 4, 200, tab(), 5);
    expect(readToastsExpanded()).toBe(true);
  });

  it("goes back on a flick down after most of the way up", () => {
    mount();
    pull();
    pointer("pointermove", PAST_HALF_UP);
    pointer("pointermove", PAST_HALF_UP + 12, 200, tab(), 10);
    pointer("pointerup", PAST_HALF_UP + 12, 200, tab(), 5);
    expect(readToastsExpanded()).toBe(false);
  });

  it("tucks a fanned stack on a release past half the way down, with the same one tick", () => {
    const onTick = vi.fn();
    mount({ onTick });
    setToastsExpanded(true);
    tuckBySwipe();
    expect(readToastsExpanded()).toBe(false);
    expect(onTick).toHaveBeenCalledTimes(1);
  });

  it("keeps a fanned stack out on a release short of half the way down", () => {
    mount();
    setToastsExpanded(true);
    pointer("pointerdown", START_Y);
    pointer("pointermove", START_Y + SWIPE_SLOP_PX + 20);
    pointer("pointerup", START_Y + SWIPE_SLOP_PX + 20);
    expect(readToastsExpanded()).toBe(true);
  });

  it("never sends the stack on a cancelled press, however far it got", () => {
    mount();
    pull();
    pointer("pointermove", PAST_HALF_UP);
    pointer("pointercancel", PAST_HALF_UP);
    expect(readToastsExpanded()).toBe(false);
    expect(list.hasAttribute("data-pulling")).toBe(false);
  });

  it("sends nothing and buzzes for nothing with no toast stacked", () => {
    const onTick = vi.fn();
    setToastCount(0);
    mount({ onTick });
    fanBySwipe();
    expect(readToastsExpanded()).toBe(false);
    expect(onTick).not.toHaveBeenCalled();
  });

  it("marks the list for the 400ms the stack takes to get where the release sent it", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      mount();
      fanBySwipe();
      expect(list.hasAttribute("data-swipe-settle")).toBe(true);
      vi.advanceTimersByTime(399);
      expect(list.hasAttribute("data-swipe-settle")).toBe(true);
      vi.advanceTimersByTime(1);
      expect(list.hasAttribute("data-swipe-settle")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("a tick per direction", () => {
  it("plays onFan as the stack fans out and onTuck as it tucks, and not onTick", () => {
    const [onTick, onFan, onTuck] = [vi.fn(), vi.fn(), vi.fn()];
    mount({ onTick, onFan, onTuck });
    fanBySwipe();
    expect([onFan.mock.calls.length, onTuck.mock.calls.length]).toEqual([1, 0]);
    tuckBySwipe();
    expect([onFan.mock.calls.length, onTuck.mock.calls.length]).toEqual([1, 1]);
    expect(onTick).not.toHaveBeenCalled();
  });

  it("falls back to onTick for a direction with no tick of its own", () => {
    const [onTick, onFan] = [vi.fn(), vi.fn()];
    mount({ onTick, onFan });
    setToastsExpanded(true);
    tuckBySwipe();
    expect(onTick).toHaveBeenCalledTimes(1);
    expect(onFan).not.toHaveBeenCalled();
  });

  it("gives the band's tap the same two ticks", () => {
    const [onFan, onTuck] = [vi.fn(), vi.fn()];
    act(() => root.render(createElement(ToastBand, { onFan, onTuck })));
    const band = host.querySelector<HTMLButtonElement>(".toast-band")!;
    click(band);
    expect(readToastsExpanded()).toBe(true);
    expect([onFan.mock.calls.length, onTuck.mock.calls.length]).toEqual([1, 0]);
    click(band);
    expect(readToastsExpanded()).toBe(false);
    expect([onFan.mock.calls.length, onTuck.mock.calls.length]).toEqual([1, 1]);
  });
});

describe("a second element for the lift", () => {
  it("writes --pull-lift on the app's element too, and takes it away with the pill's", () => {
    mount({ liftTarget: ".reply" });
    pull();
    expect(lift(reply())).toBe("2.00px");
    expect(lift(reply())).toBe(lift(pill()));
    pointer("pointerup", START_Y - SWIPE_SLOP_PX - 8);
    expect(lift(reply())).toBe("");
  });

  it("clears it when a release sends the stack, as it clears the pill's", () => {
    mount({ liftTarget: ".reply" });
    fanBySwipe();
    expect(readToastsExpanded()).toBe(true);
    expect(lift(reply())).toBe("");
  });

  it("writes only the lift there, never the pull's other marks", () => {
    mount({ liftTarget: ".reply" });
    pull();
    expect(reply().dataset.pull).toBeUndefined();
    expect(reply().style.getPropertyValue("--pull")).toBe("");
  });

  it("goes on without it when the selector matches nothing", () => {
    mount({ liftTarget: ".not-there" });
    pull();
    expect(lift(pill())).toBe("2.00px");
  });
});

describe("a pill that draws no pull", () => {
  it("still fans the stack out on the release, ticks, and swallows the click", () => {
    const onFan = vi.fn();
    mount({ pullOn: ".tabs", onFan }, "selection");
    fanBySwipe();
    expect(readToastsExpanded()).toBe(true);
    expect(onFan).toHaveBeenCalledTimes(1);
    click();
    expect(onTab).not.toHaveBeenCalled();
  });

  it("writes nothing on the pill, the second element or the cards", () => {
    mount({ pullOn: ".tabs", liftTarget: ".reply", reducedMotion: () => false }, "selection");
    pull();
    expect(pill().dataset.pull).toBeUndefined();
    expect(pill().getAttribute("style") ?? "").toBe("");
    expect(lift(reply())).toBe("");
    expect(lift(list)).toBe("");
    expect(fan()).toBe("");
    expect(list.hasAttribute("data-pulling")).toBe(false);
    pointer("pointermove", PAST_HALF_UP);
    pointer("pointerup", PAST_HALF_UP);
    // No swell either: there is no lens on this bar to swell.
    expect(pill().dataset.pull).toBeUndefined();
    expect(list.hasAttribute("data-swipe-settle")).toBe(false);
  });

  it("draws as before on a pill that does match", () => {
    mount({ pullOn: ".tabs" }, "tabs");
    pull();
    expect(pill().dataset.pull).toBe("on");
    expect(lift(list)).toBe("2.00px");
  });
});
