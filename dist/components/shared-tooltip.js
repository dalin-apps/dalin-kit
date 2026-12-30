"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cloneElement, createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, } from "react";
import { Tooltip } from "@base-ui/react/tooltip";
import { TIP_DELAY_MS, TIP_GROUP_MS } from "../helpers/tip-delay.js";
import { startedFromKeyboard } from "../helpers/input-modality.js";
import { trackSafePolygon } from "../helpers/safe-polygon.js";
import { renderClosingPositioner } from "./closing-positioner.js";
import { usePoint } from "./point.js";
import { cx } from "./cx.js";
const Context = createContext(null);
const HoldContext = createContext(false);
export function SharedTooltipProvider({ children, delay = TIP_DELAY_MS }) {
    const id = useId();
    const [active, setActive] = useState(null);
    const live = useRef(active);
    live.current = active;
    const pending = useRef(null);
    const timer = useRef(undefined);
    const lastClose = useRef(-Infinity);
    const popup = useRef(null);
    const polygon = useRef(null);
    const point = usePoint();
    const cancel = useCallback(() => {
        clearTimeout(timer.current);
        pending.current = null;
        polygon.current?.stop();
        polygon.current = null;
    }, []);
    const hide = useCallback((anchor) => {
        if (anchor && live.current?.anchor !== anchor && pending.current !== anchor)
            return;
        cancel();
        lastClose.current = Date.now();
        setActive((previous) => (previous ? { ...previous, open: false } : null));
    }, [cancel]);
    const show = useCallback((anchor, content) => {
        cancel();
        if (!anchor.isConnected)
            return;
        setActive({ ...content, anchor, rect: anchor.getBoundingClientRect(), open: true });
    }, [cancel]);
    const hover = useCallback((anchor, content) => {
        cancel();
        pending.current = anchor;
        const warm = live.current?.open || Date.now() - lastClose.current < TIP_GROUP_MS;
        timer.current = setTimeout(() => show(anchor, content), warm ? 0 : delay);
    }, [cancel, delay, show]);
    const leave = useCallback((anchor, event) => {
        if (live.current?.anchor !== anchor || !live.current.open || !live.current.hoverable || !popup.current) {
            hide(anchor);
            return;
        }
        cancel();
        const side = popup.current.dataset.side ?? live.current.side ?? "top";
        polygon.current = trackSafePolygon({
            reference: anchor,
            floating: popup.current,
            side: side,
            origin: { x: event.clientX, y: event.clientY },
            leaveEvent: event,
            onClose: () => hide(anchor),
        });
    }, [cancel, hide]);
    useEffect(() => {
        const dismiss = () => hide();
        const key = (event) => {
            if (event.key === "Escape")
                hide();
        };
        window.addEventListener("scroll", dismiss, true);
        window.addEventListener("blur", dismiss);
        window.addEventListener("keydown", key);
        return () => {
            cancel();
            window.removeEventListener("scroll", dismiss, true);
            window.removeEventListener("blur", dismiss);
            window.removeEventListener("keydown", key);
        };
    }, [hide, cancel]);
    useLayoutEffect(() => {
        if (!active?.open)
            return;
        const anchor = active.anchor;
        const existing = (anchor.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
        anchor.setAttribute("aria-describedby", [...new Set([...existing, id])].join(" "));
        return () => {
            const remaining = (anchor.getAttribute("aria-describedby") ?? "").split(/\s+/).filter((value) => value && value !== id);
            if (remaining.length)
                anchor.setAttribute("aria-describedby", remaining.join(" "));
            else
                anchor.removeAttribute("aria-describedby");
        };
    }, [active?.anchor, active?.open, id]);
    const refresh = useCallback((anchor, content) => {
        setActive((previous) => {
            if (!previous?.open || previous.anchor !== anchor)
                return previous;
            const changed = Object.keys(content).some((key) => previous[key] !== content[key]);
            return changed ? { ...previous, ...content } : previous;
        });
    }, []);
    const api = { id, show, hover, leave, hide, release: hide, refresh };
    const anchor = active?.holdPositionOnExit && !active.open ? { getBoundingClientRect: () => active.rect } : active?.anchor;
    return (_jsxs(Context.Provider, { value: api, children: [children, _jsx(Tooltip.Root, { open: active?.open ?? false, onOpenChange: (next) => {
                    if (!next)
                        hide();
                }, disableHoverablePopup: false, children: _jsx(Tooltip.Portal, { children: _jsxs(Tooltip.Positioner, { anchor: anchor, side: active?.side ?? "top", align: active?.align ?? "center", sideOffset: active?.sideOffset ?? 10, collisionPadding: 8, className: "dl-menu-positioner", render: active?.holdPositionOnExit ? renderClosingPositioner : undefined, children: [_jsx(Tooltip.Arrow, { ref: point, className: "dl-point" }), _jsx("div", { className: "dl-point-glass", "aria-hidden": true }), _jsx(Tooltip.Popup, { ref: popup, role: "tooltip", id: id, className: cx("dl-tooltip dl-pointed", active?.className), onPointerEnter: cancel, onPointerLeave: () => hide(), children: active?.content })] }) }) })] }));
}
export function SharedTooltip({ children, disabled, focusIsRestored = false, ...content }) {
    const api = useContext(Context);
    if (!api)
        throw new Error("SharedTooltip requires SharedTooltipProvider.");
    const inheritedHold = useContext(HoldContext);
    const entered = useRef(false);
    const moved = useRef(false);
    const node = useRef(null);
    const child = children;
    const apiRef = useRef(api);
    apiRef.current = api;
    useEffect(() => {
        const anchor = node.current;
        return () => {
            if (anchor)
                apiRef.current.release(anchor);
        };
    }, []);
    const ref = useCallback((element) => {
        node.current = element;
    }, []);
    const originalRef = child.props.ref;
    const mergedRef = useCallback((element) => {
        ref(element);
        if (typeof originalRef === "function")
            return originalRef(element);
        if (originalRef)
            originalRef.current = element;
    }, [ref, originalRef]);
    const own = { ...content, holdPositionOnExit: content.holdPositionOnExit ?? inheritedHold };
    useLayoutEffect(() => {
        if (!node.current)
            return;
        if (disabled)
            apiRef.current.hide(node.current);
        else
            apiRef.current.refresh(node.current, own);
    }, [
        disabled,
        content.content,
        content.side,
        content.align,
        content.sideOffset,
        content.hoverable,
        content.holdPositionOnExit,
        content.className,
        inheritedHold,
    ]);
    return cloneElement(child, {
        ref: mergedRef,
        onPointerEnter(event) {
            child.props.onPointerEnter?.(event);
            entered.current = true;
            moved.current = false;
        },
        onPointerMove(event) {
            child.props.onPointerMove?.(event);
            if (!disabled && !event.defaultPrevented && entered.current && !moved.current && event.pointerType !== "touch") {
                moved.current = true;
                api.hover(event.currentTarget, own);
            }
        },
        onPointerLeave(event) {
            child.props.onPointerLeave?.(event);
            entered.current = false;
            moved.current = false;
            api.leave(event.currentTarget, event);
        },
        onFocus(event) {
            child.props.onFocus?.(event);
            const restored = typeof focusIsRestored === "function" ? focusIsRestored() : focusIsRestored;
            if (!disabled && !restored && !event.defaultPrevented && startedFromKeyboard())
                api.show(event.currentTarget, own);
        },
        onBlur(event) {
            child.props.onBlur?.(event);
            api.hide(event.currentTarget);
        },
        onPointerDown(event) {
            child.props.onPointerDown?.(event);
            api.hide(event.currentTarget);
        },
    });
}
export const SharedTooltipTrigger = SharedTooltip;
export function TooltipScrollDismissArea({ holdPositionOnExit = false, onScrollCapture, ...props }) {
    const api = useContext(Context);
    return (_jsx(HoldContext.Provider, { value: holdPositionOnExit, children: _jsx("div", { ...props, onScrollCapture: (event) => {
                onScrollCapture?.(event);
                api?.hide();
            } }) }));
}
//# sourceMappingURL=shared-tooltip.js.map