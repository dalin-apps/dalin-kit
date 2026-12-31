// @vitest-environment jsdom
import { act, useRef, useState } from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { mount, one, all, withDom, click, key, type, settle } from "../../test/dom.js";
import { ClosingPositioner } from "./closing-positioner.js";
import { RetainedWhileClosed, closeOpenPopups, ignoreHeldEscape, OpenPopupRegistration, PopupActionsProvider } from "./open-popups.js";
import { Menu, MenuContent, MenuTrigger, MenuItem, MenuSearchInput } from "./menu.js";
import { Popover, PopoverTrigger, PopoverContent } from "./popover.js";
import { MiddleTruncate, splitExtension } from "./middle-truncate.js";
import { FindBar } from "./find-bar.js";
import { SavedViewsMenu } from "./saved-views-menu.js";
import { FilterMenu } from "./filter-menu.js";
import { SelectionToolbar } from "./selection-toolbar.js";
import { ContextChip } from "./context-chip.js";
import { TableCopyMenu, tableToMarkdown, tableToCsv, tableToHtml, tableToPng } from "./table-copy-menu.js";
import { SettingsFilter, SaveMark, FoldedSettingsSection, ListRowLayout } from "./settings-feedback.js";
import { SharedTooltip, SharedTooltipProvider, TooltipScrollDismissArea } from "./shared-tooltip.js";
import { Palette, PaletteField, PaletteList, createPaletteHighlightStore } from "./palette.js";
import { CommandPalette } from "./command-palette.js";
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
async function pointer(target: Element, type: string, init: Record<string, unknown> = {}) {
  await act(async () => {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      button: 0,
      clientX: Number(init.clientX ?? 0),
      clientY: Number(init.clientY ?? 0),
    });
    for (const [key, value] of Object.entries({ pointerId: 1, pointerType: "mouse", ...init }))
      Object.defineProperty(event, key, { value });
    target.dispatchEvent(event);
  });
}

it("freezes all six placement properties while other styles remain live", async () => {
  const placement = { position: "fixed", top: 20, right: "auto", bottom: 30, left: 40, transform: "translateX(2px)" } as const;
  await mount(<ClosingPositioner open style={{ ...placement, opacity: 1 }} data-pos />);
  await mount(
    <ClosingPositioner
      open={false}
      style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, transform: "none", opacity: 0 }}
      data-pos
    />,
  );
  const node = one("[data-pos]")!;
  expect(node.style.position).toBe("fixed");
  expect(node.style.top).toBe("20px");
  expect(node.style.right).toBe("auto");
  expect(node.style.bottom).toBe("30px");
  expect(node.style.left).toBe("40px");
  expect(node.style.transform).toBe("translateX(2px)");
  expect(node.style.opacity).toBe("0");
  await mount(<ClosingPositioner open style={{ top: 90 }} data-pos />);
  expect(node.style.top).toBe("90px");
});
it("retains the last open children through a closed render and refreshes on reopen", async () => {
  await mount(
    <RetainedWhileClosed open>
      <p>First</p>
    </RetainedWhileClosed>,
  );
  await mount(<RetainedWhileClosed open={false}>{null}</RetainedWhileClosed>);
  expect(one("p")?.textContent).toBe("First");
  await mount(
    <RetainedWhileClosed open>
      <p>Second</p>
    </RetainedWhileClosed>,
  );
  expect(one("p")?.textContent).toBe("Second");
});
it("rejects held and composing Escape without notifying the owner", () => {
  const change = vi.fn(),
    cancel = vi.fn(),
    handler = ignoreHeldEscape(change);
  handler(false, { reason: "escape-key", event: new KeyboardEvent("keydown", { repeat: true }), cancel });
  handler(false, { reason: "escape-key", event: new KeyboardEvent("keydown", { isComposing: true }), cancel });
  expect(cancel).toHaveBeenCalledTimes(2);
  expect(change).not.toHaveBeenCalled();
  handler(false, { reason: "escape-key", event: new KeyboardEvent("keydown"), cancel });
  expect(change).toHaveBeenCalledTimes(1);
});
it("registers only open popups and removes registrations on unmount", async () => {
  const close = vi.fn();
  const actions = { current: { close } };
  await mount(
    <PopupActionsProvider value={actions}>
      <OpenPopupRegistration />
    </PopupActionsProvider>,
  );
  closeOpenPopups();
  expect(close).toHaveBeenCalledTimes(1);
  await mount(null);
  closeOpenPopups();
  expect(close).toHaveBeenCalledTimes(1);
});
it("closes Menu and Popover imperatively and prevents repeat Escape cascades", async () => {
  function Overlays() {
    return (
      <>
        <Menu defaultOpen>
          <MenuTrigger>Menu</MenuTrigger>
          <MenuContent>
            <MenuItem>Item</MenuItem>
          </MenuContent>
        </Menu>
        <Popover defaultOpen>
          <PopoverTrigger>Popover</PopoverTrigger>
          <PopoverContent>Content</PopoverContent>
        </Popover>
      </>
    );
  }
  await mount(<Overlays />);
  await key("Escape", one(".dl-popover"), { repeat: true });
  expect(one(".dl-popover")).not.toBeNull();
  await act(async () => closeOpenPopups());
  await settle(150);
  expect(one(".dl-popover")).toBeNull();
  expect(one(".dl-menu")).toBeNull();
});
it("search fields suppress typeahead but pass row navigation and empty horizontal arrows", async () => {
  const heard: string[] = [];
  await mount(
    <div onKeyDown={(event) => heard.push(event.key)}>
      <MenuSearchInput defaultValue="abc" />
    </div>,
  );
  await key("a", one("input"));
  await key("ArrowLeft", one("input"));
  await key("ArrowDown", one("input"));
  await key("Escape", one("input"));
  expect(heard).toEqual(["ArrowDown", "Escape"]);
  await type(one<HTMLInputElement>("input"), "");
  await key("ArrowLeft", one("input"));
  expect(heard.at(-1)).toBe("ArrowLeft");
});

it("measures truncation with Range and keeps an extension-preserving suffix", async () => {
  let update!: ResizeObserverCallback;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        update = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  let rowWidth = 90;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => DOMRect.fromRect({ width: rowWidth }));
  const rangeProto = Object.getPrototypeOf(document.createRange()) as Range;
  Object.defineProperty(rangeProto, "getBoundingClientRect", {
    configurable: true,
    value() {
      return DOMRect.fromRect({ width: this.toString().length * 10 });
    },
  });
  await mount(<MiddleTruncate split={splitExtension}>long-filename.pdf</MiddleTruncate>);
  const visible = () => one(".dl-middle-truncate")!.firstChild!.textContent!;
  expect(visible()).toBe("lon….pdf");
  expect(one(".dl-middle-truncate")?.title).toBe("long-filename.pdf");
  rowWidth = 300;
  await act(async () => update([], {} as ResizeObserver));
  expect(visible()).toBe("long-filename.pdf");
  // A row sized by its own text can come out a fraction under it; that still fits.
  rowWidth = 169.6;
  await act(async () => update([], {} as ResizeObserver));
  expect(visible()).toBe("long-filename.pdf");
  delete (rangeProto as Partial<Range>).getBoundingClientRect;
});
it("strips copy newlines and retains Unicode suffix characters", async () => {
  await mount(<MiddleTruncate>Résumé 🎹.pdf</MiddleTruncate>);
  const selection = document.getSelection()!;
  const range = document.createRange();
  range.selectNodeContents(one(".dl-middle-truncate")!.firstChild!);
  selection.removeAllRanges();
  selection.addRange(range);
  vi.spyOn(selection, "toString").mockReturnValue("Résumé\n🎹.pdf");
  const data = { setData: vi.fn() };
  const event = new Event("copy", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: data });
  one(".dl-middle-truncate")!.dispatchEvent(event);
  expect(data.setData).toHaveBeenCalledWith("text/plain", "Résumé🎹.pdf");
  expect(event.defaultPrevented).toBe(true);
});

it("FindBar refocuses and selects by request, steps both ways, and closes from buttons", async () => {
  const next = vi.fn(),
    previous = vi.fn(),
    close = vi.fn();
  const props = { query: "Piano", onQueryChange: vi.fn(), active: 1, total: 3, onNext: next, onPrevious: previous, onClose: close };
  await mount(<FindBar {...props} focusRequestId={1} />);
  const input = one<HTMLInputElement>("input")!;
  expect(document.activeElement).toBe(input);
  expect(input.selectionStart).toBe(0);
  expect(input.selectionEnd).toBe(5);
  await key("Enter", input);
  await key("Enter", input, { shiftKey: true });
  await key("Enter", input, { isComposing: true });
  expect(next).toHaveBeenCalledTimes(1);
  expect(previous).toHaveBeenCalledTimes(1);
  one<HTMLButtonElement>('button[aria-label="Next match"]')!.focus();
  await mount(<FindBar {...props} focusRequestId={2} />);
  expect(document.activeElement).toBe(input);
  await key("Escape", one('button[aria-label="Next match"]'));
  expect(close).toHaveBeenCalledTimes(1);
});
it("FindBar displays 0/0 and disables stepping with no results", async () => {
  await mount(
    <FindBar query="x" onQueryChange={() => {}} active={9} total={0} onNext={() => {}} onPrevious={() => {}} onClose={() => {}} />,
  );
  expect(one(".dl-num")?.textContent).toBe("0/0");
  expect(one(".dl-num")?.hasAttribute("data-empty")).toBe(true);
  expect(
    all<HTMLButtonElement>("button")
      .slice(0, 2)
      .every((button) => button.disabled),
  ).toBe(true);
});

it("SavedViewsMenu normalizes dirty state and updates the active view", async () => {
  const update = vi.fn();
  const props = {
    kind: { normalize: (value: string) => value.trim(), matches: (a: string, b: string) => a === b },
    views: [{ id: "a", name: "Piano", value: "one" }],
    activeId: "a",
    value: " one ",
    onSelect: vi.fn(),
    onSave: vi.fn(),
    onUpdate: update,
    onRename: vi.fn(),
    onDelete: vi.fn(),
  };
  await mount(<SavedViewsMenu {...props} />);
  expect(one(".dl-saved-view-dot")).toBeNull();
  await mount(<SavedViewsMenu {...props} value=" two " />);
  expect(one(".dl-saved-view-dot")).not.toBeNull();
  await click(one(".dl-filter"));
  const row = all('[role="menuitem"]').find((row) => row.textContent === "Update saved view");
  await click(row);
  expect(update).toHaveBeenCalledWith(props.views[0], "two");
});
it("SavedViewsMenu saves a named view without letting IME Enter commit", async () => {
  const save = vi.fn();
  await mount(
    <SavedViewsMenu
      kind={{ normalize: (value: number) => value, matches: Object.is }}
      views={[]}
      value={2}
      onSelect={() => {}}
      onSave={save}
      onUpdate={() => {}}
      onRename={() => {}}
      onDelete={() => {}}
    />,
  );
  await click(one(".dl-filter"));
  await click(all('[role="menuitem"]').find((row) => row.textContent === "Save new"));
  await type(one<HTMLInputElement>("input"), "  New view  ");
  await key("Enter", one("input"), { isComposing: true });
  expect(save).not.toHaveBeenCalled();
  await key("Enter", one("input"));
  expect(save).toHaveBeenCalledWith("New view", 2);
});
it("SelectionToolbar follows visible selection rectangles, preserves selection, and offers keyboard focus", async () => {
  const rect = DOMRect.fromRect({ x: 30, y: 80, width: 100, height: 20 });
  const rangeProto = Object.getPrototypeOf(document.createRange()) as Range;
  Object.defineProperty(rangeProto, "getClientRects", { configurable: true, value: () => [rect] });
  function Selection() {
    const containerRef = useRef<HTMLDivElement>(null);
    return (
      <>
        <div ref={containerRef} tabIndex={-1}>
          <p>Select these words</p>
        </div>
        <SelectionToolbar containerRef={containerRef}>
          <button>Copy</button>
        </SelectionToolbar>
      </>
    );
  }
  await mount(<Selection />);
  const selection = document.getSelection()!,
    range = document.createRange();
  range.selectNodeContents(one("p")!);
  selection.removeAllRanges();
  selection.addRange(range);
  await act(async () => document.dispatchEvent(new Event("selectionchange")));
  const toolbar = one(".dl-selection-toolbar")!;
  expect(toolbar.hidden).toBe(false);
  expect(toolbar.style.left).toBe("80px");
  const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  one("button")!.dispatchEvent(down);
  expect(down.defaultPrevented).toBe(true);
  expect(selection.toString()).toBe("Select these words");
  await key("F10", document.body, { altKey: true });
  expect(document.activeElement).toBe(one("button"));
  selection.removeAllRanges();
  await act(async () => document.dispatchEvent(new Event("selectionchange")));
  expect(toolbar.hidden).toBe(true);
  delete (rangeProto as Partial<Range>).getClientRects;
});
it("SelectionToolbar hides selection fully clipped by a scroll ancestor", async () => {
  const proto = Object.getPrototypeOf(document.createRange()) as Range;
  Object.defineProperty(proto, "getClientRects", {
    configurable: true,
    value: () => [DOMRect.fromRect({ x: 10, y: 200, width: 40, height: 20 })],
  });
  function Clipped() {
    const ref = useRef<HTMLDivElement>(null);
    return (
      <>
        <div style={{ overflow: "hidden" }} ref={ref}>
          <p>Hidden line</p>
        </div>
        <SelectionToolbar containerRef={ref}>
          <button>Copy</button>
        </SelectionToolbar>
      </>
    );
  }
  await mount(<Clipped />);
  const range = document.createRange();
  range.selectNodeContents(one("p")!);
  const selection = document.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  await act(async () => document.dispatchEvent(new Event("selectionchange")));
  expect(one(".dl-selection-toolbar")?.hidden).toBe(true);
  delete (proto as Partial<Range>).getClientRects;
});
it("ContextChip exposes semantic kinds, pending and invalid states", async () => {
  await mount(<ContextChip label="Long lighting cues.pdf" kind="pdf" icon={<svg />} />);
  expect(one("button")?.dataset.kind).toBe("pdf");
  expect(one(".dl-context-chip-icon svg")).not.toBeNull();
  await mount(<ContextChip label="Loading" state="pending" />);
  expect(one("button")?.getAttribute("aria-busy")).toBe("true");
  await mount(<ContextChip label="Expired" state="invalid" />);
  expect(one("button")?.getAttribute("aria-invalid")).toBe("true");
});
function sampleTable() {
  const table = document.createElement("table");
  table.innerHTML =
    '<thead><tr><th>Name</th><th style="text-align:right;background:#2f2f2f">Count</th></tr></thead><tbody><tr><td>Piano | "A"</td><td>2</td></tr></tbody>';
  return table;
}
it("exports Markdown alignment, quoted CSV and inert HTML with original header colors", () => {
  const table = sampleTable();
  document.body.append(table);
  expect(tableToMarkdown(table)).toContain("| --- | ---: |");
  expect(tableToMarkdown(table)).toContain('Piano \\| "A"');
  expect(tableToCsv(table)).toBe('"Name","Count"\r\n"Piano | ""A""","2"');
  const html = tableToHtml(table);
  expect(html).toContain("rgb(47, 47, 47)");
  expect(html).not.toContain("class=");
});
it("writes table clipboard payload and shows an inline check without a toast", async () => {
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  await mount(
    <TableCopyMenu>
      <table>
        <tbody>
          <tr>
            <th>Name</th>
          </tr>
          <tr>
            <td>Piano</td>
          </tr>
        </tbody>
      </table>
    </TableCopyMenu>,
  );
  await click(one(".dl-table-copy-trigger"));
  await click(all('[role="menuitem"]').find((row) => row.textContent === "Copy as CSV"));
  expect(writeText).toHaveBeenCalledWith('"Name"\r\n"Piano"');
  expect(one(".dl-table-copy-trigger")?.getAttribute("aria-label")).toBe("Copied");
  await settle(1220);
  expect(one(".dl-table-copy-trigger")?.getAttribute("aria-label")).toBe("Copy table");
  expect(one("[data-sonner-toast]")).toBeNull();
});
it("reports clipboard failures inline and rejects zero-sized PNG export", async () => {
  const onError = vi.fn();
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: vi.fn(async () => {
        throw Error("Denied");
      }),
    },
  });
  await mount(
    <TableCopyMenu onError={onError}>
      <table>
        <tbody>
          <tr>
            <td>Piano</td>
          </tr>
        </tbody>
      </table>
    </TableCopyMenu>,
  );
  await click(one(".dl-table-copy-trigger"));
  await click(all('[role="menuitem"]').find((row) => row.textContent === "Copy as Markdown"));
  expect(onError).toHaveBeenCalledTimes(1);
  expect(one(".dl-table-copy-status")?.textContent).toBe("Copy failed");
  await expect(tableToPng(sampleTable())).rejects.toThrow("size");
});
it("SaveMark delays saving, cancels stale timers, and fades saved feedback after two seconds", async () => {
  vi.useFakeTimers();
  await mount(<SaveMark status="saving" />);
  await advance(399);
  expect(one(".dl-save-mark-content")?.textContent).toBe("");
  await advance(1);
  expect(one(".dl-save-mark-content")?.textContent).toBe("Saving…");
  await mount(<SaveMark status="saved" />);
  expect(one(".dl-save-mark-content")?.textContent).toBe("Saved");
  await advance(1999);
  expect(one(".dl-save-mark-content")?.dataset.phase).toBe("saved");
  await advance(1);
  expect(one(".dl-save-mark-content")?.dataset.phase).toBe("fade");
  await advance(200);
  expect(one(".dl-save-mark-content")?.textContent).toBe("");
  await mount(<SaveMark status="saving" />);
  await advance(100);
  await mount(<SaveMark status="saved" />);
  await advance(300);
  expect(one(".dl-save-mark-content")?.textContent).toBe("Saved");
});
it("SaveMark leaves errors and retry inline", async () => {
  const retry = vi.fn();
  await mount(<SaveMark status="error" onRetry={retry} />);
  expect(one(".dl-save-mark-content")?.textContent).toBe("Not savedTry again");
  await click(one("button"));
  expect(retry).toHaveBeenCalledTimes(1);
});
it("FoldedSettingsSection expands matching search results and restores the user's fold", async () => {
  const section = (query: string) => (
    <FoldedSettingsSection title="Advanced" query={query}>
      <p>Notifications</p>
    </FoldedSettingsSection>
  );
  await mount(section(""));
  expect(one("button")?.getAttribute("aria-expanded")).toBe("false");
  await mount(section("notifications"));
  expect(one("button")?.getAttribute("aria-expanded")).toBe("true");
  await mount(section("missing"));
  expect(one("section")?.hidden).toBe(true);
  await mount(section(""));
  expect(one("button")?.getAttribute("aria-expanded")).toBe("false");
  await click(one("button"));
  expect(one("button")?.getAttribute("aria-expanded")).toBe("true");
});
it("ListRowLayout keeps label, value and action in their adaptive slots", async () => {
  await mount(<ListRowLayout label="Account" value="Samuel" action={<button>Edit</button>} />);
  expect(one(".dl-adaptive-row-label")?.textContent).toBe("Account");
  expect(one(".dl-adaptive-row-value")?.textContent).toBe("Samuel");
  expect(one(".dl-adaptive-row-action button")?.textContent).toBe("Edit");
});

it("opens a shared tooltip only after movement following enter and dismisses on scroll", async () => {
  vi.useFakeTimers();
  await mount(
    <SharedTooltipProvider>
      <TooltipScrollDismissArea>
        <SharedTooltip content="Search pages">
          <button>Search</button>
        </SharedTooltip>
      </TooltipScrollDismissArea>
    </SharedTooltipProvider>,
  );
  await pointer(one("button")!, "pointerover");
  await advance(900);
  expect(one('[role="tooltip"]')).toBeNull();
  await pointer(one("button")!, "pointermove");
  await advance(799);
  expect(one('[role="tooltip"]')).toBeNull();
  await advance(1);
  expect(one('[role="tooltip"]')?.textContent).toBe("Search pages");
  expect(one("button")?.getAttribute("aria-describedby")).toBeTruthy();
  await act(async () => window.dispatchEvent(new Event("scroll")));
  await advance(200);
  expect(one('[role="tooltip"]')).toBeNull();
});
it("suppresses focus tips during focus restoration", async () => {
  document.documentElement.setAttribute("data-input", "keyboard");
  await mount(
    <SharedTooltipProvider>
      <SharedTooltip content="Hidden" focusIsRestored>
        <button>Restore</button>
      </SharedTooltip>
    </SharedTooltipProvider>,
  );
  await act(async () => one<HTMLButtonElement>("button")!.focus());
  expect(one('[role="tooltip"]')).toBeNull();
});
it("renders a single shared tooltip for multiple triggers", async () => {
  vi.useFakeTimers();
  await mount(
    <SharedTooltipProvider>
      <SharedTooltip content="First">
        <button>First</button>
      </SharedTooltip>
      <SharedTooltip content="Second">
        <button>Second</button>
      </SharedTooltip>
    </SharedTooltipProvider>,
  );
  await pointer(all("button")[0]!, "pointerover");
  await pointer(all("button")[0]!, "pointermove");
  await advance(800);
  await pointer(all("button")[1]!, "pointerover");
  await pointer(all("button")[1]!, "pointermove");
  await advance(1);
  expect(all('[role="tooltip"]')).toHaveLength(1);
  expect(one('[role="tooltip"]')?.textContent).toBe("Second");
});
it("palette highlight notifications are stable and deduplicated", () => {
  const store = createPaletteHighlightStore(),
    listener = vi.fn(),
    a = { id: "a", title: "A" };
  const stop = store.subscribe(listener);
  store.set(a);
  store.set(a);
  expect(listener).toHaveBeenCalledTimes(1);
  stop();
  store.set(undefined);
  expect(listener).toHaveBeenCalledTimes(1);
});
it("arrow movement rerenders only the leaving and entering row contents", async () => {
  const items = Array.from({ length: 30 }, (_, i) => ({ id: String(i), title: `Item ${i}` }));
  const counts = new Map<string, number>();
  await mount(
    <Palette open hotkey={false} actions={items}>
      <PaletteField />
      <PaletteList
        rowContent={(item) => {
          counts.set(item.id, (counts.get(item.id) ?? 0) + 1);
          return item.title;
        }}
      />
    </Palette>,
  );
  await key("ArrowDown", one("input"));
  counts.clear();
  await key("ArrowDown", one("input"));
  expect(counts.size).toBe(2);
});
it("palette opening dismisses a previously open menu", async () => {
  function App({ open }: { open: boolean }) {
    return (
      <>
        <Menu defaultOpen>
          <MenuTrigger>More</MenuTrigger>
          <MenuContent>
            <MenuItem>Item</MenuItem>
          </MenuContent>
        </Menu>
        <CommandPalette open={open} actions={[{ id: "a", title: "A" }]} />
      </>
    );
  }
  await mount(<App open={false} />);
  expect(one(".dl-menu")).not.toBeNull();
  await mount(<App open />);
  await settle(150);
  expect(one(".dl-menu")).toBeNull();
  expect(one(".dl-palette")).not.toBeNull();
});
it("palette keeps optional opening order while new items join at the bottom", async () => {
  const a = { id: "a", title: "A" },
    b = { id: "b", title: "B" },
    c = { id: "c", title: "C" };
  const palette = (items: (typeof a)[]) => (
    <Palette open holdOrderWhileOpen results={{ query: "", groups: [{ id: "g", items }] }}>
      <PaletteField />
      <PaletteList />
    </Palette>
  );
  await mount(palette([a, b]));
  await mount(palette([c, b, a]));
  expect(all(".dl-palette-title").map((row) => row.textContent)).toEqual(["A", "B", "C"]);
});
it("activates palette drag-out at six pixels and closes before invoking the callback", async () => {
  const drag = vi.fn();
  function App() {
    const [open, setOpen] = useState(true);
    return <CommandPalette open={open} onOpenChange={setOpen} onItemDragStart={drag} actions={[{ id: "a", title: "A" }]} />;
  }
  await mount(<App />);
  const row = one(".dl-palette-row")!;
  await pointer(row, "pointerdown", { clientX: 10 });
  await pointer(document.body, "pointermove", { clientX: 15 });
  expect(drag).not.toHaveBeenCalled();
  await pointer(document.body, "pointermove", { clientX: 16 });
  expect(drag).toHaveBeenCalledTimes(1);
  expect(one(".dl-palette")).toBeNull();
});

it("MenuSearchInput passes ArrowDown into Base UI menu navigation", async () => {
  await mount(
    <Menu defaultOpen>
      <MenuTrigger>Open</MenuTrigger>
      <MenuContent>
        <MenuSearchInput autoFocus aria-label="Search rows" />
        <MenuItem>First</MenuItem>
        <MenuItem>Second</MenuItem>
      </MenuContent>
    </Menu>,
  );
  one<HTMLInputElement>("input")!.focus();
  await key("ArrowDown", one("input"));
  expect(document.activeElement?.textContent).toBe("First");
});
it("tooltip releases pending opens and updates content while already open", async () => {
  vi.useFakeTimers();
  const tree = (content: string, show = true) => (
    <SharedTooltipProvider>
      {show ? (
        <SharedTooltip content={content}>
          <button>Trigger</button>
        </SharedTooltip>
      ) : null}
    </SharedTooltipProvider>
  );
  await mount(tree("First"));
  await pointer(one("button")!, "pointerover");
  await pointer(one("button")!, "pointermove");
  await advance(800);
  await mount(tree("Changed"));
  expect(one('[role="tooltip"]')?.textContent).toBe("Changed");
  await mount(tree("Changed", false));
  await advance(300);
  expect(one('[role="tooltip"]')).toBeNull();
});
it("PNG uses a canvas blob and HTML copy writes text/html with a text/plain twin", async () => {
  const table = sampleTable();
  document.body.append(table);
  table.getBoundingClientRect = () => DOMRect.fromRect({ width: 200, height: 100 });
  for (const cell of Array.from(table.querySelectorAll("th,td")))
    cell.getBoundingClientRect = () => DOMRect.fromRect({ width: 100, height: 50 });
  const context = {
    scale: vi.fn(),
    fillRect: vi.fn(),
    save: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    restore: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);
  const blob = new Blob(["png"], { type: "image/png" });
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => callback(blob));
  expect(await tableToPng(table)).toBe(blob);
  expect(context.fillText).toHaveBeenCalledTimes(4);
  const write = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { write } });
  const Clipboard = vi.fn(function (this: object, data: Record<string, Blob | Promise<Blob>>) {
    Object.assign(this, { data });
  });
  vi.stubGlobal("ClipboardItem", Clipboard);
  await mount(<TableCopyMenu tableRef={{ current: table }} />);
  await click(one(".dl-table-copy-trigger"));
  await click(all('[role="menuitem"]').find((row) => row.textContent === "Copy as HTML"));
  expect(Object.keys(Clipboard.mock.calls[0]![0])).toEqual(["text/html", "text/plain"]);
  expect(write).toHaveBeenCalledTimes(1);
});

it("opens saved actions inside the original filter button", async () => {
  await mount(<SavedViewsMenu
    views={[]} value="x" kind={{normalize: v => v, matches: (a,b) => a===b}}
    onSelect={vi.fn()} onSave={vi.fn()} onUpdate={vi.fn()} onRename={vi.fn()} onDelete={vi.fn()}
    filter={(_,rows) => <FilterMenu>{rows}</FilterMenu>} />);
  expect(all(".dl-filter")).toHaveLength(1);
  await click(one(".dl-filter"));
  expect(one('[role="menu"]')?.textContent).toContain("Save new");
});

it("searches rendered settings and restores the prior fold on clear", async () => {
  const Label = () => <span>Lavender</span>;
  await mount(<SettingsFilter>
    <section className="st-group-wrap">Accounts</section>
    <FoldedSettingsSection title="Tags"><Label /></FoldedSettingsSection>
  </SettingsFilter>);
  const field = one<HTMLInputElement>('input[type="search"]');
  await type(field, "lavender");
  expect(one(".dl-folded-settings-trigger")?.getAttribute("aria-expanded")).toBe("true");
  expect(one(".st-group-wrap")?.hasAttribute("data-dl-filtered")).toBe(true);
  await type(field, "");
  expect(one(".dl-folded-settings-trigger")?.getAttribute("aria-expanded")).toBe("false");
  expect(one(".st-group-wrap")?.hasAttribute("data-dl-filtered")).toBe(false);
});
