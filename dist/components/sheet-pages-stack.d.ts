/**
 * The rules of a sheet's page stack, with nothing of the DOM in them, so
 * each one can be tested alone (sheet-pages.tsx draws them).
 *
 * A stack is a list of entries, the root first and the page on show last.
 * The root never leaves. Each entry remembers what opened it, so focus can
 * go back to that row on the way back.
 */
/** One page on the stack: its id, and what had focus when it was opened. */
export type SheetPageEntry<Opener = unknown> = {
    id: string;
    opener: Opener | null;
};
/** How long a page takes to turn, in ms: the family's quick open, with no spring. */
export declare const SHEET_PAGE_MS = 160;
/** The least time a release that finishes a drag is given, in ms, however little is left to go. */
export declare const SHEET_PAGE_MIN_MS = 80;
/** How wide the strip along the sheet's left edge is where a drag back may start, in px. */
export declare const SHEET_PAGE_EDGE_PX = 24;
/** How far a press must travel before the edge drag picks an axis, in px. */
export declare const SHEET_PAGE_SLOP_PX = 8;
/** The part of the width a drag must cross to go back on its release. */
export declare const SHEET_PAGE_BACK_FRACTION: number;
/**
 * The stack after opening `id` over the page on show. A page already on the
 * stack is gone back to instead, and the page on show opened again is no
 * change at all: the same stack comes back.
 */
export declare function pushSheetPage<O>(stack: readonly SheetPageEntry<O>[], id: string, opener: O | null): readonly SheetPageEntry<O>[];
/** The stack one page back. At the root it is the same stack. */
export declare function backSheetPage<O>(stack: readonly SheetPageEntry<O>[]): readonly SheetPageEntry<O>[];
/**
 * The stack back at `id`, with every page over it gone. An id not on the
 * stack leaves it as it is. With no id, back to the root.
 */
export declare function popToSheetPage<O>(stack: readonly SheetPageEntry<O>[], id?: string): readonly SheetPageEntry<O>[];
/** The page on show. */
export declare function currentSheetPage<O>(stack: readonly SheetPageEntry<O>[]): SheetPageEntry<O> | undefined;
/**
 * Which way a change of stack turns the page: 1 when a page comes in from
 * the right, -1 when the page on show leaves to the right, 0 for none.
 */
export declare function sheetPageTurn<O>(before: readonly SheetPageEntry<O>[], after: readonly SheetPageEntry<O>[]): -1 | 0 | 1;
/**
 * Where focus goes once the stack has gone back from `before` to `after`:
 * the row that opened the first page taken off, which sits on the page now
 * on show. Null when nothing opened it, and the page's title takes focus.
 */
export declare function sheetPageReturn<O>(before: readonly SheetPageEntry<O>[], after: readonly SheetPageEntry<O>[]): O | null;
/** Whether a press may start a drag back: a page over the root, and within the strip at the sheet's left edge. */
export declare function sheetPageEdgeStart(args: {
    depth: number;
    x: number;
    left: number;
    edge?: number;
}): boolean;
/**
 * What a press from the edge has become: still `"pending"` inside the slop,
 * `"x"` once it goes right more than it goes up or down, and `"y"` for
 * anything else, which is a scroll or the sheet's own drag down.
 */
export declare function sheetPageAxis(dx: number, dy: number, slop?: number): "pending" | "x" | "y";
/**
 * Whether a drag back goes back on its release: past a third of the width,
 * or a flick to the right at the family's flick speed once it has gone the
 * flick's least travel (sheet-release.ts has the same two numbers).
 */
export declare function sheetPageGoesBack(args: {
    dx: number;
    width: number;
    velocity: number;
}): boolean;
/**
 * How long a release takes to finish the turn it left: the part of the
 * width still to go, as a part of the full turn's time, and never under
 * `SHEET_PAGE_MIN_MS`.
 */
export declare function sheetPageSettleMs(args: {
    dx: number;
    width: number;
    back: boolean;
}): number;
/** The pages' height part way through a drag back: from the page on show's toward the one under it. */
export declare function sheetPageDragHeight(args: {
    dx: number;
    width: number;
    from: number;
    to: number;
}): number;
//# sourceMappingURL=sheet-pages-stack.d.ts.map