"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createContext, useContext, useLayoutEffect, useRef, useState } from "react";
const popups = new Map();
export const PopupActionsProvider = createContext(null);
export function usePopupActionsRef(passed) {
    const local = useRef(null);
    return passed ?? local;
}
export function closeOpenPopups() {
    for (const actions of [...popups.keys()])
        actions.current?.close();
}
export function OpenPopupRegistration({ open = true }) {
    const actions = useContext(PopupActionsProvider);
    useLayoutEffect(() => {
        if (!open || !actions)
            return;
        popups.set(actions, (popups.get(actions) ?? 0) + 1);
        return () => {
            const count = popups.get(actions) ?? 0;
            if (count <= 1)
                popups.delete(actions);
            else
                popups.set(actions, count - 1);
        };
    }, [actions, open]);
    return null;
}
export function RetainedWhileClosed({ open, children }) {
    const [retained, setRetained] = useState(children);
    if (open && retained !== children)
        setRetained(children);
    return open ? children : retained;
}
export function renderRetainedPopup(props, state) {
    return (_jsxs("div", { ...props, children: [_jsx(OpenPopupRegistration, { open: state.open }), _jsx(RetainedWhileClosed, { open: state.open, children: props.children })] }));
}
export function ignoreHeldEscape(onOpenChange) {
    return (open, details) => {
        const event = details.event;
        if (!open && details.reason === "escape-key" && (event?.repeat || event?.isComposing || event?.keyCode === 229)) {
            details.cancel();
            return;
        }
        onOpenChange?.(open, details);
    };
}
//# sourceMappingURL=open-popups.js.map