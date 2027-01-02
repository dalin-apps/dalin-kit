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
export const SHEET_PAGE_MS = 160;
/** The least time a release that finishes a drag is given, in ms, however little is left to go. */
export const SHEET_PAGE_MIN_MS = 80;
/** How wide the strip along the sheet's left edge is where a drag back may start, in px. */
export const SHEET_PAGE_EDGE_PX = 24;
/** How far a press must travel before the edge drag picks an axis, in px. */
export const SHEET_PAGE_SLOP_PX = 8;
/** The part of the width a drag must cross to go back on its release. */
export const SHEET_PAGE_BACK_FRACTION = 1 / 3;

/**
 * The stack after opening `id` over the page on show. A page already on the
 * stack is gone back to instead, and the page on show opened again is no
 * change at all: the same stack comes back.
 */
export function pushSheetPage<O>(
  stack: readonly SheetPageEntry<O>[],
  id: string,
  opener: O | null,
): readonly SheetPageEntry<O>[] {
  const at = stack.findIndex((entry) => entry.id === id);
  if (at === stack.length - 1) return stack;
  if (at >= 0) return stack.slice(0, at + 1);
  return [...stack, { id, opener }];
}

/** The stack one page back. At the root it is the same stack. */
export function backSheetPage<O>(stack: readonly SheetPageEntry<O>[]): readonly SheetPageEntry<O>[] {
  return stack.length > 1 ? stack.slice(0, -1) : stack;
}

/**
 * The stack back at `id`, with every page over it gone. An id not on the
 * stack leaves it as it is. With no id, back to the root.
 */
export function popToSheetPage<O>(stack: readonly SheetPageEntry<O>[], id?: string): readonly SheetPageEntry<O>[] {
  const at = id === undefined ? 0 : stack.findIndex((entry) => entry.id === id);
  if (at < 0 || at === stack.length - 1) return stack;
  return stack.slice(0, at + 1);
}

/** The page on show. */
export function currentSheetPage<O>(stack: readonly SheetPageEntry<O>[]): SheetPageEntry<O> | undefined {
  return stack[stack.length - 1];
}

/**
 * Which way a change of stack turns the page: 1 when a page comes in from
 * the right, -1 when the page on show leaves to the right, 0 for none.
 */
export function sheetPageTurn<O>(before: readonly SheetPageEntry<O>[], after: readonly SheetPageEntry<O>[]): -1 | 0 | 1 {
  const was = currentSheetPage(before)?.id;
  const now = currentSheetPage(after)?.id;
  if (was === now) return 0;
  return after.length > before.length ? 1 : -1;
}

/**
 * Where focus goes once the stack has gone back from `before` to `after`:
 * the row that opened the first page taken off, which sits on the page now
 * on show. Null when nothing opened it, and the page's title takes focus.
 */
export function sheetPageReturn<O>(before: readonly SheetPageEntry<O>[], after: readonly SheetPageEntry<O>[]): O | null {
  if (after.length >= before.length) return null;
  return before[after.length]?.opener ?? null;
}

/** Whether a press may start a drag back: a page over the root, and within the strip at the sheet's left edge. */
export function sheetPageEdgeStart(args: { depth: number; x: number; left: number; edge?: number }): boolean {
  const { depth, x, left, edge = SHEET_PAGE_EDGE_PX } = args;
  return depth > 0 && x - left >= 0 && x - left <= edge;
}

/**
 * What a press from the edge has become: still `"pending"` inside the slop,
 * `"x"` once it goes right more than it goes up or down, and `"y"` for
 * anything else, which is a scroll or the sheet's own drag down.
 */
export function sheetPageAxis(dx: number, dy: number, slop = SHEET_PAGE_SLOP_PX): "pending" | "x" | "y" {
  if (dx * dx + dy * dy < slop * slop) return "pending";
  return dx > Math.abs(dy) ? "x" : "y";
}

/**
 * Whether a drag back goes back on its release: past a third of the width,
 * or a flick to the right at the family's flick speed once it has gone the
 * flick's least travel (sheet-release.ts has the same two numbers).
 */
export function sheetPageGoesBack(args: { dx: number; width: number; velocity: number }): boolean {
  const { dx, width, velocity } = args;
  if (width <= 0) return false;
  if (dx >= width * SHEET_PAGE_BACK_FRACTION) return true;
  return velocity > 0.5 && dx >= 16;
}

/**
 * How long a release takes to finish the turn it left: the part of the
 * width still to go, as a part of the full turn's time, and never under
 * `SHEET_PAGE_MIN_MS`.
 */
export function sheetPageSettleMs(args: { dx: number; width: number; back: boolean }): number {
  const { dx, width, back } = args;
  const done = width > 0 ? Math.min(1, Math.max(0, dx / width)) : 0;
  const left = back ? 1 - done : done;
  return Math.max(SHEET_PAGE_MIN_MS, Math.round(SHEET_PAGE_MS * left));
}

/** The pages' height part way through a drag back: from the page on show's toward the one under it. */
export function sheetPageDragHeight(args: { dx: number; width: number; from: number; to: number }): number {
  const { dx, width, from, to } = args;
  const done = width > 0 ? Math.min(1, Math.max(0, dx / width)) : 0;
  return from + (to - from) * done;
}
