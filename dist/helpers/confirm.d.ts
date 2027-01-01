/**
 * The family's awaitable confirm (0.33). Code asks one question and waits
 * for the answer:
 *
 *   if (!(await requestConfirm("Delete this note for good?", { variant: "danger", confirmLabel: "Delete" }))) return;
 *
 * `<ConfirmHost />` from @dalin/kit/components draws the question, once, at
 * the app's root. This file is the queue underneath it, with no React and
 * no Base UI, so the root entry can export `requestConfirm`.
 *
 * The rules, from T3 Code's confirm:
 *
 * - Questions wait in line, first in first out. A second question asked
 *   while one is showing appears once the first has closed and faded.
 * - An answer names the question it answers. A late click, or a close that
 *   finishes after the next question is up, can never answer that next one.
 * - Unmounting the host answers every open and waiting question `false`.
 *   With no host mounted, `requestConfirm` answers `false` at once.
 */
import type { ReactNode } from "react";
export type ConfirmVariant = "default" | "danger";
export type ConfirmOptions = {
    /** `"danger"` draws the confirm button in the family's red. */
    variant?: ConfirmVariant;
    /** A muted line under the question. Left out, any lines after the question's own line are it. */
    description?: ReactNode;
    /** A fainter line, or a short list, under the description: what else goes with it. */
    details?: ReactNode;
    /** Which button holds focus first. Cancel, as in drive, so Enter never commits a question nobody read. */
    initialFocus?: "cancel" | "confirm";
    /** The confirm button's verb. "Confirm" unless given; a danger question should name its act ("Delete"). */
    confirmLabel?: string;
    /** The way out's words. "Cancel". */
    cancelLabel?: string;
};
/** One question as the host draws it. */
export type Confirmation = {
    readonly title: string;
    readonly description: ReactNode;
    readonly details: ReactNode;
    readonly variant: ConfirmVariant;
    readonly initialFocus: "cancel" | "confirm";
    readonly confirmLabel: string;
    readonly cancelLabel: string;
};
/**
 * What the host shows. `"closing"` keeps the question it answered while the
 * dialog fades, so the words don't change under the fade.
 */
export type ConfirmState = {
    readonly status: "idle";
} | (Confirmation & {
    readonly status: "confirming" | "closing";
});
export type ConfirmQueue = {
    /** The state now. The same object until something changes, for `useSyncExternalStore`. */
    read: () => ConfirmState;
    /** Called on every change. The last listener to leave answers every question `false`. */
    subscribe: (listener: () => void) => () => void;
    /** Asks a question. `false` at once when nothing is listening. */
    request: (question: string, options?: ConfirmOptions) => Promise<boolean>;
    /** Answers the question that `shown` was. A stale `shown` does nothing. */
    respond: (shown: ConfirmState, confirmed: boolean) => void;
    /** The dialog has finished closing on `shown`: the next question may come up. */
    completeClose: (shown: ConfirmState) => void;
    /** Answers every question `false` and forgets the listeners. */
    reset: () => void;
};
/**
 * Splits a question written as one string. The line that ends in a question
 * mark is the title and the other lines are the description; with no such
 * line, the first line is the title.
 */
export declare function splitQuestion(question: string): {
    title: string;
    description: string | null;
};
/** A queue of its own, for a test or for a second window with a host of its own. */
export declare function createConfirmQueue(): ConfirmQueue;
/** The page's own queue, which `<ConfirmHost />` draws. */
export declare const confirmQueue: ConfirmQueue;
/**
 * Asks the reader a question and resolves with the answer: `true` for the
 * confirm button, `false` for Cancel, Escape, a press on the dim, a swipe
 * down on the phone, or the host unmounting.
 */
export declare function requestConfirm(question: string, options?: ConfirmOptions): Promise<boolean>;
/**
 * Whether a confirm is up or fading. The app's global shortcuts stand down
 * while it is: the kit's shortcut dispatcher asks, and an app with its own
 * listeners should too.
 */
export declare function confirmOpen(): boolean;
/**
 * Whether any alert dialog is open on the page: the kit's confirm, or a
 * `role="alertdialog"` an app draws with the kit's `<Dialog>` or its own.
 * Global shortcuts stand down while one is.
 */
export declare function alertDialogOpen(doc?: Document | undefined): boolean;
//# sourceMappingURL=confirm.d.ts.map