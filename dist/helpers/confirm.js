const IDLE = { status: "idle" };
// A question ends its line with ? (or the full-width ？), so its other lines are the description.
const QUESTION_END = /[?？]\s*$/;
/**
 * Splits a question written as one string. The line that ends in a question
 * mark is the title and the other lines are the description; with no such
 * line, the first line is the title.
 */
export function splitQuestion(question) {
    const lines = question.trim().split("\n");
    let at = lines.findIndex((line) => QUESTION_END.test(line));
    if (at < 0)
        at = 0;
    const title = (lines[at] ?? "").trim();
    const rest = lines
        .filter((_, index) => index !== at)
        .join("\n")
        .trim();
    return { title, description: rest || null };
}
function confirmation(question, options = {}) {
    const { title, description } = splitQuestion(question);
    return {
        title,
        description: options.description ?? description,
        details: options.details ?? null,
        variant: options.variant ?? "default",
        initialFocus: options.initialFocus ?? "cancel",
        confirmLabel: options.confirmLabel ?? "Confirm",
        cancelLabel: options.cancelLabel ?? "Cancel",
    };
}
/** A queue of its own, for a test or for a second window with a host of its own. */
export function createConfirmQueue() {
    let state = IDLE;
    const waiting = [];
    const listeners = new Set();
    const publish = (next) => {
        state = next;
        for (const listener of [...listeners])
            listener();
    };
    const showNext = () => {
        const next = waiting[0];
        publish(next ? { ...next.shown, status: "confirming" } : IDLE);
    };
    const reset = () => {
        listeners.clear();
        for (const question of waiting.splice(0))
            question.resolve(false);
        state = IDLE;
    };
    return {
        read: () => state,
        subscribe(listener) {
            listeners.add(listener);
            return () => {
                if (listeners.delete(listener) && listeners.size === 0)
                    reset();
            };
        },
        request(question, options) {
            if (listeners.size === 0)
                return Promise.resolve(false);
            return new Promise((resolve) => {
                waiting.push({ shown: confirmation(question, options), resolve });
                if (state.status === "idle")
                    showNext();
            });
        },
        respond(shown, confirmed) {
            if (shown !== state || state.status !== "confirming")
                return;
            waiting.shift()?.resolve(confirmed);
            publish({ ...state, status: "closing" });
        },
        completeClose(shown) {
            if (shown === state && state.status === "closing")
                showNext();
        },
        reset,
    };
}
/** The page's own queue, which `<ConfirmHost />` draws. */
export const confirmQueue = createConfirmQueue();
/**
 * Asks the reader a question and resolves with the answer: `true` for the
 * confirm button, `false` for Cancel, Escape, a press on the dim, a swipe
 * down on the phone, or the host unmounting.
 */
export function requestConfirm(question, options) {
    return confirmQueue.request(question, options);
}
/**
 * Whether a confirm is up or fading. The app's global shortcuts stand down
 * while it is: the kit's shortcut dispatcher asks, and an app with its own
 * listeners should too.
 */
export function confirmOpen() {
    return confirmQueue.read().status !== "idle";
}
/**
 * Whether any alert dialog is open on the page: the kit's confirm, or a
 * `role="alertdialog"` an app draws with the kit's `<Dialog>` or its own.
 * Global shortcuts stand down while one is.
 */
export function alertDialogOpen(doc = typeof document === "undefined" ? undefined : document) {
    if (confirmOpen())
        return true;
    return !!doc?.querySelector('[role="alertdialog"]:not([data-ending-style]):not([hidden])');
}
//# sourceMappingURL=confirm.js.map