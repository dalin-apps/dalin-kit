import { describe, expect, it } from "vitest";
import { shortcutLabelFor } from "./shortcut-label.js";
import {
  SIDEBAR_SHORTCUT,
  SIDEBAR_SHORTCUT_FALLBACK,
  isSidebarShortcut,
  type SidebarShortcutEvent,
} from "./sidebar-shortcut.js";

const ev = (over: Partial<SidebarShortcutEvent>): SidebarShortcutEvent => ({
  key: " ",
  code: "Space",
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...over,
});

describe("isSidebarShortcut", () => {
  it("leaves a bare Space alone, with or without Shift", () => {
    expect(isSidebarShortcut(ev({}))).toBe(false);
    expect(isSidebarShortcut(ev({ shiftKey: true }))).toBe(false);
    expect(isSidebarShortcut(ev({ code: "" }))).toBe(false);
  });

  it("matches Option/Alt+Space", () => {
    expect(isSidebarShortcut(ev({ altKey: true }))).toBe(true);
    expect(isSidebarShortcut(ev({ altKey: true, shiftKey: true }))).toBe(true);
  });

  it("matches Option+Space on macOS, which reports a non-breaking space in key", () => {
    expect(isSidebarShortcut(ev({ altKey: true, key: " " }))).toBe(true);
    expect(isSidebarShortcut(ev({ altKey: true, key: " ", code: "" }))).toBe(false);
  });

  it("matches Ctrl/Cmd+Shift+Space, the binding Windows lets through", () => {
    expect(isSidebarShortcut(ev({ ctrlKey: true, shiftKey: true }))).toBe(true);
    expect(isSidebarShortcut(ev({ metaKey: true, shiftKey: true }))).toBe(true);
  });

  it("leaves a bare Ctrl/Cmd+Space to the input method switcher", () => {
    expect(isSidebarShortcut(ev({ ctrlKey: true }))).toBe(false);
    expect(isSidebarShortcut(ev({ metaKey: true }))).toBe(false);
  });

  it("refuses AltGr, which Windows reports as Ctrl and Alt together", () => {
    expect(isSidebarShortcut(ev({ altKey: true, ctrlKey: true }))).toBe(false);
    expect(isSidebarShortcut(ev({ altKey: true, ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isSidebarShortcut(ev({ altKey: true, metaKey: true }))).toBe(false);
  });

  it("falls back to key for a synthetic event with no code", () => {
    expect(isSidebarShortcut(ev({ code: "", altKey: true }))).toBe(true);
  });

  it("ignores every other key", () => {
    for (const [key, code] of [
      ["n", "KeyN"],
      ["Enter", "Enter"],
      ["[", "BracketLeft"],
    ] as const) {
      expect(isSidebarShortcut(ev({ key, code, altKey: true }))).toBe(false);
      expect(isSidebarShortcut(ev({ key, code, ctrlKey: true, shiftKey: true }))).toBe(false);
    }
  });
});

describe("the sidebar shortcut's labels", () => {
  it("read as each platform writes them", () => {
    expect(shortcutLabelFor(true, SIDEBAR_SHORTCUT)).toBe("⌥Space");
    expect(shortcutLabelFor(false, SIDEBAR_SHORTCUT)).toBe("Alt+Space");
    expect(shortcutLabelFor(true, SIDEBAR_SHORTCUT_FALLBACK)).toBe("⌘⇧Space");
    expect(shortcutLabelFor(false, SIDEBAR_SHORTCUT_FALLBACK)).toBe("Ctrl+Shift+Space");
  });
});
