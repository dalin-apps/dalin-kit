/**
 * @vitest-environment jsdom
 *
 * Focus handed back with no ring (0.19): a surface the pointer opened gives
 * its trigger focus back without the keyboard ring, however it closed, and
 * one the keyboard opened gives it back with the ring as before. Runs the
 * real Base UI parts. jsdom draws no ring, so these read the options each
 * `focus()` carries: Base UI asks for the ring by name when a key closed
 * the surface (`focusVisible: true`), and the kit's return asks for none.
 */
import { Dialog } from "@base-ui/react/dialog";
import { StrictMode, act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { click, key, mount, one, settle, withDom } from "../../test/dom.js";
import { INPUT_ATTR, watchInputModality } from "../helpers/input-modality.js";
import { QuietReturn, useQuietReturn } from "../helpers/quiet-return.js";
import { CommandPalette } from "./command-palette.js";
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "./context-menu.js";
import { Menu, MenuContent, MenuItem, MenuSub, MenuSubContent, MenuSubTrigger, MenuTrigger } from "./menu.js";
import { Popover, PopoverContent, PopoverTrigger } from "./popover.js";
import { Sheet, SheetBody, SheetContent, SheetTitle, SheetTrigger } from "./sheet.js";

withDom();

type Sent = (FocusOptions & { focusVisible?: boolean }) | undefined;
const real = HTMLElement.prototype.focus;
/** Every focus() that reached the browser, with the options it carried. */
let calls: Array<[el: Element, options: Sent]>;
let stop: () => void;

beforeEach(() => {
  document.documentElement.removeAttribute(INPUT_ATTR);
  stop = watchInputModality();
  calls = [];
  HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
    calls.push([this, options]);
    real.call(this, options);
  };
});
afterEach(() => {
  HTMLElement.prototype.focus = real;
  stop();
  document.documentElement.removeAttribute(INPUT_ATTR);
});

/** The pointer or a key takes the turn, as `watchInputModality` hears it. */
const withPointer = () => window.dispatchEvent(new Event("pointerdown"));
const withKeyboard = () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
/** The options of the last focus() a control was sent. */
const lastSent = (el: Element | null): Sent => calls.filter(([to]) => to === el).at(-1)?.[1];
const owns = (el: Element | null) => Object.prototype.hasOwnProperty.call(el, "focus");

/** Opens with the pointer or a key, closes with Escape, and reports how the trigger got focus back. */
async function openThenEscape(how: "pointer" | "keyboard" | "unwatched", trigger: () => HTMLElement | null, surface: string) {
  if (how === "pointer") withPointer();
  else if (how === "keyboard") withKeyboard();
  else {
    stop();
    document.documentElement.removeAttribute(INPUT_ATTR);
  }
  trigger()!.focus();
  await click(trigger());
  await settle(60);
  expect(one(surface), `${surface} opened`).not.toBeNull();
  calls = [];
  // Escape is a key, so the turn is the keyboard's by the time focus returns.
  await key("Escape");
  await settle(400);
  expect(one(surface), `${surface} closed`).toBeNull();
  return { focused: document.activeElement === trigger(), sent: lastSent(trigger()), shadowed: owns(trigger()) };
}

function RowMenu(): ReactNode {
  return (
    <Menu>
      <MenuTrigger className="more">More</MenuTrigger>
      <MenuContent>
        <MenuItem>Reply</MenuItem>
        <MenuSub>
          <MenuSubTrigger>Move to</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem>Archive</MenuItem>
          </MenuSubContent>
        </MenuSub>
      </MenuContent>
    </Menu>
  );
}

function Filters(): ReactNode {
  return (
    <Popover>
      <PopoverTrigger className="filters">Filters</PopoverTrigger>
      <PopoverContent>
        <button type="button">Unread</button>
      </PopoverContent>
    </Popover>
  );
}

function Search(): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="glass" onClick={() => setOpen(true)}>
        Search
      </button>
      <CommandPalette open={open} onOpenChange={setOpen} hotkey={false} actions={[{ id: "new", title: "New page", onSelect: () => {} }]} />
    </>
  );
}

function MoveSheet(): ReactNode {
  return (
    <Sheet>
      <SheetTrigger className="move">Move</SheetTrigger>
      <SheetContent>
        <SheetBody>
          <SheetTitle>Move to</SheetTitle>
          <button type="button">Receipts</button>
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}

/** A surface an app builds from Base UI's parts, as mail's composer is. */
function Compose(): ReactNode {
  return (
    <Dialog.Root>
      <Dialog.Trigger className="compose">Compose</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Popup className="composer">
          <QuietReturn />
          <Dialog.Title>New message</Dialog.Title>
          <input aria-label="To" />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const SURFACES = [
  ["<Menu>", <RowMenu key="menu" />, ".more", ".dl-menu"],
  ["<Popover>", <Filters key="popover" />, ".filters", ".dl-popover"],
  ["<CommandPalette>", <Search key="palette" />, ".glass", ".dl-palette"],
  ["<Sheet>", <MoveSheet key="sheet" />, ".move", ".dl-sheet"],
  ["a Base UI dialog holding <QuietReturn>", <Compose key="compose" />, ".compose", ".composer"],
] as const;

describe("a surface the pointer opened, closed with Escape", () => {
  it.each(SURFACES)("%s gives its trigger focus back with no ring", async (_name, tree, trigger, surface) => {
    await mount(tree);
    const back = await openThenEscape("pointer", () => one(trigger), surface);
    expect(back.focused).toBe(true);
    expect(back.sent?.focusVisible).toBe(false);
    // One focus only: the control's own focus() is back for the next.
    expect(back.shadowed).toBe(false);
  });
});

describe("a surface the keyboard opened, closed with Escape", () => {
  it.each(SURFACES)("%s gives its trigger focus back with the ring, as before", async (_name, tree, trigger, surface) => {
    await mount(tree);
    const back = await openThenEscape("keyboard", () => one(trigger), surface);
    expect(back.focused).toBe(true);
    expect(back.sent?.focusVisible).toBe(true);
    expect(back.shadowed).toBe(false);
  });
});

describe("where nothing watches the input", () => {
  it.each(SURFACES)("%s is left as Base UI returns it", async (_name, tree, trigger, surface) => {
    await mount(tree);
    const back = await openThenEscape("unwatched", () => one(trigger), surface);
    expect(back.focused).toBe(true);
    expect(back.sent?.focusVisible).toBe(true);
  });
});

describe("<ContextMenu>, the return", () => {
  function List({ modal }: { modal?: boolean }): ReactNode {
    return (
      <>
        <button type="button" className="before">
          Inbox
        </button>
        <ContextMenu modal={modal}>
          <ContextMenuTrigger className="row">Thanksgiving plans</ContextMenuTrigger>
          <ContextMenuContent>
            <MenuItem>Reply</MenuItem>
          </ContextMenuContent>
        </ContextMenu>
      </>
    );
  }
  const rightClick = async (el: Element) => {
    const at = { clientX: 40, clientY: 60 };
    await act(async () => {
      for (const name of ["pointerdown", "mousedown"]) el.dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true, button: 2, ...at }));
      el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, ...at }));
      for (const name of ["pointerup", "mouseup"]) el.dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true, button: 2, ...at }));
    });
    await settle(60);
  };

  it.each([
    ["the kit's own menu", false],
    ["Base UI's modal menu", true],
  ])("gives focus back with no ring to what had it before a right click, in %s", async (_name, modal) => {
    await mount(<List modal={modal} />);
    const before = one<HTMLButtonElement>(".before")!;
    before.focus();
    // The right click is a real pointerdown, which bubbles to the watcher.
    await rightClick(one(".row")!);
    expect(one(".dl-menu")).not.toBeNull();
    calls = [];
    await key("Escape");
    await settle(400);
    expect(one(".dl-menu")).toBeNull();
    expect(document.activeElement).toBe(before);
    expect(lastSent(before)?.focusVisible).toBe(false);
    expect(owns(before)).toBe(false);
  });

  it("keeps the ring for a menu a key opened", async () => {
    await mount(<List />);
    const before = one<HTMLButtonElement>(".before")!;
    before.focus();
    await rightClick(one(".row")!);
    // The Menu key or Shift F10 sends a contextmenu event with no press before it.
    await key("Escape");
    await settle(400);
    withKeyboard();
    await act(async () => {
      one(".row")!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 60 }));
    });
    await settle(60);
    expect(one(".dl-menu")).not.toBeNull();
    calls = [];
    await key("Escape");
    await settle(400);
    expect(document.activeElement).toBe(before);
    expect(lastSent(before)?.focusVisible).toBe(true);
  });
});

describe("what the return leaves alone", () => {
  it("draws the ring again on the next Tab back to the control", async () => {
    await mount(<RowMenu />);
    await openThenEscape("pointer", () => one(".more"), ".dl-menu");
    const trigger = one<HTMLElement>(".more")!;
    trigger.blur();
    calls = [];
    trigger.focus({ focusVisible: true } as FocusOptions);
    expect(lastSent(trigger)).toEqual({ focusVisible: true });
  });

  it("does not pull focus back to the trigger: Base UI still decides whether it returns", async () => {
    // A press on another control closes the menu and takes focus there.
    await mount(
      <>
        <RowMenu />
        <input className="other" aria-label="Search" />
      </>,
    );
    withPointer();
    await click(one(".more"));
    expect(one(".dl-menu")).not.toBeNull();
    const other = one<HTMLInputElement>(".other")!;
    await act(async () => {
      for (const name of ["pointerdown", "mousedown"]) other.dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true }));
      other.focus();
      for (const name of ["pointerup", "mouseup", "click"]) other.dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true }));
    });
    await settle(400);
    expect(one(".dl-menu")).toBeNull();
    expect(document.activeElement).toBe(other);
  });

  it("lets go of a trigger nothing focused, once the hold is over", async () => {
    await mount(
      <>
        <RowMenu />
        <input className="other" aria-label="Search" />
      </>,
    );
    withPointer();
    await click(one(".more"));
    const other = one<HTMLInputElement>(".other")!;
    await act(async () => {
      for (const name of ["pointerdown", "mousedown"]) other.dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true }));
      other.focus();
      for (const name of ["pointerup", "mouseup", "click"]) other.dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true }));
    });
    await settle(1200);
    expect(owns(one(".more"))).toBe(false);
  });

  it("holds through React's double mount in development", async () => {
    await mount(
      <StrictMode>
        <RowMenu />
      </StrictMode>,
    );
    const back = await openThenEscape("pointer", () => one(".more"), ".dl-menu");
    expect(back.focused).toBe(true);
    expect(back.sent?.focusVisible).toBe(false);
    expect(back.shadowed).toBe(false);
  });
});

describe("useQuietReturn, for a surface that stays mounted", () => {
  function Panel({ open }: { open: boolean }): ReactNode {
    useQuietReturn(open);
    return open ? <div className="panel" /> : null;
  }
  function Host(): ReactNode {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" className="opener" onClick={() => setOpen((was) => !was)}>
          Panel
        </button>
        <Panel open={open} />
      </>
    );
  }

  it("marks what had focus as it opened, each time it closes after a pointer opened it", async () => {
    await mount(<Host />);
    const opener = one<HTMLElement>(".opener")!;
    opener.focus();
    withPointer();
    await click(opener);
    expect(owns(opener)).toBe(false);
    await click(opener);
    expect(owns(opener)).toBe(true);
    calls = [];
    opener.focus({ focusVisible: true } as FocusOptions);
    expect(lastSent(opener)).toEqual({ focusVisible: false });
  });

  it("marks nothing when a key opened it", async () => {
    await mount(<Host />);
    const opener = one<HTMLElement>(".opener")!;
    opener.focus();
    withKeyboard();
    await click(opener);
    await click(opener);
    expect(owns(opener)).toBe(false);
  });

  it("reads how it was opened afresh each time", async () => {
    await mount(<Host />);
    const opener = one<HTMLElement>(".opener")!;
    opener.focus();
    withKeyboard();
    await click(opener);
    await click(opener);
    expect(owns(opener)).toBe(false);
    withPointer();
    await click(opener);
    await click(opener);
    expect(owns(opener)).toBe(true);
  });
});
