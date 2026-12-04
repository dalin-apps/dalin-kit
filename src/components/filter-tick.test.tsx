/**
 * @vitest-environment jsdom
 *
 * The filter's tick, said to a screen reader (0.20, K10 from mail's details
 * pass). A switch row in the filter menu drew a tick and nothing else, so
 * assistive tech read "Only people" the same on and off. A row with
 * `checked` is now Base UI's checkbox item: a `menuitemcheckbox` with
 * `aria-checked`. A row that adds a filter stays a plain `menuitem`, and
 * nothing a sighted reader sees changes.
 */
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { all, click, mount, one, settle, withDom } from "../../test/dom.js";
import { FilterMenu, type FilterMenuProps, type FilterOption } from "./filter-menu.js";
import { MENU_PICKED_ATTR } from "./menu.js";

withDom();

function rowNamed(name: string): HTMLElement | undefined {
  return all('[role^="menuitem"]').find((el) => el.textContent?.includes(name));
}

function props(rows: FilterOption[], overrides: Partial<FilterMenuProps> = {}): FilterMenuProps {
  return {
    facets: [
      {
        key: "mailbox",
        label: "Mailbox",
        options: [
          { key: "all", label: "All mailboxes", checked: true, count: "40", onSelect: vi.fn() },
          { key: "work", label: "Work", checked: false, count: "12", onSelect: vi.fn() },
        ],
      },
      { key: "from", label: "From", options: [{ key: "ada", label: "Ada", count: "3", onSelect: vi.fn() }] },
    ],
    groups: [rows],
    ...overrides,
  };
}

const flags = (): FilterOption[] => [
  { key: "unread", label: "Unread", checked: false, count: "4", onSelect: vi.fn() },
  { key: "starred", label: "Starred", checked: true, onSelect: vi.fn() },
  { key: "recent", label: "Last 7 days", count: "9", onSelect: vi.fn() },
];

async function open(p: FilterMenuProps) {
  await mount(<FilterMenu {...p} />);
  await click(one('[data-slot="filter-trigger"]'));
}

describe("FilterMenu's switch rows", () => {
  it("say on or off: a ticked row is a checked menuitemcheckbox, an unticked one unchecked", async () => {
    await open(props(flags()));
    const starred = rowNamed("Starred")!;
    expect(starred.getAttribute("role")).toBe("menuitemcheckbox");
    expect(starred.getAttribute("aria-checked")).toBe("true");
    const unread = rowNamed("Unread")!;
    expect(unread.getAttribute("role")).toBe("menuitemcheckbox");
    expect(unread.getAttribute("aria-checked")).toBe("false");
  });

  it("leave a row with no `checked` a plain menuitem, with no checked state", async () => {
    await open(props(flags()));
    const recent = rowNamed("Last 7 days")!;
    expect(recent.getAttribute("role")).toBe("menuitem");
    expect(recent.hasAttribute("aria-checked")).toBe(false);
  });

  it("look as they did: the row's class, the tick on a ticked row, the count on the rest", async () => {
    await open(props(flags()));
    for (const name of ["Unread", "Starred", "Last 7 days"]) {
      const row = rowNamed(name)!;
      expect(row.classList.contains("dl-menu-item"), name).toBe(true);
      expect(row.getAttribute("data-slot"), name).toBe("menu-item");
    }
    const starred = rowNamed("Starred")!;
    expect(starred.querySelector("svg.dl-menu-end")).not.toBeNull();
    expect(starred.querySelector(".dl-filter-count")).toBeNull();
    const unread = rowNamed("Unread")!;
    expect(unread.querySelector("svg")).toBeNull();
    expect(unread.querySelector(".dl-filter-count")?.textContent).toBe("4");
  });

  it("run the app's action and close the menu, as a plain row does", async () => {
    const rows = flags();
    await open(props(rows));
    await click(rowNamed("Unread"));
    await settle(60);
    expect(rows[0]!.onSelect).toHaveBeenCalledOnce();
    expect(rowNamed("Unread")).toBeUndefined();
  });

  it("blink off when the pointer picks one, as a plain row does", async () => {
    const rows = flags();
    await open(props(rows));
    const row = rowNamed("Unread")!;
    await act(async () => {
      row.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));
      row.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, detail: 1 }));
    });
    expect(rows[0]!.onSelect).toHaveBeenCalledOnce();
    expect(row.hasAttribute(MENU_PICKED_ATTR)).toBe(true);
  });

  it("take the tick from the app alone: a pick changes nothing until the app says so", async () => {
    const rows = flags();
    await open(props(rows, { open: true }));
    await click(rowNamed("Starred"));
    await settle(60);
    expect(rows[1]!.onSelect).toHaveBeenCalledOnce();
    expect(rowNamed("Starred")!.getAttribute("aria-checked")).toBe("true");
  });

  it("say which mailbox is on inside a facet's submenu too", async () => {
    await open(props(flags()));
    await click(all('[data-slot="menu-sub-trigger"]').find((el) => el.textContent?.includes("Mailbox")));
    await settle(60);
    expect(rowNamed("All mailboxes")!.getAttribute("aria-checked")).toBe("true");
    expect(rowNamed("Work")!.getAttribute("aria-checked")).toBe("false");
  });

  it("say it on a phone's facet page as well", async () => {
    await open(props(flags(), { variant: "phone" }));
    await click(rowNamed("Mailbox"));
    expect(rowNamed("All mailboxes")!.getAttribute("role")).toBe("menuitemcheckbox");
    expect(rowNamed("Work")!.getAttribute("aria-checked")).toBe("false");
    expect(rowNamed("From")).toBeUndefined();
  });
});
