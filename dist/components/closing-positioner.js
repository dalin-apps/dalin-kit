"use client";
import { jsx as _jsx } from "react/jsx-runtime";
import { useLayoutEffect, useState } from "react";
const PLACEMENT_KEYS = ["position", "top", "right", "bottom", "left", "transform"];
export function ClosingPositioner({ open, style, onPlaced, ...props }) {
    const [placement, setPlacement] = useState({});
    if (open && style && PLACEMENT_KEYS.some((key) => style[key] !== placement[key])) {
        const { position, top, right, bottom, left, transform } = style;
        setPlacement({ position, top, right, bottom, left, transform });
    }
    useLayoutEffect(() => {
        onPlaced?.();
    });
    return _jsx("div", { ...props, style: open ? style : { ...style, ...placement } });
}
export function renderClosingPositioner(props, state) {
    return _jsx(ClosingPositioner, { ...props, open: state.open });
}
//# sourceMappingURL=closing-positioner.js.map