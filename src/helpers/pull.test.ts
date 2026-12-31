/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PULL_CLOSE_MS,
  PULL_MAX_PX,
  PULL_MIN_SPIN_MS,
  PULL_OPEN_PX,
  PULL_SPIN_MS,
  createPullToSync,
  pullDistance,
  spinFinish,
  spinRestAngle,
} from "./pull.js";

describe("the pull's math", () => {
  it("resists at half speed and caps", () => {
    expect(pullDistance(-10)).toBe(0);
    expect(pullDistance(80)).toBe(40);
    expect(pullDistance(1000)).toBe(PULL_MAX_PX);
  });
  it("rests the wheel on its next full turn, never back", () => {
    expect(spinRestAngle(10)).toBe(360);
    expect(spinRestAngle(360)).toBe(360);
    expect(spinRestAngle(361)).toBe(720);
  });
  it("finishes a fast sync at the spin's own speed, after the floor", () => {
    const speed = 360 / PULL_SPIN_MS;
    const fast = spinFinish(200, 0);
    expect(fast.restDeg).toBe(spinRestAngle(200 + PULL_MIN_SPIN_MS * speed));
    expect((fast.restDeg - fast.nowDeg) / fast.durationMs).toBeCloseTo(speed);
    expect(fast.durationMs).toBeGreaterThanOrEqual(PULL_MIN_SPIN_MS);
  });
  it("runs out a long sync's turn in flight, never more than one turn", () => {
    const speed = 360 / PULL_SPIN_MS;
    const slow = spinFinish(200, 2500);
    expect(slow.nowDeg).toBeCloseTo(200 + 2500 * speed);
    expect(slow.restDeg % 360).toBe(0);
    expect(slow.durationMs).toBeLessThanOrEqual(PULL_SPIN_MS);
    expect((slow.restDeg - slow.nowDeg) / slow.durationMs).toBeCloseTo(speed);
  });
});

/** A strip as <PullStrip> draws it, with an animate() that records its calls. */
function makeStrip() {
  const el = document.createElement("div");
  el.dataset.ready = "false";
  el.innerHTML = '<span data-pull-icon></span><span data-pull-label>Pull to sync</span>';
  const icon = el.querySelector<HTMLElement>("[data-pull-icon]")!;
  const calls: { keyframes: Keyframe[]; options: KeyframeAnimationOptions; anim: { currentTime: number; cancel: () => void; onfinish: (() => void) | null } }[] = [];
  icon.animate = ((keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    const anim = { currentTime: 0, cancel: vi.fn(), onfinish: null as (() => void) | null };
    calls.push({ keyframes, options, anim });
    return anim as unknown as Animation;
  }) as HTMLElement["animate"];
  return { el, calls, text: () => el.querySelector("[data-pull-label]")!.textContent };
}

describe("createPullToSync", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("opens with the pull, arms past the line and says so once", () => {
    const { el, text } = makeStrip();
    const onReady = vi.fn();
    const pull = createPullToSync(() => el, () => ({ onPull: async () => {}, onReady }));
    pull.move(40);
    expect(el.style.height).toBe("20px");
    expect(text()).toBe("Pull to sync");
    pull.move(200);
    pull.move(210);
    expect(el.dataset.ready).toBe("true");
    expect(text()).toBe("Release to sync");
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it("closes without a sync when released short of the line", async () => {
    const { el } = makeStrip();
    const onPull = vi.fn(async () => {});
    const pull = createPullToSync(() => el, () => ({ onPull }));
    pull.move(60);
    pull.end(true);
    expect(onPull).not.toHaveBeenCalled();
    expect(el.style.height).toBe("0px");
  });

  it("keeps the wheel at its speed after a sync that ends at once", async () => {
    const { el, calls, text } = makeStrip();
    const onDone = vi.fn();
    const pull = createPullToSync(() => el, () => ({ onPull: async () => {}, onDone }));
    pull.move(200);
    pull.end(true);
    expect(el.style.height).toBe(`${PULL_OPEN_PX}px`);
    expect(text()).toBe("Syncing");
    expect(pull.syncing()).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    // The spin, then its finish: linear, at one turn per PULL_SPIN_MS.
    expect(calls).toHaveLength(2);
    const finish = calls[1]!;
    expect(finish.options.easing).toBe("linear");
    const from = parseFloat(String(finish.keyframes[0]!.transform).slice(7));
    const to = parseFloat(String(finish.keyframes[1]!.transform).slice(7));
    expect(to % 360).toBe(0);
    expect((to - from) / Number(finish.options.duration)).toBeCloseTo(360 / PULL_SPIN_MS);
    expect(Number(finish.options.duration)).toBeGreaterThanOrEqual(PULL_MIN_SPIN_MS);
    finish.anim.onfinish?.();
    expect(onDone).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(PULL_CLOSE_MS);
    expect(pull.syncing()).toBe(false);
    expect(text()).toBe("Pull to sync");
  });

  it("keeps the gesture threshold separate from strip height", () => {
    const { el } = makeStrip();
    const pull = createPullToSync(() => el, () => ({ onPull: async () => true }));
    pull.move(127);
    expect(el.dataset.ready).toBe("false");
    pull.move(128);
    expect(el.dataset.ready).toBe("true");
    expect(el.style.height).toBe("48px");
    pull.move(400);
    expect(el.style.height).toBe("56px");
    pull.end(false);
    expect(el.style.height).toBe("0px");
  });

  it.each([true, false, "reject"])("only confirms explicit success (%s)", async (result) => {
    const { el, text } = makeStrip();
    el.querySelector("[data-pull-icon]")!.innerHTML = '<svg><g data-pull-sheet=""></g></svg>';
    const pull = createPullToSync(() => el, () => ({
      successLabel: "Synced",
      onPull: async () => {
        if (result === "reject") throw new Error("offline");
        return result;
      },
    }));
    pull.move(64);
    expect(el.querySelector<SVGGElement>("g")!.style.transform).toBe("translateY(2.5px)");
    pull.move(128);
    pull.end(true);
    expect(el.style.height).toBe("32px");
    await vi.advanceTimersByTimeAsync(0);
    expect(text()).toBe(result === true ? "Synced" : "Syncing");
    expect(el.style.height).toBe(result === true ? "32px" : "0px");
    await vi.advanceTimersByTimeAsync(500 + PULL_CLOSE_MS);
    expect(el.dataset.success).toBeUndefined();
    expect(pull.syncing()).toBe(false);
  });

  it("uses the app's words short of the line", () => {
    const { el, text } = makeStrip();
    const pull = createPullToSync(() => el, () => ({ onPull: async () => {}, pullLabel: () => "Live · pull to sync" }));
    pull.move(20);
    expect(text()).toBe("Live · pull to sync");
    // Released short of the line, the strip closes with those words, then
    // goes back to the plain ones once it is shut.
    pull.end(true);
    expect(text()).toBe("Live · pull to sync");
    vi.advanceTimersByTime(PULL_CLOSE_MS);
    expect(text()).toBe("Pull to sync");
  });
});
