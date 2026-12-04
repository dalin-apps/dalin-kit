"use client";
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useLayoutEffect, useRef } from "react";
import { Kbd } from "../components/kbd.js";
import { ariaKeyShortcuts } from "../components/key-names.js";
/** The class on a toast action's keycap: toast.css shows it in the desktop column alone. */
export const TOAST_KEY_CLASS = "dl-toast-key";
/**
 * A toast's button that can show its key (0.20, K2 from mail's details
 * pass). Sonner's action takes a label and a click; this hands it back with
 * the key drawn after the label as the family's keycap (`<Kbd>`):
 *
 *   toast.success("Archived", { action: toastAction({ label: "Undo", onClick: undo, keyHint: "Z" }) });
 *
 * The cap is a picture, hidden from a screen reader, so the button is still
 * named "Undo". The key is said on the button instead, as its
 * `aria-keyshortcuts`. With no `keyHint` the action is Sonner's own, as if
 * the app had written it out, so no app has to pass one.
 */
export function toastAction({ label, onClick, keyHint }) {
    const key = keyHint?.trim();
    if (!key)
        return { label, onClick };
    return {
        label: (_jsxs(_Fragment, { children: [label, _jsx(ToastKey, { keyHint: key })] })),
        onClick,
    };
}
/** The keycap after the label, and the shortcut said on the button it sits in. */
function ToastKey({ keyHint }) {
    const caps = useRef(null);
    const shortcut = ariaKeyShortcuts([keyHint]);
    // The attribute belongs on Sonner's button, which this part sits inside
    // and does not render, so it is written there as the cap mounts.
    useLayoutEffect(() => {
        const button = caps.current?.closest("[data-button]");
        if (!button || !shortcut)
            return;
        button.setAttribute("aria-keyshortcuts", shortcut);
        return () => button.removeAttribute("aria-keyshortcuts");
    }, [shortcut]);
    return (_jsx("span", { ref: caps, "data-slot": "toast-key", "aria-hidden": "true", className: TOAST_KEY_CLASS, children: _jsx(Kbd, { children: keyHint }) }));
}
//# sourceMappingURL=toast-action.js.map