/**
 * @vitest-environment jsdom
 *
 * The phone's hold for a failure (0.20, P10 from mail's details pass). The
 * phone held a toast 4s only when it had a button, so an error with none, a
 * refused write, popped for 1.15s and dove behind the pill before it could
 * be read. A failure now holds 4s on the phone, as it does on the desktop,
 * with a button or without. Every other kind keeps its own hold.
 */
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { setToastsExpanded } from "./toast-stack.js";
import { Toaster } from "./toaster.js";
import { withPill } from "../../test/pill.js";

// The announce clock runs for a docked stack, and a stack docks only beside a pill.
withPill();

let host: HTMLElement;
let root: Root;
let phone = true;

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
  phone = true;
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

async function mount() {
  await act(async () => {
    root.render(createElement(Toaster));
  });
}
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

const has = (name: string) => document.querySelector("[data-sonner-toaster]")?.classList.contains(name) ?? false;
const undo = { label: "Undo", onClick: () => {} };

describe("the phone's announce hold", () => {
  it("holds a failure with no button for 4s, where it used to dive after 1.15s", async () => {
    await mount();
    await raise(() => toast.error("Couldn't archive. You're offline."));
    await wait(1200);
    expect(has("toast-announcing")).toBe(true);
    expect(has("toast-slotting")).toBe(false);
    await wait(2800);
    expect(has("toast-slotting")).toBe(true);
  });

  it("holds a failure with a button for 4s, as before", async () => {
    await mount();
    await raise(() => toast.error("Couldn't send", { action: undo }));
    await wait(3900);
    expect(has("toast-slotting")).toBe(false);
    await wait(120);
    expect(has("toast-slotting")).toBe(true);
  });

  it.each([
    ["success", () => toast.success("Archived")],
    ["info", () => toast.info("Moved to Work")],
    ["warning", () => toast.warning("Only 3 of 4 moved")],
    ["a bare toast", () => toast("Saved")],
  ] as const)("keeps the short hold for %s with no button", async (_kind, fire) => {
    await mount();
    await raise(fire);
    await wait(1100);
    expect(has("toast-slotting")).toBe(false);
    await wait(60);
    expect(has("toast-slotting")).toBe(true);
  });

  it("keeps the long hold for any kind with a button", async () => {
    await mount();
    await raise(() => toast.success("Archived", { action: undo }));
    await wait(1200);
    expect(has("toast-slotting")).toBe(false);
    await wait(2800);
    expect(has("toast-slotting")).toBe(true);
  });

  it("holds a burst as long as its failure, whatever arrived with it", async () => {
    await mount();
    await raise(() => {
      toast.success("Archived");
      toast.error("Couldn't move 2");
    });
    await wait(1200);
    expect(has("toast-slotting")).toBe(false);
  });
});

describe("the desktop's hold, unchanged", () => {
  beforeEach(() => {
    phone = false;
  });

  it("holds a failure for 4s and anything else with no button for 1.6s", async () => {
    await mount();
    await raise(() => toast.error("Couldn't archive"));
    await wait(1700);
    expect(has("toast-slotting")).toBe(false);
    await wait(2300);
    expect(has("toast-slotting")).toBe(true);
    await wait(1000);
    await raise(() => toast.success("Archived"));
    await wait(1560);
    expect(has("toast-slotting")).toBe(false);
    await wait(60);
    expect(has("toast-slotting")).toBe(true);
  });
});
