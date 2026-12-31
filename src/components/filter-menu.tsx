"use client";

import { useEffect, useRef, useState, type FocusEvent, type ReactElement, type ReactNode, type RefObject } from "react";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { cx } from "./cx.js";
import { CheckGlyph, ChevronLeftGlyph, ChevronRightGlyph, FilterGlyph } from "./icons.js";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
  pickHandlers,
  type MenuContentProps,
} from "./menu.js";

/** One row the menu offers: a filter to add, or a switch that ticks. */
export type FilterOption = {
  key: string;
  label: ReactNode;
  /** How many results it leaves, at the row's right end. Format it with `filterCount`. */
  count?: ReactNode;
  /**
   * Ticks the row, for a switch that is on (mail's "Only people"). A ticked
   * row shows no count. A row with `checked`, true or false, is a switch: a
   * screen reader hears it as a checkbox in the menu, on or off. Leave it
   * out for a row that adds a filter.
   */
  checked?: boolean;
  onSelect: () => void;
};

/**
 * A kind of filter with its own list: mail's From, Date and Mailbox. On a
 * computer it is a submenu; on a phone it is a page swapped into the menu,
 * with a back row at its top.
 */
export type FilterFacet = {
  key: string;
  label: string;
  /** The rows, or undefined while they load. `onFacetOpen` says when to fetch them. */
  options?: readonly FilterOption[];
  /** What the list says while it has no rows: "Counting", "No senders". */
  empty?: ReactNode;
};

/** A choice made once, at the top of the menu: mail's "Search in", this mailbox or all mail. */
export type FilterChoice = {
  label: string;
  value: string;
  options: readonly { value: string; label: ReactNode }[];
  onChange: (value: string) => void;
  /**
   * A pick closes the menu. Off by default, Base UI's rule for a radio row,
   * which suits a choice made among other filters (mail's "Search in"); on
   * for a choice that is the whole errand (notes' "Show"). An app that closed
   * the menu itself on a pick left Base UI's focus return running after the
   * close, which pulled focus out of whatever the reader opened next.
   */
  closes?: boolean;
};

export type FilterMenuProps = {
  /** The control's name, for its tooltip and a screen reader. "Filters", "Filters: only Work". */
  label?: string;
  /**
   * The colour of the dot on the glyph, while a filter is on: a mailbox's
   * colour, Archive's red. Its presence is what marks the filter on, so
   * leave it out when nothing is narrowed (the owner's pick on 2026-11-24:
   * the coloured dot, in all four apps).
   */
  dot?: string | null;
  children?: ReactNode;
  choice?: FilterChoice;
  facets?: readonly FilterFacet[];
  /** A facet's list was opened (its key), or closed by the phone's back row or the menu closing (null): fetch its counts now. */
  onFacetOpen?: (key: string | null) => void;
  /** Rows after the facets. The first group follows them directly, and a rule comes before each one after. */
  groups?: readonly (readonly FilterOption[])[];
  /** `"phone"` draws a 44px target and swaps facet pages into the menu. */
  variant?: "desktop" | "phone";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Wraps the trigger in the app's tooltip: `(trigger, label) => <Tip label={label}>{trigger}</Tip>`. */
  tooltip?: (trigger: ReactElement, label: string) => ReactNode;
  /** Where the menu lines up with the control. "end" by default, since the control ends a field. */
  align?: "start" | "center" | "end";
  /** The app's own class on the trigger. */
  className?: string;
  /** The app's own class on the menu, beside `dl-filter-menu`: mail's 44px phone rows. */
  menuClassName?: string;
  /**
   * Where focus goes as the menu closes; `<MenuContent>`'s own prop, passed
   * through. Left out, focus goes back to what had it as the menu opened (the
   * field the control ends), or to the glyph when the keyboard opened it, and
   * stays wherever a pick sent it (a dialog the pick opened).
   */
  finalFocus?: MenuContentProps["finalFocus"];
};

/**
 * A count for a filter row, with "+" past a cap: "1,000+". Pass `capped`
 * when the server stopped counting.
 */
export function filterCount(count: number | undefined, capped = false): string {
  if (count === undefined) return "";
  return capped ? `${count.toLocaleString()}+` : count.toLocaleString();
}

function OptionRow({ option }: { option: FilterOption }): ReactNode {
  const count = option.count;
  const text = <span className="dl-filter-text">{option.label}</span>;
  const end = option.checked ? (
    <CheckGlyph className="dl-menu-end" />
  ) : count !== undefined && count !== null && count !== "" ? (
    <span className="dl-filter-count">{count}</span>
  ) : null;
  if (option.checked === undefined) {
    return (
      <MenuItem onClick={option.onSelect}>
        {text}
        {end}
      </MenuItem>
    );
  }
  return (
    <SwitchRow checked={option.checked} onSelect={option.onSelect}>
      {text}
      {end}
    </SwitchRow>
  );
}

/**
 * A row that ticks: a switch, on or off. It is Base UI's checkbox item, so
 * a screen reader hears a `menuitemcheckbox` with `aria-checked` and knows
 * which filters are on (0.20, K10 from mail's details pass); until then it
 * was a plain row with a tick drawn on it. The look is the plain row's: the
 * same class, the tick or the count drawn by the row itself, and the same
 * pick that closes the menu and blinks. The app keeps the state, so the
 * row is controlled and a pick runs `onSelect`.
 */
function SwitchRow({ checked, onSelect, children }: { checked: boolean; onSelect: () => void; children: ReactNode }): ReactNode {
  const marks = pickHandlers(true, onSelect as never, undefined);
  return (
    <MenuPrimitive.CheckboxItem
      data-slot="menu-item"
      data-variant="default"
      className="dl-menu-item"
      checked={checked}
      closeOnClick
      onClick={marks.onClick as MenuPrimitive.CheckboxItem.Props["onClick"]}
      onPointerUp={marks.onPointerUp as MenuPrimitive.CheckboxItem.Props["onPointerUp"]}
    >
      {children}
    </MenuPrimitive.CheckboxItem>
  );
}

function FacetRows({ facet }: { facet: FilterFacet }): ReactNode {
  if (!facet.options?.length) return <MenuItem disabled>{facet.empty ?? "No matches"}</MenuItem>;
  return facet.options.map((option) => <OptionRow key={option.key} option={option} />);
}

/**
 * The family's filter control: the filter glyph, ending a search field or a
 * palette's input, and the menu it opens. Mail's search filter made general,
 * so any app can offer the same control.
 *
 * The menu holds, in order: an optional choice (a radio group under its
 * label), the facets (a submenu each on a computer, a page each on a
 * phone), then groups of plain rows. A row adds its filter through its own
 * `onSelect`; the app keeps the query, so the kit holds no filter state.
 *
 * The glyph stands alone, with no box behind it. It turns white and draws
 * its filled form under the pointer, while the menu is open, and while a
 * filter is on, when a dot in `dot`'s colour sits at its top right.
 *
 * A press keeps focus where it was, so the caret stays in the field the
 * control ends, and focus goes back there as the menu closes, so the next
 * word typed lands in the field. Opened from the keyboard, focus goes back
 * to the glyph.
 *
 *   <FilterMenu
 *     label="Filters"
 *     facets={[{ key: "from", label: "From", options: senders }]}
 *     onFacetOpen={setCounting}
 *     groups={[[{ key: "unread", label: "Unread", count: filterCount(n), onSelect: () => add("is:unread") }]]}
 *   />
 */
export function FilterMenu({
  label = "Filters",
  dot = null,
  children,
  choice,
  facets = [],
  onFacetOpen,
  groups = [],
  variant = "desktop",
  open: openProp,
  onOpenChange,
  tooltip,
  align = "end",
  className,
  menuClassName,
  finalFocus,
}: FilterMenuProps): ReactNode {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const [page, setPage] = useState<string | null>(null);
  const phone = variant === "phone";
  const shown = phone && page ? facets.find((f) => f.key === page) ?? null : null;

  // What had focus as the menu opened: the field the control ends, since a
  // press on the glyph leaves the caret there. Base UI hands focus back to
  // the glyph once the menu has left the page, and the glyph passes that on
  // to the field, so the next word typed lands there. A function in
  // `finalFocus` would send focus to the field whatever had taken it since,
  // so this is done on the glyph's focus instead.
  //
  // `owed` says a close still has that return coming. It is set as the menu
  // starts to close and ends with the first of three things: the glyph takes
  // focus (the return, passed on), the menu opens again, or the menu has
  // left and Base UI has had its turn (`<MenuGone>`, which covers a close
  // that sends the glyph nothing, such as Tab out of the menu). After that
  // the glyph keeps any focus it is given, so the reader's own Tab reaches
  // it. Nothing here is timed: until 0.14.1 the return was owed for 400ms
  // from the close, and a menu that took longer to leave on a loaded machine
  // left focus on the glyph.
  const before = useRef<HTMLElement | null>(null);
  const owed = useRef(false);
  const setOpen = (next: boolean) => {
    if (next) {
      const active = typeof document === "undefined" ? null : document.activeElement;
      before.current = active instanceof HTMLElement && active !== document.body ? active : null;
    }
    owed.current = !next;
    setOpenState(next);
    onOpenChange?.(next);
    if (!next) {
      setPage(null);
      onFacetOpen?.(null);
    }
  };
  const passFocusOn = (e: FocusEvent<HTMLElement>) => {
    const field = before.current;
    if (!owed.current || finalFocus !== undefined) return;
    owed.current = false;
    // Opened from the keyboard, focus was on the glyph, and it stays there.
    if (!field || field === e.currentTarget || !field.isConnected) return;
    field.focus({ preventScroll: true });
  };
  const openPage = (key: string | null) => {
    setPage(key);
    onFacetOpen?.(key);
  };

  const trigger = (
    <MenuTrigger
      aria-label={label}
      data-slot="filter-trigger"
      data-variant={variant}
      data-on={dot ? "" : undefined}
      className={cx("dl-filter", className)}
      onMouseDown={(e) => e.preventDefault()}
      onFocus={passFocusOn}
    >
      <FilterGlyph />
      {dot ? <span aria-hidden="true" data-slot="filter-dot" className="dl-filter-dot" style={{ background: dot }} /> : null}
    </MenuTrigger>
  );

  const rest = groups
    .filter((group) => group.length > 0)
    .map((group, i) => <MenuGroupRows key={i} rule={i > 0} rows={group} />);

  return (
    <Menu open={open} onOpenChange={setOpen}>
      {tooltip ? tooltip(trigger, label) : trigger}
      <MenuContent
        align={align}
        className={cx("dl-filter-menu", menuClassName)}
        data-variant={variant}
        finalFocus={finalFocus}
      >
        <MenuGone owed={owed} />
        {shown ? (
          <>
            <MenuItem closeOnClick={false} className="dl-filter-back" onClick={() => openPage(null)}>
              <ChevronLeftGlyph />
              {shown.label}
            </MenuItem>
            <MenuSeparator />
            <FacetRows facet={shown} />
          </>
        ) : (
          <>
            {choice ? (
              <>
                <MenuGroup>
                  <MenuLabel>{choice.label}</MenuLabel>
                  <MenuRadioGroup value={choice.value} onValueChange={(value) => choice.onChange(String(value))}>
                    {choice.options.map((option) => (
                      <MenuRadioItem key={option.value} value={option.value} closeOnClick={choice.closes || undefined}>
                        {option.label}
                      </MenuRadioItem>
                    ))}
                  </MenuRadioGroup>
                </MenuGroup>
                {facets.length || groups.some((g) => g.length) ? <MenuSeparator /> : null}
              </>
            ) : null}
            {facets.map((facet) =>
              phone ? (
                <MenuItem key={facet.key} closeOnClick={false} onClick={() => openPage(facet.key)}>
                  <span className="dl-filter-text">{facet.label}</span>
                  <ChevronRightGlyph className="dl-menu-end dl-menu-chevron" />
                </MenuItem>
              ) : (
                <MenuSub key={facet.key} onOpenChange={(next) => (next ? onFacetOpen?.(facet.key) : undefined)}>
                  <MenuSubTrigger>{facet.label}</MenuSubTrigger>
                  <MenuSubContent className="dl-filter-sub">
                    <FacetRows facet={facet} />
                  </MenuSubContent>
                </MenuSub>
              ),
            )}
            {rest}
            {children}
          </>
        )}
      </MenuContent>
    </Menu>
  );
}

/**
 * Ends a focus return nobody collected. It is mounted in the menu, so its
 * cleanup runs as the menu leaves the page. Base UI returns focus in a
 * microtask it queues from a layout cleanup of that same commit; a passive
 * cleanup runs after every layout one, so the microtask queued here runs
 * after Base UI's, and the glyph has had its focus by then if any was coming.
 */
function MenuGone({ owed }: { owed: RefObject<boolean> }): null {
  useEffect(
    () => () => {
      queueMicrotask(() => {
        owed.current = false;
      });
    },
    [owed],
  );
  return null;
}

function MenuGroupRows({ rule, rows }: { rule: boolean; rows: readonly FilterOption[] }): ReactNode {
  return (
    <>
      {rule ? <MenuSeparator /> : null}
      {rows.map((option) => (
        <OptionRow key={option.key} option={option} />
      ))}
    </>
  );
}
