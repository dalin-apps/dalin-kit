/**
 * @vitest-environment jsdom
 *
 * The shortcut table and its dispatcher: chords on each platform, `when`
 * clauses, newest scope first, a handler passing a key down, focus read at
 * the press, and keys that stand down behind an alert dialog.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmQueue } from "./confirm.js";
import {
  FAMILY_SHORTCUTS,
  capsFor,
  commandLabel,
  createShortcutTable,
  hasCommandForKeyDown,
  matchesChord,
  parseWhen,
  readFocusContext,
  registerCommands,
  setShortcutTable,
  shortcutCaps,
  whenHolds,
  type ShortcutContext,
} from "./shortcuts.js";

const press = (init: KeyboardEventInit, on: EventTarget = document.body) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  on.dispatchEvent(event);
  return event;
};
const quiet: ShortcutContext = { editableFocus: false, menuOpen: false, dialogOpen: false, alertOpen: false };
const off: Array<() => void> = [];
afterEach(() => {
  while (off.length) off.pop()!();
  setShortcutTable(createShortcutTable(FAMILY_SHORTCUTS));
  confirmQueue.reset();
  document.body.replaceChildren();
});

describe("matchesChord", () => {
  const ev = (init: Partial<KeyboardEvent>) => ({ key: "", code: "", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...init });
  it("reads Mod as ⌘ on a Mac and Ctrl elsewhere", () => {
    expect(matchesChord(ev({ key: ",", metaKey: true }), ["Mod", ","], true)).toBe(true);
    expect(matchesChord(ev({ key: ",", ctrlKey: true }), ["Mod", ","], true)).toBe(false);
    expect(matchesChord(ev({ key: ",", ctrlKey: true }), ["Mod", ","], false)).toBe(true);
    expect(matchesChord(ev({ key: ",", metaKey: true }), ["Mod", ","], false)).toBe(false);
  });
  it("needs the modifiers exactly", () => {
    expect(matchesChord(ev({ key: "k", metaKey: true, shiftKey: true }), ["Mod", "K"], true)).toBe(false);
    expect(matchesChord(ev({ key: "K", metaKey: true, shiftKey: true }), ["Mod", "Shift", "K"], true)).toBe(true);
    expect(matchesChord(ev({ key: "/" }), ["/"], true)).toBe(true);
    expect(matchesChord(ev({ key: "/", metaKey: true }), ["/"], true)).toBe(false);
  });
  it("takes a symbol as printed, whatever Shift made it", () => {
    expect(matchesChord(ev({ key: "?", shiftKey: true, code: "Slash" }), ["?"], false)).toBe(true);
  });
  it("reads the physical key under Option, which types a character of its own", () => {
    expect(matchesChord(ev({ key: "˚", code: "KeyK", altKey: true }), ["Alt", "K"], true)).toBe(true);
  });
  it("names Space either way", () => {
    expect(matchesChord(ev({ key: " ", code: "Space" }), ["Space"], true)).toBe(true);
  });
});

describe("when clauses", () => {
  it("reads !, &&, || and brackets", () => {
    const ctx = { ...quiet, editableFocus: true, readerOpen: true };
    expect(whenHolds("!editableFocus", ctx)).toBe(false);
    expect(whenHolds("readerOpen && editableFocus", ctx)).toBe(true);
    expect(whenHolds("menuOpen || (readerOpen && !dialogOpen)", ctx)).toBe(true);
    expect(whenHolds("unknownName", ctx)).toBe(false);
    expect(whenHolds((c) => c.readerOpen === true, ctx)).toBe(true);
    expect(whenHolds(undefined, ctx)).toBe(true);
  });
  it("refuses a clause it can't read, when the table is made", () => {
    expect(() => parseWhen("editableFocus &&")).toThrow();
    expect(() => parseWhen("a & b")).toThrow();
    expect(() => createShortcutTable([{ command: "x", keys: ["X"], when: "(a" }])).toThrow();
  });
});

describe("the table", () => {
  it("holds the family's set", () => {
    const table = createShortcutTable(FAMILY_SHORTCUTS);
    expect(table.keysFor("settings.open")).toEqual(["Mod", ","]);
    expect(table.keysFor("shortcuts.open")).toEqual(["Mod", "."]);
    expect(table.keysFor("account.open")).toEqual(["Mod", "/"]);
    expect(table.keysFor("palette.open")).toEqual(["/"]);
  });
  it("keeps / out of a text field", () => {
    const table = createShortcutTable(FAMILY_SHORTCUTS);
    const slash = { key: "/", code: "Slash", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false };
    expect(table.resolve(slash, () => quiet, undefined, true)).toBe("palette.open");
    expect(table.resolve(slash, () => ({ ...quiet, editableFocus: true }), undefined, true)).toBeNull();
  });
  it("reads the context only once a chord matched", () => {
    const table = createShortcutTable(FAMILY_SHORTCUTS);
    const read = vi.fn(() => quiet);
    table.resolve({ key: "q", code: "KeyQ", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false }, read, undefined, true);
    expect(read).not.toHaveBeenCalled();
  });
  it("writes the caps and the label the keycaps draw", () => {
    expect(capsFor(["Mod", "Shift", "k"], true)).toEqual(["⌘", "⇧", "K"]);
    expect(capsFor(["Mod", "Shift", "k"], false)).toEqual(["Ctrl", "Shift", "K"]);
    expect(shortcutCaps("settings.open", true)).toEqual(["⌘", ","]);
    expect(commandLabel("settings.open", false)).toBe("Ctrl+,");
    expect(commandLabel("settings.open", true)).toBe("⌘,");
    expect(shortcutCaps("nothing.here", true)).toEqual([]);
  });
});

describe("registerCommands", () => {
  const mod = /mac/i.test(navigator.platform) ? { metaKey: true } : { ctrlKey: true };

  it("runs the command for its key and stops the key there", () => {
    const open = vi.fn();
    off.push(registerCommands({ "settings.open": open }));
    press({ key: ",", ...mod });
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("lets the newest scope win, and a handler pass the key down", () => {
    const calls: string[] = [];
    off.push(registerCommands({ "settings.open": () => void calls.push("page") }));
    const stop = registerCommands({ "settings.open": () => (calls.push("reader"), false) });
    off.push(stop);
    press({ key: ",", ...mod });
    expect(calls).toEqual(["reader", "page"]);
    off.push(registerCommands({ "settings.open": () => void calls.push("top") }));
    calls.length = 0;
    press({ key: ",", ...mod });
    expect(calls).toEqual(["top"]);
  });

  it("skips a scope whose guard fails, and takes a scope off", () => {
    const calls: string[] = [];
    off.push(registerCommands({ "settings.open": () => void calls.push("page") }));
    const stop = registerCommands({ "settings.open": () => void calls.push("guarded") }, { when: () => false });
    press({ key: ",", ...mod });
    expect(calls).toEqual(["page"]);
    stop();
    const top = registerCommands({ "settings.open": () => void calls.push("gone") });
    top();
    calls.length = 0;
    press({ key: ",", ...mod });
    expect(calls).toEqual(["page"]);
  });

  it("reads focus at the press: / goes to a text field, not the palette", () => {
    const open = vi.fn();
    off.push(registerCommands({ "palette.open": open }));
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();
    press({ key: "/", code: "Slash" }, field);
    expect(open).not.toHaveBeenCalled();
    field.blur();
    press({ key: "/", code: "Slash" });
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("feeds the app's own names to a when clause", () => {
    setShortcutTable(createShortcutTable([...FAMILY_SHORTCUTS, { command: "mail.archive", keys: ["E"], when: "readerOpen" }]));
    const archive = vi.fn();
    let readerOpen = false;
    off.push(registerCommands({ "mail.archive": archive }, { context: () => ({ readerOpen }) }));
    press({ key: "e", code: "KeyE" });
    expect(archive).not.toHaveBeenCalled();
    readerOpen = true;
    press({ key: "e", code: "KeyE" });
    expect(archive).toHaveBeenCalledTimes(1);
  });

  it("runs a capture scope before a widget that swallows the key", () => {
    const open = vi.fn();
    off.push(registerCommands({ "settings.open": open }, { capture: true }));
    const widget = document.createElement("div");
    widget.addEventListener("keydown", (event) => event.stopPropagation());
    document.body.append(widget);
    press({ key: ",", ...mod }, widget);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("stands down while an alert dialog is open", () => {
    const open = vi.fn();
    off.push(registerCommands({ "settings.open": open }));
    const alert = document.createElement("div");
    alert.setAttribute("role", "alertdialog");
    document.body.append(alert);
    press({ key: ",", ...mod });
    expect(open).not.toHaveBeenCalled();
    alert.remove();
    off.push(confirmQueue.subscribe(() => {}));
    void confirmQueue.request("Delete?");
    press({ key: ",", ...mod });
    expect(open).not.toHaveBeenCalled();
  });

  it("ignores a key mid-composition", () => {
    const open = vi.fn();
    off.push(registerCommands({ "palette.open": open }));
    press({ key: "/", code: "Slash", isComposing: true });
    expect(open).not.toHaveBeenCalled();
  });

  it("prevents the default of a key a command handled, and of none it passed", () => {
    const stop = registerCommands({ "settings.open": () => {} });
    expect(press({ key: ",", ...mod }).defaultPrevented).toBe(true);
    stop();
    const passed = vi.fn(() => false);
    off.push(registerCommands({ "settings.open": passed }));
    expect(press({ key: ",", ...mod }).defaultPrevented).toBe(false);
    expect(passed).toHaveBeenCalledTimes(1);
  });

  it("keeps a key a capture scope handled from the bubbling scopes", () => {
    const below = vi.fn();
    off.push(registerCommands({ "settings.open": below }));
    off.push(registerCommands({ "settings.open": () => {} }, { capture: true }));
    press({ key: ",", ...mod });
    expect(below).not.toHaveBeenCalled();
  });

  it("leaves the default of a key an onKeyDown handled to it", () => {
    off.push(registerCommands({}, { onKeyDown: (event) => event.key !== "Escape" ? false : undefined }));
    expect(press({ key: "Escape" }).defaultPrevented).toBe(false);
  });

  it("runs an onKeyDown for keys outside the table first", () => {
    const esc = vi.fn(() => true);
    off.push(registerCommands({}, { onKeyDown: (event) => (event.key === "Escape" ? esc() : false) }));
    press({ key: "Escape" });
    expect(esc).toHaveBeenCalledTimes(1);
  });

  it("tells a widget whether a command would take its key", () => {
    off.push(registerCommands({ "settings.open": () => {} }));
    expect(hasCommandForKeyDown(new KeyboardEvent("keydown", { key: ",", ...mod }))).toBe(true);
    expect(hasCommandForKeyDown(new KeyboardEvent("keydown", { key: "j" }))).toBe(false);
  });
});

describe("readFocusContext", () => {
  it("sees a text field, an open menu and a modal dialog", () => {
    document.body.innerHTML = '<textarea></textarea><div role="menu"></div><div role="dialog" aria-modal="true"></div>';
    const ctx = readFocusContext({ target: document.querySelector("textarea") });
    expect(ctx).toMatchObject({ editableFocus: true, menuOpen: true, dialogOpen: true, alertOpen: false });
  });
  it("leaves a closing menu out", () => {
    document.body.innerHTML = '<div role="menu" data-ending-style=""></div>';
    expect(readFocusContext({ target: document.body }).menuOpen).toBe(false);
  });
});
