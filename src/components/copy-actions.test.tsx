/**
 * @vitest-environment jsdom
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, one, withDom } from "../../test/dom.js";
import { CopyError } from "../helpers/media-copy.js";
import { AnchoredToasts, COPIED_MS, CopyButton, showAnchoredToast } from "./copy-actions.js";

withDom();
afterEach(() => vi.useRealTimers());

describe("CopyButton", () => {
  it("turns to a check for 1.2s after a copy works, with no toast", async () => {
    vi.useFakeTimers();
    await mount(
      <>
        <CopyButton copy={async () => {}} label="Copy link" />
        <AnchoredToasts />
      </>,
    );
    const button = one<HTMLButtonElement>(".dl-copy-button")!;
    expect(button.getAttribute("aria-label")).toBe("Copy link");
    await act(async () => button.click());
    expect(button.getAttribute("aria-label")).toBe("Copied");
    expect(button.hasAttribute("data-copied")).toBe(true);
    expect(one(".dl-anchored-toast")).toBeNull();
    await act(async () => vi.advanceTimersByTime(COPIED_MS));
    expect(button.getAttribute("aria-label")).toBe("Copy link");
  });

  it("shows the failure's one line on the button that failed", async () => {
    await mount(
      <>
        <CopyButton copy={async () => Promise.reject(new CopyError("This kind of file can't be copied, download it instead"))} />
        <AnchoredToasts />
      </>,
    );
    const button = one<HTMLButtonElement>(".dl-copy-button")!;
    button.getBoundingClientRect = () => ({ left: 100, top: 200, width: 28, height: 28, right: 128, bottom: 228, x: 100, y: 200, toJSON: () => ({}) });
    await act(async () => button.click());
    const toast = one(".dl-anchored-toast")!;
    expect(toast.textContent).toBe("This kind of file can't be copied, download it instead");
    expect(toast.getAttribute("role")).toBe("alert");
    expect(toast.style.left).toBe("114px");
    expect(toast.getAttribute("data-side")).toBe("top");
    expect(button.hasAttribute("data-copied")).toBe(false);
  });

  it("puts a toast below a control at the top of the window, and a second replaces the first", async () => {
    await mount(<AnchoredToasts />);
    const top = document.createElement("button");
    top.getBoundingClientRect = () => ({ left: 0, top: 4, width: 20, height: 20, right: 20, bottom: 24, x: 0, y: 4, toJSON: () => ({}) });
    await act(async () => showAnchoredToast(top, "First"));
    await act(async () => showAnchoredToast(top, "Second"));
    expect(document.querySelectorAll(".dl-anchored-toast")).toHaveLength(1);
    expect(one(".dl-anchored-toast")?.textContent).toBe("Second");
    expect(one(".dl-anchored-toast")?.getAttribute("data-side")).toBe("bottom");
  });
});
