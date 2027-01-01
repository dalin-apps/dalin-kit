/**
 * The row hover card's timing and placement (0.39), lifted from calendar's
 * event hover card (`lib/calendar/hover-wait.ts` and its placement) so a
 * list of rows shares one card. Pure.
 */

/** The family's first wait, the tooltip's. Calendar passes its own 600ms. */
export const ROW_HOVER_DELAY_MS = 800;
/** Once a card has shown, the next row within this long shows at once, with no entrance. */
export const ROW_HOVER_WARM_MS = 400;
/** The card's entrance and exit, calendar's 150ms. */
export const ROW_HOVER_FADE_MS = 150;
/** Room for the arrow between the card and its row. */
export const ROW_HOVER_GAP_PX = 14;
/** The closest the card comes to the window's edge. */
export const ROW_HOVER_EDGE_PX = 12;
/** How far the arrow stays from the card's top and bottom corners. */
const ARROW_INSET_PX = 12;

/**
 * How a card opens `sinceLeftMs` after the pointer last left a showing
 * card (Infinity when none has shown, or a press or scroll put it away):
 * the wait, and whether it is a neighbour's card, which swaps in at once.
 */
export function hoverOpening(sinceLeftMs: number, delayMs = ROW_HOVER_DELAY_MS, warmMs = ROW_HOVER_WARM_MS): { waitMs: number; warm: boolean } {
  const warm = sinceLeftMs < warmMs;
  return { waitMs: warm ? 0 : delayMs, warm };
}

/** A box in client coordinates. */
export type Box = { left: number; right: number; top: number; bottom: number };

/** How much of `boxes` a card at `card` would cover, in square px. */
export function coveredArea(card: Box, boxes: readonly Box[]): number {
  let area = 0;
  for (const b of boxes) {
    const w = Math.min(card.right, b.right) - Math.max(card.left, b.left);
    const h = Math.min(card.bottom, b.bottom) - Math.max(card.top, b.top);
    if (w > 0 && h > 0) area += w * h;
  }
  return area;
}

export type HoverPlacement = { left: number; top: number; side: "left" | "right"; arrowY: number };

export type HoverPlaceInput = {
  /** The row the card points at. */
  row: Box;
  /** The card's size. */
  width: number;
  height: number;
  /** The window's size. */
  viewport: { width: number; height: number };
  /** What the card tries not to cover, such as an open editor. */
  keepClear?: readonly Box[];
  /** The card never goes left of this: a sidebar's own edge, say. */
  minLeft?: number;
};

/**
 * Beside the row: on the right, or on the left near the window's right
 * edge. Where both fit, the side that covers less of `keepClear`, the
 * right on a tie. Level with the row's top, pulled inside the window, with
 * the arrow on the row's first line.
 */
export function placeHoverCard({ row, width, height, viewport, keepClear = [], minLeft = ROW_HOVER_EDGE_PX }: HoverPlaceInput): HoverPlacement {
  const top = Math.max(ROW_HOVER_EDGE_PX, Math.min(row.top, viewport.height - height - ROW_HOVER_EDGE_PX));
  const right = row.right + ROW_HOVER_GAP_PX;
  const left = row.left - width - ROW_HOVER_GAP_PX;
  const covers = (x: number) => coveredArea({ left: x, right: x + width, top, bottom: top + height }, keepClear);
  let side: HoverPlacement["side"] = "right";
  if (right + width > viewport.width - ROW_HOVER_EDGE_PX) side = "left";
  else if (left >= Math.max(ROW_HOVER_EDGE_PX, minLeft) && covers(left) < covers(right)) side = "left";
  const x = side === "right" ? right : Math.max(ROW_HOVER_EDGE_PX, minLeft, left);
  // Level with the row's first line, or its middle when it is short.
  const aim = row.top + Math.min((row.bottom - row.top) / 2, 18) - top;
  return { left: x, top, side, arrowY: Math.max(ARROW_INSET_PX, Math.min(aim, height - ARROW_INSET_PX)) };
}
