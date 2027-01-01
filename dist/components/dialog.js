"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createContext, useCallback, useContext, useRef, useState, } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { startedFromKeyboard } from "../helpers/input-modality.js";
import { reducesMotion } from "../helpers/motion.js";
import { QuietReturn } from "../helpers/quiet-return.js";
import { usePhoneLayout } from "../toast/use-phone-layout.js";
import { cx, withClass } from "./cx.js";
import { PopupActionsProvider, ignoreHeldEscape, renderRetainedPopup, usePopupActionsRef } from "./open-popups.js";
import { Sheet, SheetBody, SheetContent } from "./sheet.js";
const DialogContext = createContext(null);
function useDialog(part) {
    const state = useContext(DialogContext);
    if (!state)
        throw new Error(`${part} must be inside <Dialog>`);
    return state;
}
/** The layout a dialog is drawn in, for a part of the app's own inside it. */
export function useDialogLayout() {
    return useDialog("useDialogLayout").layout;
}
function focused() {
    if (typeof document === "undefined")
        return null;
    const active = document.activeElement;
    return active instanceof HTMLElement && active !== document.body ? active : null;
}
/** A close a key started: Escape, or a click with no pointer behind it (Enter or Space on a button). */
function keyStarted(event) {
    if (!event)
        return startedFromKeyboard();
    if (event instanceof KeyboardEvent)
        return true;
    const detail = event.detail;
    if ((event.type === "click" || event.type === "pointerup") && detail === 0)
        return true;
    return false;
}
/**
 * How the dialog closes: at once after a key or under reduced motion, over
 * the fade after a pointer. It also keeps what had focus as it opened.
 */
function useDialogClose(open, onOpenChange) {
    const [instant, setInstant] = useState(false);
    const keyed = useRef(null);
    const markKey = useCallback((event) => {
        keyed.current = keyStarted(event);
    }, []);
    // What had focus as the dialog opened, read before React commits the
    // dialog, so a field inside it that focuses itself can't take its place.
    const opener = useRef(null);
    const [wasOpen, setWasOpen] = useState(open === true);
    // An app that owns `open` may close the dialog with no word to
    // `onOpenChange`, as the confirm does on its act: the close is judged
    // here, from the last press on one of the dialog's buttons.
    if ((open === true) !== wasOpen) {
        setWasOpen(open === true);
        if (open)
            opener.current = focused();
        setInstant(!open && closesAtOnce(keyed.current));
        keyed.current = null;
    }
    const change = (next, details) => {
        if (next) {
            keyed.current = null;
            opener.current = focused();
        }
        else {
            // The last press on one of the dialog's own buttons, or the event
            // behind this close.
            keyed.current ??= details.reason === "escape-key" || keyStarted(details.event);
        }
        setInstant(!next && closesAtOnce(keyed.current));
        onOpenChange?.(next, details);
    };
    return { instant, markKey, opener, change };
}
/** A key lands the close at once, as does reduced motion. */
function closesAtOnce(byKey) {
    return (byKey ?? startedFromKeyboard()) || reducesMotion();
}
const toDetails = (details) => ({
    reason: details.reason,
    event: details.event,
    cancel: details.cancel,
});
export function Dialog({ open, defaultOpen, onOpenChange, onOpenChangeComplete, layout, dismissOnOutsidePress = true, actionsRef, children, }) {
    const phone = usePhoneLayout();
    const resolved = layout ?? (phone ? "sheet" : "dialog");
    const actions = usePopupActionsRef(actionsRef);
    const { instant, markKey, opener, change } = useDialogClose(open, onOpenChange);
    const state = { layout: resolved, markKey, instant, opener };
    const shared = { open, defaultOpen, onOpenChangeComplete };
    if (resolved === "sheet") {
        return (_jsx(DialogContext, { value: state, children: _jsx(Sheet, { ...shared, onOpenChange: (next, details) => change(next, toDetails(details)), dismissOnOutsidePress: dismissOnOutsidePress, actionsRef: actions, children: children }) }));
    }
    return (_jsx(DialogContext, { value: state, children: _jsx(PopupActionsProvider, { value: actions, children: _jsx(DialogPrimitive.Root, { ...shared, actionsRef: actions, disablePointerDismissal: !dismissOnOutsidePress, onOpenChange: ignoreHeldEscape((next, details) => change(next, toDetails(details))), children: children }) }) }));
}
export function DialogTrigger(props) {
    return _jsx(DialogPrimitive.Trigger, { "data-slot": "dialog-trigger", ...props });
}
const AUTOFOCUS = "[data-dl-autofocus]:not(:disabled)";
/**
 * The card, with the dim behind it. On a phone it is `<SheetContent>`,
 * with the children in its scrolling body.
 */
export function DialogContent({ label, initialFocus, finalFocus, container, className, children, ...props }) {
    const { layout, instant, opener } = useDialog("DialogContent");
    const popup = useRef(null);
    // Focus goes back to what opened the dialog, unless it has left the page
    // or focus has already moved somewhere else.
    const ownFinal = () => {
        const doc = popup.current?.ownerDocument ?? document;
        const active = doc.activeElement;
        if (active && active !== doc.body && !popup.current?.contains(active))
            return false;
        const back = opener.current;
        return back?.isConnected && !popup.current?.contains(back) ? back : null;
    };
    const ownInitial = (openType) => {
        const marked = popup.current?.querySelector(AUTOFOCUS);
        if (marked)
            return marked;
        if (layout === "sheet" || openType === "touch")
            return popup.current;
        return true;
    };
    const marks = { "data-layout": layout, "data-instant": instant ? "" : undefined };
    if (layout === "sheet") {
        return (_jsx(SheetContent, { ref: popup, label: label, container: container, initialFocus: initialFocus ?? ownInitial, finalFocus: finalFocus ?? ownFinal, ...props, className: withClass("dl-dialog-sheet", className), children: _jsx(SheetBody, { className: "dl-dialog-sheet-body", children: children }) }));
    }
    return (_jsxs(DialogPrimitive.Portal, { container: container, children: [_jsx(DialogPrimitive.Backdrop, { forceRender: true, "data-slot": "dialog-scrim", className: "dl-dialog-scrim", ...marks }), _jsx(DialogPrimitive.Viewport, { "data-slot": "dialog-viewport", className: "dl-dialog-viewport", children: _jsxs(DialogPrimitive.Popup, { ref: popup, "data-slot": "dialog", "aria-label": label, initialFocus: initialFocus ?? ownInitial, finalFocus: finalFocus ?? ownFinal, render: renderRetainedPopup, ...marks, ...props, className: withClass("dl-dialog", className), children: [_jsx(QuietReturn, {}), children] }) })] }));
}
/** The question or heading, which also names the dialog for a screen reader. */
export function DialogTitle({ className, ...props }) {
    return _jsx(DialogPrimitive.Title, { "data-slot": "dialog-title", ...props, className: withClass("dl-dialog-title", className) });
}
/** A muted line under the title, read as the dialog's description. */
export function DialogDescription({ className, ...props }) {
    return (_jsx(DialogPrimitive.Description, { "data-slot": "dialog-description", ...props, className: withClass("dl-dialog-description", className) }));
}
/** A fainter line under the description: what else goes with the act. */
export function DialogDetails({ className, ...props }) {
    return _jsx("div", { "data-slot": "dialog-details", ...props, className: cx("dl-dialog-details", className) });
}
/**
 * The row of buttons. On a computer they sit at the right, the way out
 * first. On a phone they stack full width at 44px with the act on top,
 * where the thumb is, and the way out under it.
 */
export function DialogFooter({ className, ...props }) {
    const { layout } = useDialog("DialogFooter");
    return _jsx("div", { "data-slot": "dialog-footer", "data-layout": layout, ...props, className: cx("dl-dialog-footer", className) });
}
/** The way out: closes the dialog, and `onOpenChange` hears `"close-press"`. */
export function DialogClose({ className, autoFocus, onClick, ...props }) {
    const { markKey } = useDialog("DialogClose");
    return (_jsx(DialogPrimitive.Close, { "data-slot": "dialog-close", "data-variant": "quiet", "data-dl-autofocus": autoFocus ? "" : undefined, ...props, onClick: (event) => {
            markKey(event);
            onClick?.(event);
        }, className: withClass("dl-dialog-button", className) }));
}
/**
 * The act: a filled button in the app's accent, or in red for `"danger"`.
 * It does not close the dialog by itself: the app closes it in `onClick`,
 * once the act is done or under way.
 */
export function DialogAction({ variant = "default", autoFocus, className, onClick, ...props }) {
    const { markKey } = useDialog("DialogAction");
    return (_jsx("button", { type: "button", "data-slot": "dialog-action", "data-variant": variant, "data-dl-autofocus": autoFocus ? "" : undefined, ...props, onClick: (event) => {
            markKey(event);
            onClick?.(event);
        }, className: cx("dl-dialog-button", className) }));
}
//# sourceMappingURL=dialog.js.map