/**
 * @vitest-environment jsdom
 *
 * Search takes the family's press from the pointer (0.20, P6 from mail's
 * details pass). The phone header's icons, the search sheet's rows and its
 * Cancel pressed from `:active`, which a touch browser applies after the
 * tap, while the rest of the family pressed as the finger landed
 * (`watchPress`, 0.14). They carry `dl-press` now, so the watcher marks
 * them, and an app's own `:active` press that leaves `dl-press` out leaves
 * them alone. A palette row is marked too and keeps its own look.
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readCss, rulesWith, splitList } from "../../test/css.js";
import { all, click, mount, one, settle, withDom } from "../../test/dom.js";
import { setMotionReader } from "../helpers/motion.js";
import { PRESSED_ATTR, PRESS_CLASS, RELEASED_ATTR, pressTarget, watchPress } from "../helpers/press.js";
import { Palette, PaletteField, PaletteList } from "./palette.js";
import { PhoneHeader } from "./phone-header.js";
import { PhoneSearch } from "./phone-search.js";
import type { PaletteItem } from "./palette-types.js";

withDom();

let stop: (() => void) | null = null;
let still = false;
let quiet: (() => void) | null = null;

beforeEach(() => {
  still = false;
  quiet = setMotionReader(() => still);
  stop = watchPress();
});
afterEach(() => {
  stop?.();
  stop = null;
  quiet?.();
  quiet = null;
});

/** One pointer event on an element, as a browser sends it. */
function pointer(type: string, el: Element): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 10, clientY: 10 });
  Object.defineProperty(event, "pointerId", { value: 1 });
  Object.defineProperty(event, "isPrimary", { value: true });
  act(() => {
    el.dispatchEvent(event);
  });
}

const pressed = (el: Element) => el.hasAttribute(PRESSED_ATTR);
const released = (el: Element) => el.hasAttribute(RELEASED_ATTR);

function Search() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PhoneHeader title="Inbox" onSearch={() => setOpen(true)} />
      <PhoneSearch
        open={open}
        onOpenChange={setOpen}
        placeholder="Search mail"
        action={{ label: "Compose", icon: <svg />, onSelect: vi.fn() }}
        sections={[{ heading: "Recent", rows: [{ id: "a", title: "Marcus Chen", onSelect: vi.fn() }] }]}
      />
    </>
  );
}

describe("the phone's search, under the pointer's press", () => {
  it("marks the header's search glass as the finger lands, and settles it once on the lift", async () => {
    await mount(<Search />);
    const glass = one(".dl-phone-search-icon")!;
    expect(glass.classList.contains(PRESS_CLASS)).toBe(true);
    pointer("pointerdown", glass);
    expect(pressed(glass)).toBe(true);
    pointer("pointerup", glass);
    expect(pressed(glass)).toBe(false);
    expect(released(glass)).toBe(true);
  });

  it("marks a search row, the create action row and Cancel", async () => {
    await mount(<Search />);
    await click(one(".dl-phone-search-icon"));
    const controls = [...all(".dl-phone-search-row"), one(".dl-phone-search-cancel")!];
    expect(controls).toHaveLength(3);
    for (const control of controls) {
      expect(control.classList.contains(PRESS_CLASS), control.textContent ?? "").toBe(true);
      expect(pressTarget(control)).toBe(control);
      pointer("pointerdown", control);
      expect(pressed(control), control.textContent ?? "").toBe(true);
      pointer("pointercancel", control);
      expect(pressed(control)).toBe(false);
      expect(released(control)).toBe(false);
    }
  });

  it("marks the row, not the words the finger landed on", async () => {
    await mount(<Search />);
    await click(one(".dl-phone-search-icon"));
    const row = all(".dl-phone-search-row").find((el) => el.textContent?.includes("Marcus"))!;
    const words = row.querySelector(".dl-phone-search-one")!;
    pointer("pointerdown", words);
    expect(pressed(row)).toBe(true);
    expect(pressed(words)).toBe(false);
  });

  it("presses nothing from the keyboard, and plays no settle under reduced motion", async () => {
    await mount(<Search />);
    const glass = one(".dl-phone-search-icon")!;
    act(() => {
      glass.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(pressed(glass)).toBe(false);
    still = true;
    pointer("pointerdown", glass);
    expect(pressed(glass)).toBe(true);
    pointer("pointerup", glass);
    expect(released(glass)).toBe(false);
  });
});

describe("the palette's rows, under the pointer's press", () => {
  const item = (id: string, title: string, extra: Partial<PaletteItem> = {}): PaletteItem => ({ id, title, onSelect: vi.fn(), ...extra });

  it("marks a row as the pointer lands, and lets go on the lift", async () => {
    await mount(
      <Palette open actions={[item("new", "New message"), item("trash", "Empty trash")]}>
        <PaletteField />
        <PaletteList />
      </Palette>,
    );
    await settle();
    const [row] = all(".dl-palette-row");
    expect(row).toBeDefined();
    pointer("pointerdown", row!.firstElementChild ?? row!);
    expect(pressed(row!)).toBe(true);
    pointer("pointerup", row!);
    expect(pressed(row!)).toBe(false);
  });

  it("leaves a row that can't run alone, as Base UI marks one", () => {
    const off = document.createElement("div");
    off.className = "dl-palette-row";
    off.setAttribute("data-disabled", "");
    document.body.appendChild(off);
    expect(pressTarget(off)).toBeNull();
    off.removeAttribute("data-disabled");
    expect(pressTarget(off)).toBe(off);
    off.remove();
  });
});

describe("palette.css, the row's press", () => {
  const css = readCss("palette");
  const [list, body] = rulesWith(css, ".dl-palette-row:active")[0]!;

  it("is the highlight one step darker, from the pointer's mark while a watcher runs and from :active where none does", () => {
    expect(splitList(list)).toEqual([
      ':where(html:not([data-dl-press])) .dl-palette-row:active:not([data-disabled], [aria-disabled="true"])',
      '.dl-palette-row[data-pressed]:not([data-disabled], [aria-disabled="true"])',
    ]);
    expect(body).toContain("filter: brightness(var(--dl-press-dim, 0.92))");
    expect(body).not.toMatch(/scale|animation/);
  });
});
