/**
 * One hover card for a whole list of rows (0.39), lifted from calendar's
 * event hover card, with T3 Code's ThreadHoverCard for what a row's card
 * holds. Resting the pointer on a row for the first wait (800ms by
 * default, the tooltip's) shows the card beside it, with a 150ms entrance.
 * Moving straight to a neighbour swaps the card in place at once, with no
 * entrance. A press, a scroll or Escape puts it away.
 *
 * The card is one mounted element: a neighbour changes its words, moves it
 * and re-points its arrow. Rows report hover to a small store outside
 * React, so pointing down a list re-renders only the card.
 */
import { type PointerEvent, type ReactNode } from "react";
import { type Box } from "./row-hover-place.js";
type Shown<T> = {
    item: T;
    rect: DOMRect;
    warm: boolean;
};
export type RowHoverCardSource<T> = {
    /** Handlers for a row: spread them on the row's element. */
    rowProps: (item: T) => {
        onPointerEnter: (event: PointerEvent<HTMLElement>) => void;
        onPointerLeave: () => void;
    };
    /** Schedules the card for `item`, measured on `el` when it opens. */
    show: (item: T, el: HTMLElement) => void;
    /** Hides the card, keeping the warm handoff to a neighbour. */
    hide: () => void;
    /** Hides the card with no handoff: a press, a scroll, Escape. */
    dismiss: () => void;
    subscribe: (listener: () => void) => () => void;
    get: () => Shown<T> | null;
};
export type RowHoverCardOptions<T> = {
    /** The first card's wait. 800ms, the tooltip's, unless the app has picked its own (calendar keeps 600). */
    delayMs?: number;
    /** Whether a row gets a card at all, read when the pointer arrives: a setting, or a row with nothing more to say. */
    enabled?: (item: T) => boolean;
};
/** A store for one list's card. Make it once, outside render, or in a `useState` initializer. */
export declare function createRowHoverCard<T>({ delayMs, enabled }?: RowHoverCardOptions<T>): RowHoverCardSource<T>;
/**
 * The card for a list. `children` draws the card's body for a row, with
 * `.dl-hover-card-title` and `.dl-hover-card-line` for calendar's
 * spacing. `keepClear` names what the card shouldn't cover, read on open.
 */
export declare function RowHoverCard<T>({ source, children, keepClear, minLeft, className, }: {
    source: RowHoverCardSource<T>;
    children: (item: T) => ReactNode;
    keepClear?: () => Box[];
    minLeft?: number;
    className?: string;
}): ReactNode;
export {};
//# sourceMappingURL=row-hover-card.d.ts.map