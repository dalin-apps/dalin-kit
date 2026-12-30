"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useLayoutEffect, useRef } from "react";
import { cx } from "./cx.js";
import { CloseGlyph, ChevronLeftGlyph, ChevronRightGlyph } from "./icons.js";
export function FindBar({ query, onQueryChange, active, total, onNext, onPrevious, onClose, focusRequestId, placeholder = "Find", className, onKeyDown, ...props }) {
    const input = useRef(null);
    useLayoutEffect(() => {
        input.current?.focus();
        input.current?.select();
    }, [focusRequestId]);
    return (_jsxs("div", { ...props, role: "search", className: cx("dl-find-bar", className), onKeyDown: (event) => {
            onKeyDown?.(event);
            if (event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)
                return;
            if (event.key === "Escape" && !event.repeat) {
                event.preventDefault();
                event.stopPropagation();
                onClose();
            }
            else if (event.key === "Enter" && event.target === input.current) {
                event.preventDefault();
                if (total > 0)
                    (event.shiftKey ? onPrevious : onNext)();
            }
        }, children: [_jsx("input", { ref: input, value: query, onChange: (event) => onQueryChange(event.currentTarget.value), placeholder: placeholder, "aria-label": placeholder }), _jsxs("span", { className: "dl-num", "data-empty": total === 0 ? "" : undefined, "aria-live": "polite", "aria-atomic": "true", children: [total === 0 ? 0 : active, "/", total] }), _jsx("button", { type: "button", "aria-label": "Previous match", disabled: total === 0, onClick: onPrevious, children: _jsx(ChevronLeftGlyph, {}) }), _jsx("button", { type: "button", "aria-label": "Next match", disabled: total === 0, onClick: onNext, children: _jsx(ChevronRightGlyph, {}) }), _jsx("button", { type: "button", "aria-label": "Close find", onClick: onClose, children: _jsx(CloseGlyph, {}) })] }));
}
//# sourceMappingURL=find-bar.js.map