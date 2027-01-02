import { type ComponentProps, type ReactNode, type Ref } from "react";
/**
 * Pages inside the family's sheet, under a header that stays. Calendar's
 * event sheet is the first: the event's coloured header (calendar, title,
 * when) stays at the top while Repeat, and then Custom, turn in under it.
 *
 *   <Sheet open={open} onOpenChange={setOpen} systemBack>
 *     <SheetContent label="Event">
 *       <EventHeader />
 *       <SheetPages root="event">
 *         <SheetPage page="event">
 *           <SheetBody><RepeatRow /></SheetBody>
 *         </SheetPage>
 *         <SheetPage page="repeat" title="Repeat">
 *           <SheetBody>...</SheetBody>
 *         </SheetPage>
 *       </SheetPages>
 *     </SheetContent>
 *   </Sheet>
 *
 * and a row inside it opens a page with `useSheetPages().push("repeat")`.
 *
 * What it does, with the reason where the reason is not plain:
 *
 * - A page slides in from the right over `SHEET_PAGE_MS` (160ms) on the
 *   family's curve, with no spring, and the pages' height eases to fit it
 *   over the same time, so the header rides up or down with the sheet's
 *   top. Under reduced motion the page swaps at once.
 * - The pages are clipped with `overflow: clip`, which no script and no
 *   focus can scroll. The first drawing of this broke because its clip was
 *   a scrollable `overflow: hidden` box: focusing the new page's title
 *   scrolled it sideways and left two half pages on the glass. Focus also
 *   moves with `preventScroll`.
 * - A turn is a set of Web Animations, not a transition on a class. A
 *   second tap mid-turn cancels them, settles the last turn at its end, and
 *   starts from there. At rest only the page on show is drawn: the others
 *   on the stack are `hidden` and `inert`, and keep their state.
 * - The chevron beside a page's title, Escape, the browser's or the phone's
 *   back and a drag from the sheet's left edge each go back one page. The
 *   drag follows the finger, the height with it, and settles back if it
 *   stops short of a third of the width.
 * - The whole stack takes one history entry: the sheet's own where it has
 *   `systemBack`, or one of the pages' own while a page stands over the
 *   root where it has not.
 * - Focus goes to the new page's title, and on the way back to the row
 *   that opened the page.
 */
/** What `useSheetPages()` and `actionsRef` give: the stack and the moves on it. */
export type SheetPagesApi = {
    /** The page on show. */
    current: string;
    /** How many pages stand over the root: 0 at the root. */
    depth: number;
    /** The pages on the stack, the root first. */
    stack: readonly string[];
    /**
     * Opens a page over the one on show. Focus comes back to `opener` on the
     * way back, or to whatever had focus as it opened. A page already on the
     * stack is gone back to instead.
     */
    push: (page: string, options?: {
        opener?: HTMLElement | null;
    }) => void;
    /** One page back. Nothing at the root. */
    back: () => void;
    /** Back to `page`, in one turn, with every page over it gone. With no page, back to the root. */
    popTo: (page?: string) => void;
};
export type SheetPagesProps = {
    /** The page the stack starts on, which never leaves it. */
    root: string;
    /** Called with the stack, the root first, after each change. */
    onChange?: (stack: readonly string[]) => void;
    /**
     * Whether the browser's and the phone's back go back one page. On by
     * default. Where the sheet has `systemBack`, the pages share its entry.
     * Where it has not, they hold one entry of their own while a page stands
     * over the root.
     */
    systemBack?: boolean;
    /** A ref that receives the same moves as `useSheetPages()`, for an app outside the stack. */
    actionsRef?: Ref<SheetPagesApi>;
    /** Extra classes beside `dl-sheet-pages`. */
    className?: string;
    children?: ReactNode;
};
export type SheetPageProps = Omit<ComponentProps<"section">, "title"> & {
    /** The page's name on the stack, which `push()` takes. */
    page: string;
    /**
     * The page's title, drawn at its top with a back chevron before it on
     * every page but the root. Focus lands here as the page opens.
     */
    title?: ReactNode;
    /** The accessible name of the back chevron. "Back". */
    backLabel?: string;
};
/** The stack a part sits in, and the moves on it. Inside `<SheetPages>` only. */
export declare function useSheetPages(): SheetPagesApi;
export declare function SheetPages({ root, onChange, systemBack, actionsRef, className, children }: SheetPagesProps): ReactNode;
/**
 * One page of the stack. The root's is drawn from the start, and any other
 * while it is on the stack or turning out. It holds what the app puts in
 * it, under its title: a `<SheetBody>` to scroll, a `<SheetFooter>`.
 */
export declare function SheetPage({ page, title, backLabel, className, children, ...props }: SheetPageProps): ReactNode;
//# sourceMappingURL=sheet-pages.d.ts.map