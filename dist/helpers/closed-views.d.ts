/**
 * Reopen closed tab (0.42), from T3 Code's closedViewStore and
 * reopenClosedView. A bounded stack of the last 20 views an app closed,
 * newest first, with what it takes to put each back (a folder trail, a
 * scroll position). Reopening drops entries whose owner is gone or that
 * are already open, and skips ones not restorable yet without losing them.
 */
export type ClosedView<T> = {
    id: string;
    /** What the view belongs to: a page, a folder. A reopen drops the entry once its owner is gone. */
    owner: string;
    /** What makes two views the same tab, so closing it twice keeps one entry. */
    target: string;
    /** What the app needs to put it back. Kept as JSON when the stack is stored. */
    view: T;
    closedAt: number;
};
/** What the app says about an entry when the user reopens. */
export type ReopenState = "ready" | "open" | "gone" | "not-ready";
export declare const CLOSED_VIEWS_LIMIT = 20;
/** Puts a closed view on top, drops an older entry for the same target, and keeps the last `limit`. */
export declare function pushClosed<T>(entries: readonly ClosedView<T>[], entry: ClosedView<T>, limit?: number): ClosedView<T>[];
/**
 * Which entry a reopen restores, and which it drops, newest first: an entry
 * whose owner is `gone` or that is already `open` is dropped; one that is
 * `not-ready` (its owner still loading) is skipped and kept; the first
 * `ready` one is restored.
 */
export declare function planReopen<T>(entries: readonly ClosedView<T>[], state: (entry: ClosedView<T>) => ReopenState): {
    drop: string[];
    restore: ClosedView<T> | null;
};
/**
 * One app's stack of closed views. With `storageKey` it lives in
 * localStorage, so a reload keeps it; `isView` checks each stored view,
 * and entries that fail it are dropped as the stack loads.
 */
export declare function createClosedViews<T>({ limit, storageKey, isView, }?: {
    limit?: number;
    storageKey?: string;
    isView?: (view: unknown) => view is T;
}): {
    get: () => readonly ClosedView<T>[];
    subscribe: (listener: () => void) => () => undefined;
    /** Remembers a view as it closes. Returns its id. */
    remember: (closed: {
        owner: string;
        target: string;
        view: T;
    }) => string;
    /** Forgets every entry for a target: a tab opened again some other way. */
    forget: (target: string) => void;
    remove: (id: string) => void;
    clear: () => void;
    /**
     * Reopens the newest view it can: drops the gone and the already open,
     * keeps the not-ready, takes the restored entry off the stack and hands
     * it to `restore`. False when nothing could be reopened.
     */
    reopen: (state: (entry: ClosedView<T>) => ReopenState, restore: (entry: ClosedView<T>) => void) => boolean;
};
export type ClosedViews<T> = ReturnType<typeof createClosedViews<T>>;
//# sourceMappingURL=closed-views.d.ts.map