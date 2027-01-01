"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useSyncExternalStore } from "react";
import { confirmQueue } from "../helpers/confirm.js";
import { Dialog, DialogAction, DialogClose, DialogContent, DialogDescription, DialogDetails, DialogFooter, DialogTitle, } from "./dialog.js";
/**
 * Draws the questions `requestConfirm` asks, one at a time, in the kit's
 * `<Dialog>` as an alert dialog. Mount it once, at the app's root:
 *
 *   <ConfirmHost />
 *
 * Cancel holds focus first, so Enter never commits a question nobody read.
 * Escape, a press on the dim and a swipe down on the phone answer Cancel.
 * Unmounting it answers every waiting question `false`.
 */
export function ConfirmHost({ queue = confirmQueue, layout, className }) {
    const state = useSyncExternalStore(queue.subscribe, queue.read, queue.read);
    const shown = state.status === "idle" ? null : state;
    const answer = (confirmed) => queue.respond(state, confirmed);
    return (_jsx(Dialog, { open: state.status === "confirming", layout: layout, onOpenChange: (open) => {
            if (!open)
                answer(false);
        }, onOpenChangeComplete: (open) => {
            if (!open)
                queue.completeClose(state);
        }, children: _jsx(DialogContent, { role: "alertdialog", "data-variant": shown?.variant, className: className, children: shown ? (_jsxs(_Fragment, { children: [_jsx(DialogTitle, { children: shown.title }), shown.description ? _jsx(DialogDescription, { children: shown.description }) : null, shown.details ? _jsx(DialogDetails, { children: shown.details }) : null, _jsxs(DialogFooter, { children: [_jsx(DialogClose, { autoFocus: shown.initialFocus !== "confirm", children: shown.cancelLabel }), _jsx(DialogAction, { variant: shown.variant, autoFocus: shown.initialFocus === "confirm", onClick: () => answer(true), children: shown.confirmLabel })] })] })) : null }) }));
}
//# sourceMappingURL=confirm-host.js.map