/**
 * The row hover card's timing and placement (0.39), lifted from calendar's
 * event hover card (`lib/calendar/hover-wait.ts` and its placement) so a
 * list of rows shares one card. Pure.
 */
/** The family's first wait, the tooltip's. Calendar passes its own 600ms. */
export declare const ROW_HOVER_DELAY_MS = 800;
/** Once a card has shown, the next row within this long shows at once, with no entrance. */
export declare const ROW_HOVER_WARM_MS = 400;
/** The card's entrance and exit, calendar's 150ms. */
export declare const ROW_HOVER_FADE_MS = 150;
/** Room for the arrow between the card and its row. */
export declare const ROW_HOVER_GAP_PX = 14;
/** The closest the card comes to the window's edge. */
export declare const ROW_HOVER_EDGE_PX = 12;
/**
 * How a card opens `sinceLeftMs` after the pointer last left a showing
 * card (Infinity when none has shown, or a press or scroll put it away):
 * the wait, and whether it is a neighbour's card, which swaps in at once.
 */
export declare function hoverOpening(sinceLeftMs: number, delayMs?: number, warmMs?: number): {
    waitMs: number;
    warm: boolean;
};
/** A box in client coordinates. */
export type Box = {
    left: number;
    right: number;
    top: number;
    bottom: number;
};
/** How much of `boxes` a card at `card` would cover, in square px. */
export declare function coveredArea(card: Box, boxes: readonly Box[]): number;
export type HoverPlacement = {
    left: number;
    top: number;
    side: "left" | "right";
    arrowY: number;
};
export type HoverPlaceInput = {
    /** The row the card points at. */
    row: Box;
    /** The card's size. */
    width: number;
    height: number;
    /** The window's size. */
    viewport: {
        width: number;
        height: number;
    };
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
export declare function placeHoverCard({ row, width, height, viewport, keepClear, minLeft }: HoverPlaceInput): HoverPlacement;
//# sourceMappingURL=row-hover-place.d.ts.map