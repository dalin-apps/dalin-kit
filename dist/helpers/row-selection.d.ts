/**
 * Picking several rows (0.41), from T3 Code's threadSelectionStore. Ctrl
 * or Cmd toggles a row, Shift selects from the anchor, and a new Shift
 * range replaces only what the last range added, so rows picked with Ctrl
 * stay picked. The open item joins when a selection starts. Pure: every
 * step returns a new state.
 */
export type RowSelection = {
    readonly selected: ReadonlySet<string>;
    /** Where a Shift range starts: the last row Ctrl picked, or the first of a range. */
    readonly anchor: string | null;
    /** What the last range from this anchor added, so the next range can take it back. */
    readonly range: ReadonlySet<string>;
};
export declare const EMPTY_ROW_SELECTION: RowSelection;
/**
 * Ctrl or Cmd on a row: adds it, or takes it out. Starting a selection
 * from nothing brings the open row along, since it already looks picked.
 */
export declare function toggleRow(state: RowSelection, key: string, open?: string | null): RowSelection;
/**
 * Shift on a row: selects from the anchor to it, in the list's order, after
 * taking back what the last range added. With nothing selected, the range
 * starts at the open row. A row missing from `order` is simply added.
 */
export declare function selectRange(state: RowSelection, key: string, order: readonly string[], open?: string | null): RowSelection;
/** Takes rows out of the selection: deleted, archived, or gone from the list. */
export declare function removeRows(state: RowSelection, keys: Iterable<string>): RowSelection;
/** What a click on a row means for the selection, or null for a plain click, which opens the row. */
export declare function clickRow(state: RowSelection, key: string, modifiers: {
    shiftKey?: boolean;
    ctrlKey?: boolean;
    metaKey?: boolean;
}, order: readonly string[], open?: string | null, mac?: boolean): RowSelection | null;
/** One list's selection, as a small store a component subscribes to. */
export declare function createRowSelection(initial?: RowSelection): {
    get: () => RowSelection;
    subscribe: (listener: () => void) => () => undefined;
    toggle: (key: string, open?: string | null) => void;
    range: (key: string, order: readonly string[], open?: string | null) => void;
    remove: (keys: Iterable<string>) => void;
    clear: () => void;
    /** Handles a click: true when it changed the selection, false for a plain click the app opens. */
    click: (key: string, event: {
        shiftKey?: boolean;
        ctrlKey?: boolean;
        metaKey?: boolean;
    }, order: readonly string[], open?: string | null, mac?: boolean) => boolean;
};
export type RowSelectionStore = ReturnType<typeof createRowSelection>;
//# sourceMappingURL=row-selection.d.ts.map