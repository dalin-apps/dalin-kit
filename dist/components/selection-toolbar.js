"use client";
import { jsx as _jsx } from "react/jsx-runtime";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cx } from "./cx.js";
export function SelectionToolbar({ containerRef, gap = 8, className, children, onMouseDown, style, ...props }) {
    const toolbar = useRef(null);
    const [position, setPosition] = useState(null);
    const [doc, setDoc] = useState(null);
    useLayoutEffect(() => {
        const container = containerRef.current;
        if (!container)
            return;
        const doc = container.ownerDocument, view = doc.defaultView;
        setDoc(doc);
        const update = () => {
            const selection = doc.getSelection();
            if (!selection?.rangeCount ||
                selection.isCollapsed ||
                !selection.toString().trim() ||
                !container.contains(selection.anchorNode) ||
                !container.contains(selection.focusNode)) {
                setPosition(null);
                return;
            }
            const range = selection.getRangeAt(0);
            const common = range.commonAncestorContainer;
            const origin = common instanceof HTMLElement ? common : common.parentElement;
            const clip = { left: 0, top: 0, right: view?.innerWidth ?? 0, bottom: view?.innerHeight ?? 0 };
            for (let node = origin; node; node = node.parentElement) {
                const css = view?.getComputedStyle(node);
                if (!css)
                    continue;
                const rect = node.getBoundingClientRect();
                if (/(auto|scroll|hidden|clip)/.test(css.overflowX + css.overflow)) {
                    clip.left = Math.max(clip.left, rect.left);
                    clip.right = Math.min(clip.right, rect.right);
                }
                if (/(auto|scroll|hidden|clip)/.test(css.overflowY + css.overflow)) {
                    clip.top = Math.max(clip.top, rect.top);
                    clip.bottom = Math.min(clip.bottom, rect.bottom);
                }
            }
            if (typeof range.getClientRects !== "function")
                return;
            const rect = Array.from(range.getClientRects()).find((rect) => rect.width > 0 &&
                rect.height > 0 &&
                rect.bottom > clip.top &&
                rect.top < clip.bottom &&
                rect.right > clip.left &&
                rect.left < clip.right);
            if (!rect || clip.right <= clip.left || clip.bottom <= clip.top) {
                setPosition(null);
                return;
            }
            const width = toolbar.current?.offsetWidth ?? 0, height = toolbar.current?.offsetHeight ?? 0;
            if (toolbar.current)
                toolbar.current.style.maxWidth = `${clip.right - clip.left}px`;
            const left = Math.max(clip.left, Math.min((Math.max(rect.left, clip.left) + Math.min(rect.right, clip.right) - width) / 2, clip.right - width));
            const above = Math.max(rect.top, clip.top) - height - gap;
            const top = Math.max(clip.top, Math.min(above >= clip.top ? above : Math.min(rect.bottom, clip.bottom) + gap, clip.bottom - height));
            setPosition((previous) => (previous?.left === left && previous?.top === top ? previous : { left, top }));
        };
        const keyboard = (event) => {
            if (event.altKey && event.key === "F10" && toolbar.current && !toolbar.current.hidden) {
                event.preventDefault();
                toolbar.current.querySelector("button:not(:disabled), [href], [tabindex='0']")?.focus({ preventScroll: true });
            }
            if (event.key === "Escape" && toolbar.current?.contains(doc.activeElement)) {
                event.preventDefault();
                container.focus({ preventScroll: true });
                setPosition(null);
            }
        };
        const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
        observer?.observe(container);
        if (toolbar.current)
            observer?.observe(toolbar.current);
        doc.addEventListener("selectionchange", update);
        view?.addEventListener("scroll", update, true);
        view?.addEventListener("resize", update);
        doc.addEventListener("keydown", keyboard);
        update();
        return () => {
            observer?.disconnect();
            doc.removeEventListener("selectionchange", update);
            view?.removeEventListener("scroll", update, true);
            view?.removeEventListener("resize", update);
            doc.removeEventListener("keydown", keyboard);
        };
    }, [containerRef, gap, doc]);
    if (!doc)
        return null;
    return createPortal(_jsx("div", { ...props, ref: toolbar, role: "toolbar", "aria-label": props["aria-label"] ?? "Selection actions", hidden: !position, className: cx("dl-selection-toolbar", className), style: { ...style, position: "fixed", ...position }, onMouseDown: (event) => {
            onMouseDown?.(event);
            event.preventDefault();
        }, children: children }), doc.body);
}
//# sourceMappingURL=selection-toolbar.js.map