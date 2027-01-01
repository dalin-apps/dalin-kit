"use client";

import type { ReactNode } from "react";
import { Palette, PaletteField, PaletteList, type PaletteProps } from "./palette.js";
import type { PaletteItem, PaletteSelection, PaletteSource } from "./palette-types.js";

export type {
  PaletteAnswer,
  PaletteGroup,
  PaletteItem,
  PaletteMenuEntry,
  PalettePage,
  PaletteSelection,
  PaletteSource,
} from "./palette-types.js";
export { SOURCE_WAIT_MS } from "./palette-results.js";

export type CommandPaletteProps = {
  /** Whether the palette is open, for an app that owns that. Leave it out and the palette owns it. */
  open?: boolean;
  holdOrderWhileOpen?: boolean;
  onItemDragStart?: PaletteProps["onItemDragStart"];
  /** Called when the palette opens or closes, from a key, a row, Escape or a press outside. */
  onOpenChange?: (open: boolean) => void;
  /** The words in the field, for an app that owns them, as a search history row needs (0.42). Leave it out and the palette owns them. */
  query?: string;
  /** Called as the words change. */
  onQueryChange?: (query: string) => void;
  /** What the palette searches, in the order the groups are shown. Keep the array stable between renders. */
  sources?: readonly PaletteSource[];
  /**
   * The app's actions: "New page", "Switch to Week view". The palette
   * ranks them itself (every word of the query in the title or the
   * keywords first, then the rows cmdk's command-score finds) and lists
   * them after the sources' groups.
   */
  actions?: readonly PaletteItem[];
  /** The heading over the actions. "Actions". */
  actionsHeading?: string;
  /**
   * What the app has selected and its verbs, as the group that leads the
   * list: the selection's name as the heading, each verb with its own
   * `keys`. Ranked against the words as the actions are. Null or left out
   * while nothing is selected.
   */
  selection?: PaletteSelection | null;
  /** The field's placeholder, which is also its accessible name. "Search". */
  placeholder?: string;
  /** The dialog's accessible name. "Command palette". */
  label?: string;
  /** What to say when a query finds nothing. Defaults to `No results for “query”.` */
  emptyText?: (query: string) => ReactNode;
  /** Whether Ctrl K (Cmd K on a Mac) opens and closes it. On by default. */
  hotkey?: boolean;
  /**
   * The app's own key for search, or several: `"/"`. It opens the palette
   * when pressed alone, outside a text field. It does not close it, since
   * the key is then typed into the query.
   */
  appKey?: string | readonly string[];
  /**
   * A control at the end of the field, before the Esc cap: a `<FilterMenu>`.
   * Keep the filters as the app's own state and build `sources` from them
   * (a `useMemo` on the filters): a new `sources` asks every source again
   * for the words in the field.
   */
  filter?: ReactNode;
  /** Extra classes for the panel, beside `dl-palette`. */
  className?: string;
  /** Quiet keyboard hint bar at the foot of the palette. Defaults to `<PaletteFooter />`; pass `false` to omit. */
  footer?: ReactNode | false;
  /** Override the Escape hint label in `<PaletteFooter />` when Escape performs a custom action. */
  escapeLabel?: string;
};

/**
 * The family's command palette: one field over grouped results, opened with
 * Ctrl K and the app's own key. It is `<Palette>` with the kit's own field
 * and list in it (palette.tsx); an app whose palette needs more (chips, a
 * completion, a body of its own) builds on those parts instead.
 *
 * It is a Base UI Dialog holding an inline Autocomplete, 640px wide and
 * frosted, with concentric 16px/8px corners, the app dimmed behind it, and a
 * quiet 34px keyboard hint footer. Results come in groups under
 * sentence-case headings with 16px group breaks, with the words of the query
 * marked in each row. The arrows move the focus, and so do Ctrl N and Ctrl P.
 * It always rests on a row, and the footer names the highlighted row's Enter
 * verb (or "Select") beside Move and Esc. Enter runs it, Escape closes the
 * palette, and so does a press outside it.
 *
 * The app supplies what it searches (`sources`) and what it can do
 * (`actions`); the palette owns the field, the keys, the grouping and the
 * look (palette.css, which needs menu.css for the keycap).
 *
 * Opened from the keyboard it lands at once, with no animation, and it
 * closes at once after a key. Opened by a press on a search button it
 * fades in over the family's 150ms.
 *
 * The list on screen always answers one query. A source may answer later,
 * and until every source has answered the query in the field, the last
 * list stays where it is, marked stale (`data-stale`): its rows run
 * nothing, the arrows move nothing, and Enter is held. When the answer
 * arrives the whole list changes at once and a held Enter runs its first
 * row. Typing again lets the held Enter go. A source slower than
 * `SOURCE_WAIT_MS` no longer holds the list back: the rest is shown, and
 * its group joins at the end, under the actions, so no row on screen moves
 * and the highlight stays on the row it was on.
 *
 *   <CommandPalette
 *     appKey="/"
 *     placeholder="Search pages and to-dos"
 *     sources={[{ id: "pages", heading: "Pages", search: searchPages }]}
 *     actions={[{ id: "new", title: "New page", keys: ["N"], onSelect: newPage }]}
 *   />
 */
export function CommandPalette({
  open,
  holdOrderWhileOpen,
  onItemDragStart,
  onOpenChange,
  query,
  onQueryChange,
  sources,
  actions,
  actionsHeading,
  selection,
  placeholder,
  label,
  emptyText,
  hotkey,
  appKey,
  filter,
  className,
  footer,
  escapeLabel,
}: CommandPaletteProps): ReactNode {
  return (
    <Palette
      open={open}
      holdOrderWhileOpen={holdOrderWhileOpen}
      onItemDragStart={onItemDragStart}
      onOpenChange={onOpenChange}
      query={query}
      onQueryChange={onQueryChange}
      sources={sources}
      actions={actions}
      actionsHeading={actionsHeading}
      selection={selection}
      placeholder={placeholder}
      label={label}
      emptyText={emptyText}
      hotkey={hotkey}
      appKey={appKey}
      className={className}
      footer={footer}
      escapeLabel={escapeLabel}
    >
      <PaletteField filter={filter} />
      <PaletteList />
    </Palette>
  );
}
