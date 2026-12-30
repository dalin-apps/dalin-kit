// @vitest-environment jsdom
import { act, useRef } from "react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { mount, withDom, one, click } from "../../test/dom.js";
import { keepOrder, useOrderWhileOpen } from "./order-while-open.js";
import { createShiftGuard, useShiftGuard } from "./shift-guard.js";
import { createLiveRegion, useLiveRegion } from "./live-region.js";
import { useDelayedStatus, useIntentTarget } from "./intent.js";
import { resolveToolbarLayout } from "./toolbar-layout.js";
import { PreviewSession } from "./preview-session.js";
import { useNowMinute, useNowSecond, useRelativeTimeState } from "./relative-time.js";
import { observeVisibleAnimation } from "./visible-animation.js";
import { createResizeDrag, useResizableWidth, type ResizeSession } from "./resize-drag.js";
import { useModalLifecycle } from "./modal-lifecycle.js";
import { isPointInSafePolygon, trackSafePolygon } from "./safe-polygon.js";
withDom();
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute("data-input");
});
const advance = async (ms: number) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
};

it("holds opening order, appends arrivals, removes missing rows and resets on close", async () => {
  function Order({ ids, open }: { ids: string[]; open: boolean }) {
    return <output>{useOrderWhileOpen(ids, (value) => value, open).join(",")}</output>;
  }
  await mount(<Order ids={["a", "b"]} open />);
  await mount(<Order ids={["c", "b", "a"]} open />);
  expect(one("output")?.textContent).toBe("a,b,c");
  await mount(<Order ids={["d", "c", "b"]} open />);
  expect(one("output")?.textContent).toBe("b,c,d");
  await mount(<Order ids={["d", "b"]} open={false} />);
  expect(one("output")?.textContent).toBe("d,b");
  await mount(<Order ids={["b", "d"]} open />);
  expect(one("output")?.textContent).toBe("b,d");
  expect(keepOrder(["x", "b", "a"], ["a", "b"], (x) => x)).toEqual(["a", "b", "x"]);
});

function shiftedRow() {
  const list = document.createElement("div"),
    row = document.createElement("button");
  list.append(row);
  document.body.append(list);
  let top = 0;
  Object.defineProperty(row, "offsetTop", { get: () => top });
  Object.defineProperty(row, "offsetHeight", { value: 40 });
  const guard = createShiftGuard(list);
  return {
    row,
    list,
    guard,
    move(value: number) {
      top = value;
      guard.update();
    },
  };
}
function pointer(target: Element, type: string, id = 1) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, detail: 1 });
  Object.defineProperty(event, "pointerId", { value: id });
  target.dispatchEvent(event);
  return event;
}
describe("shift guard", () => {
  it("blocks pointer presses after an unexpected half-row shift and permits keyboard clicks", () => {
    const { row, guard, move } = shiftedRow();
    move(19);
    expect(pointer(row, "pointerdown").defaultPrevented).toBe(false);
    guard.dispose();
    const next = shiftedRow();
    next.move(20);
    expect(pointer(next.row, "pointerdown").defaultPrevented).toBe(true);
    expect(pointer(next.row, "pointerup").defaultPrevented).toBe(true);
    expect(pointer(next.row, "click").defaultPrevented).toBe(true);
    const keyClick = new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 });
    next.row.dispatchEvent(keyClick);
    expect(keyClick.defaultPrevented).toBe(false);
    next.guard.dispose();
    expect(pointer(next.row, "pointerdown").defaultPrevented).toBe(false);
  });
  it("allows input-caused moves and expires the unexpected-shift window", () => {
    vi.useFakeTimers();
    vi.spyOn(performance, "now").mockImplementation(() => Date.now());
    const first = shiftedRow();
    pointer(first.row, "pointerdown");
    first.move(40);
    expect(pointer(first.row, "pointerdown").defaultPrevented).toBe(false);
    first.guard.dispose();
    const second = shiftedRow();
    second.move(40);
    vi.advanceTimersByTime(501);
    expect(pointer(second.row, "pointerdown").defaultPrevented).toBe(false);
    second.guard.dispose();
  });
  it("updates from the hook after commits", async () => {
    function Rows() {
      const list = useRef<HTMLDivElement>(null);
      useShiftGuard(list);
      return (
        <div ref={list}>
          <button>Row</button>
        </div>
      );
    }
    await mount(<Rows />);
    expect(one("button")).not.toBeNull();
    await mount(null);
  });
});

it("announces repeat text through a DOM mutation without role=status", () => {
  vi.useFakeTimers();
  const region = createLiveRegion(100);
  const el = document.createElement("div");
  el.setAttribute("role", "status");
  region.attach(el);
  region.announce("Saved");
  expect(el.textContent).toBe("Saved");
  region.announce("Saved");
  expect(el.textContent).toBe("Saved\u00A0");
  expect(el.getAttribute("aria-live")).toBe("polite");
  expect(el.hasAttribute("role")).toBe(false);
  vi.advanceTimersByTime(100);
  expect(el.textContent).toBe("");
  region.dispose();
  region.announce("Dropped");
  expect(el.textContent).toBe("");
});
it("useLiveRegion never rerenders to announce", async () => {
  let renders = 0;
  let announce!: (text: string) => void;
  function Region() {
    renders++;
    const live = useLiveRegion();
    announce = live.announce;
    return <div ref={live.regionRef} />;
  }
  await mount(<Region />);
  const count = renders;
  await act(async () => announce("Ready"));
  expect(renders).toBe(count);
  expect(document.body.textContent).toBe("Ready");
});

it("delays loading, cancels fast loads, and keeps a shown status for its minimum", async () => {
  vi.useFakeTimers();
  function Status({ busy }: { busy: boolean }) {
    return <output>{String(useDelayedStatus(busy))}</output>;
  }
  await mount(<Status busy />);
  await advance(200);
  await mount(<Status busy={false} />);
  await advance(500);
  expect(one("output")?.textContent).toBe("false");
  await mount(<Status busy />);
  await advance(400);
  expect(one("output")?.textContent).toBe("true");
  await mount(<Status busy={false} />);
  await advance(199);
  expect(one("output")?.textContent).toBe("true");
  await advance(1);
  expect(one("output")?.textContent).toBe("false");
});
it("waits 150ms for intent and drops targets removed before or after activation", async () => {
  vi.useFakeTimers();
  let intend!: (target: string | null) => void;
  function Intent({ items }: { items: string[] }) {
    const [target, set] = useIntentTarget<string>((value) => items.includes(value));
    intend = set;
    return <output>{target}</output>;
  }
  await mount(<Intent items={["a", "b"]} />);
  await act(async () => intend("a"));
  await advance(149);
  expect(one("output")?.textContent).toBe("");
  await advance(1);
  expect(one("output")?.textContent).toBe("a");
  await mount(<Intent items={["b"]} />);
  expect(one("output")?.textContent).toBe("");
  await act(async () => intend("b"));
  await mount(<Intent items={[]} />);
  await advance(200);
  expect(one("output")?.textContent).toBe("");
});

it("demotes low-priority labels before overflow and applies promotion hysteresis", () => {
  const items = [
    { id: "a", labelWidth: 80, iconWidth: 20, priority: 1 },
    { id: "b", labelWidth: 80, iconWidth: 20 },
  ];
  const compact = resolveToolbarLayout(items, 110);
  expect(compact.get("a")).toBe("label");
  expect(compact.get("b")).toBe("icon");
  expect([...resolveToolbarLayout(items, 164, { previous: compact }).values()]).toEqual(["label", "icon"]);
  expect([...resolveToolbarLayout(items, 172, { previous: compact }).values()]).toEqual(["label", "label"]);
  expect([...resolveToolbarLayout(items, 40).values()]).toContain("overflow");
  expect(resolveToolbarLayout([{ ...items[0]!, required: true }], 1).get("a")).toBe("icon");
});

describe("PreviewSession", () => {
  it("freezes membership and deduplicates item loads", async () => {
    const items = [{ id: "a" }];
    const session = new PreviewSession(items, (item) => item.id);
    items.push({ id: "b" });
    expect(session.items).toHaveLength(1);
    expect(Object.isFrozen(session.items)).toBe(true);
    expect(session.get("a")?.status).toBe("pending");
    const resolve = vi.fn(async () => "https://example.com/file");
    const listener = vi.fn();
    session.subscribe(listener);
    await Promise.all([session.load("a", resolve), session.load("a", resolve)]);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(session.get("a")).toEqual({ status: "ready", uri: "https://example.com/file" });
    expect(listener).toHaveBeenCalledTimes(1);
    session.close();
  });
  it("records failures and revokes only owned blob URLs", async () => {
    const create = vi.fn(() => "blob:owned"),
      revoke = vi.fn();
    vi.stubGlobal(
      "URL",
      class extends URL {
        static override createObjectURL = create;
        static override revokeObjectURL = revoke;
      },
    );
    const session = new PreviewSession(["a", "b", "c"], (id) => id);
    await session.load("a", async () => new Blob(["a"]));
    await session.load("b", async () => "blob:borrowed");
    await session.load("c", async () => {
      throw Error("failed");
    });
    expect(session.get("c")?.status).toBe("failed");
    session.close();
    session.close();
    expect(session.signal.aborted).toBe(true);
    expect(revoke.mock.calls).toEqual([["blob:owned"]]);
  });
  it("aborts in-flight work and ignores late completions", async () => {
    let finish!: (value: string) => void;
    const session = new PreviewSession(["a"], (id) => id);
    const promise = session.load(
      "a",
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await Promise.resolve();
    session.close();
    finish("late");
    await promise;
    expect(session.get("a")?.status).toBe("pending");
  });
});

it("shares boundary clocks and pauses while the document is hidden", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:59.500Z"));
  let hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  function Clocks() {
    return (
      <output>
        {useNowMinute()}:{useNowSecond()}
      </output>
    );
  }
  await mount(<Clocks />);
  const initial = one("output")?.textContent;
  await advance(500);
  expect(one("output")?.textContent).not.toBe(initial);
  hidden = true;
  await act(async () => document.dispatchEvent(new Event("visibilitychange")));
  const paused = one("output")?.textContent;
  await advance(4000);
  expect(one("output")?.textContent).toBe(paused);
  hidden = false;
  await act(async () => document.dispatchEvent(new Event("visibilitychange")));
  expect(one("output")?.textContent).not.toBe(paused);
});
it("schedules relative time at the item's boundary and handles missing and invalid dates", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(60_500);
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  function Relative({ date }: { date: number | string | null }) {
    const state = useRelativeTimeState(date, "en");
    return <output>{state.status === "relative" ? `${state.value}:${state.unit}` : state.status}</output>;
  }
  await mount(<Relative date={1000} />);
  expect(one("output")?.textContent).toBe("-59:second");
  await advance(500);
  expect(one("output")?.textContent).toBe("-1:minute");
  await mount(<Relative date={null} />);
  expect(one("output")?.textContent).toBe("missing");
  await mount(<Relative date="bad" />);
  expect(one("output")?.textContent).toBe("invalid");
});

it("uses one visibility observer and restores animation properties on cleanup", () => {
  let notify!: IntersectionObserverCallback;
  const disconnect = vi.fn(),
    observe = vi.fn(),
    unobserve = vi.fn();
  const Observer = vi.fn(function (this: object, callback: IntersectionObserverCallback) {
    notify = callback;
    Object.assign(this, { disconnect, observe, unobserve });
  });
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const a = document.createElement("div"),
    b = document.createElement("div");
  const stopA = observeVisibleAnimation(a),
    stopB = observeVisibleAnimation(b, "opacity");
  expect(Observer).toHaveBeenCalledTimes(1);
  expect(a.style.getPropertyValue("--visible-animation-state")).toBe("paused");
  notify(
    [
      { target: a, isIntersecting: true },
      { target: b, isIntersecting: true },
    ] as unknown as IntersectionObserverEntry[],
    {} as IntersectionObserver,
  );
  expect(a.style.getPropertyValue("--visible-animation-state")).toBe("running");
  expect(b.style.getPropertyValue("--visible-animation-will-change")).toBe("opacity");
  stopA();
  expect(a.style.getPropertyValue("--visible-animation-state")).toBe("");
  expect(disconnect).not.toHaveBeenCalled();
  stopB();
  expect(disconnect).toHaveBeenCalledTimes(1);
});

it("coalesces resize moves, captures the pointer, and commits the release position", () => {
  vi.useFakeTimers();
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => setTimeout(() => run(0), 16));
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
  const handle = document.createElement("div");
  Object.assign(handle, { setPointerCapture: vi.fn(), hasPointerCapture: () => true, releasePointerCapture: vi.fn() });
  const resize = vi.fn((width: number) => width),
    finish = vi.fn();
  const session: ResizeSession = { width: 200, edge: "right", bounds: { min: 100, max: 300 }, resize, finish };
  const drag = createResizeDrag<HTMLElement>();
  const event = (x: number) =>
    ({
      button: 0,
      pointerId: 1,
      pointerType: "mouse",
      currentTarget: handle,
      clientX: x,
      preventDefault() {},
      stopPropagation() {},
    }) as unknown as import("react").PointerEvent<HTMLElement>;
  drag.begin(event(0), () => session);
  drag.onPointerMove(event(10));
  drag.onPointerMove(event(20));
  expect(resize).not.toHaveBeenCalled();
  vi.advanceTimersByTime(16);
  expect(resize).toHaveBeenCalledTimes(1);
  expect(resize).toHaveBeenLastCalledWith(220, 220);
  drag.onPointerUp(event(30));
  expect(finish).toHaveBeenCalledWith(230, true);
  expect(handle.releasePointerCapture).toHaveBeenCalledWith(1);
});
it("preserves desired width across viewport clamps", async () => {
  vi.stubGlobal("innerWidth", 400);
  const commit = vi.fn();
  function Width() {
    const ref = useRef<HTMLDivElement>(null);
    useResizableWidth({ elementRef: ref, width: 500, min: 100, viewportMargin: 80, onCommit: commit });
    return <div ref={ref} data-width />;
  }
  await mount(<Width />);
  expect(one("[data-width]")?.style.getPropertyValue("--dl-resizable-width")).toBe("320px");
  vi.stubGlobal("innerWidth", 800);
  await act(async () => window.dispatchEvent(new Event("resize")));
  expect(one("[data-width]")?.style.getPropertyValue("--dl-resizable-width")).toBe("500px");
  expect(commit).not.toHaveBeenCalled();
});

it("blurs commit-on-blur inputs before closing and guards backdrop and IME Escape", async () => {
  const calls: string[] = [];
  function Modal() {
    const ref = useRef<HTMLDivElement>(null);
    const modal = useModalLifecycle({ open: true, onClose: () => calls.push("close"), popupRef: ref });
    return (
      <div data-backdrop {...modal.backdropProps}>
        <div ref={ref} onKeyDown={modal.onKeyDown}>
          <input onBlur={() => calls.push("blur")} />
          <button onClick={modal.close}>Close</button>
        </div>
      </div>
    );
  }
  await mount(<Modal />);
  one<HTMLInputElement>("input")!.focus();
  await click(one("button"));
  expect(calls).toEqual(["blur", "close"]);
  calls.length = 0;
  await act(async () => {
    one("input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, repeat: true }));
    one("input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, isComposing: true }));
  });
  expect(calls).toEqual([]);
  pointer(one("input")!, "pointerdown");
  pointer(one("[data-backdrop]")!, "pointerup");
  expect(calls).toEqual([]);
  pointer(one("[data-backdrop]")!, "pointerdown");
  pointer(one("[data-backdrop]")!, "pointerup");
  expect(calls).toEqual(["close"]);
});
it("keeps a diagonal safe corridor and closes on leaving it", () => {
  const refRect = DOMRect.fromRect({ x: 0, y: 0, width: 20, height: 20 });
  const floatingRect = DOMRect.fromRect({ x: 30, y: 0, width: 80, height: 80 });
  expect(isPointInSafePolygon({ point: { x: 25, y: 10 }, origin: { x: 20, y: 10 }, refRect, floatingRect, side: "right" })).not.toBe(
    "outside",
  );
  const reference = document.createElement("button"),
    floating = document.createElement("div");
  reference.getBoundingClientRect = () => refRect;
  floating.getBoundingClientRect = () => floatingRect;
  const close = vi.fn();
  const guard = trackSafePolygon({
    reference,
    floating,
    side: "right",
    origin: { x: 20, y: 10 },
    leaveEvent: { type: "pointerleave", clientX: 20, clientY: 10, target: reference, relatedTarget: null },
    onClose: close,
  });
  document.dispatchEvent(new MouseEvent("pointermove", { clientX: -100, clientY: 100 }));
  expect(close).toHaveBeenCalledTimes(1);
  guard.stop();
});
