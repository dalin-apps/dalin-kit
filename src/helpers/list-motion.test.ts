/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createListMotion, LIST_MOTION_CLONE_ATTR, slideOffset } from "./list-motion.js";
import { setMotionReader } from "./motion.js";
import { createShiftGuard } from "./shift-guard.js";

type Row = Omit<HTMLElement, "animate"> & HTMLElement & { animate: ReturnType<typeof vi.fn> };
const tops = new WeakMap<Element, number>();

function list(keys: string[]) {
  const ul = document.createElement("ul");
  ul.getClientRects = () => [{}] as unknown as DOMRectList;
  ul.getBoundingClientRect = () => ({ top: 0, left: 0, right: 240, bottom: 800, width: 240, height: 800, x: 0, y: 0, toJSON: () => ({}) });
  document.body.append(ul);
  for (const key of keys) ul.append(row(key));
  layout(ul);
  return ul;
}
function row(key: string): Row {
  const li = document.createElement("li") as unknown as Row;
  li.dataset.key = key;
  Object.defineProperty(li, "animate", { value: vi.fn(() => ({ addEventListener: (_: string, done: () => void) => done() })) });
  Object.defineProperty(li, "offsetTop", { get: () => tops.get(li) ?? 0 });
  Object.defineProperty(li, "offsetHeight", { get: () => 28 });
  Object.defineProperty(li, "offsetWidth", { get: () => 240 });
  return li;
}
/** Lays the rows out 28px apart, as a list would. */
function layout(ul: HTMLElement) {
  [...ul.children].filter((c) => !c.hasAttribute(LIST_MOTION_CLONE_ATTR)).forEach((c, i) => tops.set(c, i * 28));
}
const byKey = (ul: HTMLElement, key: string) => ul.querySelector<Row>(`[data-key="${key}"]`)!;

afterEach(() => {
  document.body.innerHTML = "";
  setMotionReader(null);
});

describe("list motion", () => {
  it("caps a slide at 40px either way", () => {
    expect(slideOffset(0, 28)).toBe(-28);
    expect(slideOffset(140, 0)).toBe(40);
    expect(slideOffset(0, 140)).toBe(-40);
  });

  it("slides the rows that moved and fades a clone of the removed one where it stood", () => {
    const ul = list(["a", "b", "c", "d"]);
    const motion = createListMotion(ul);
    motion.update();
    const b = byKey(ul, "b");
    b.remove();
    layout(ul);
    const appended = vi.spyOn(ul, "append");
    motion.update();
    const clone = appended.mock.calls[0]?.[0] as HTMLElement;
    expect(clone.hasAttribute(LIST_MOTION_CLONE_ATTR)).toBe(true);
    expect(clone.getAttribute("aria-hidden")).toBe("true");
    expect([clone.style.position, clone.style.top, clone.style.pointerEvents]).toEqual(["absolute", "28px", "none"]);
    expect(byKey(ul, "a").animate).not.toHaveBeenCalled();
    expect(byKey(ul, "c").animate).toHaveBeenCalledWith([{ transform: "translateY(28px)" }, { transform: "translateY(0)" }], { duration: 150, easing: "ease-out" });
    // The clone faded and was removed when its fade finished.
    expect(b.animate).not.toHaveBeenCalled();
    expect(ul.querySelector(`[${LIST_MOTION_CLONE_ATTR}]`)).toBeNull();
  });

  it("moves nothing under reduced motion, or when asked only to record", () => {
    const ul = list(["a", "b", "c"]);
    const motion = createListMotion(ul);
    motion.update();
    ul.prepend(ul.lastElementChild!);
    layout(ul);
    motion.update({ animate: false });
    expect(byKey(ul, "a").animate).not.toHaveBeenCalled();
    setMotionReader(() => true);
    ul.prepend(ul.lastElementChild!);
    layout(ul);
    motion.update();
    expect(byKey(ul, "a").animate).not.toHaveBeenCalled();
  });

  it("leaves the clone out of its own reading, and the shift guard's presses still reach real rows", () => {
    const ul = list(["a", "b", "c"]);
    const motion = createListMotion(ul);
    const guard = createShiftGuard(ul);
    motion.update();
    guard.update();
    const clone = document.createElement("li");
    clone.setAttribute(LIST_MOTION_CLONE_ATTR, "");
    clone.style.pointerEvents = "none";
    ul.append(clone);
    motion.update();
    guard.update();
    expect(byKey(ul, "a").animate).not.toHaveBeenCalled();
    motion.dispose();
    expect(ul.querySelector(`[${LIST_MOTION_CLONE_ATTR}]`)).toBeNull();
    guard.dispose();
  });
});
